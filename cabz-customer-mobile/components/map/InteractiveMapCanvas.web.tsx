import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { THEME } from '@/constants/theme';
import { isValidCoordinate, LatLng } from '@/services/locationService';
import {
  InteractiveMapCanvasProps,
  InteractiveMapHandle,
} from './InteractiveMapCanvas.types';
import { buildLeafletMapHtml } from './leafletMapHtml';

export const InteractiveMapCanvas = forwardRef<InteractiveMapHandle, InteractiveMapCanvasProps>(
  function InteractiveMapCanvas(props, ref) {
    const {
      mode,
      center,
      pickupPin,
      dropPin,
      currentLocation,
      routeCoordinates,
      onSelectCoordinate,
      onMapError,
    } = props;

    const iframeRef = useRef<HTMLIFrameElement | null>(null);
    const [ready, setReady] = useState(false);
    const html = useMemo(() => buildLeafletMapHtml(center, mode), []);

    const postCommand = (cmd: Record<string, any>) => {
      try {
        iframeRef.current?.contentWindow?.postMessage(JSON.stringify(cmd), '*');
      } catch {}
    };

    useEffect(() => {
      const listener = (event: MessageEvent) => {
        try {
          const msg = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'MAP_READY') {
            setReady(true);
          } else if (msg.type === 'SELECT_COORDS' && isValidCoordinate(msg.latitude, msg.longitude)) {
            onSelectCoordinate({ latitude: msg.latitude, longitude: msg.longitude });
          } else if (msg.type === 'MAP_ERROR' && msg.message && onMapError) {
            onMapError(String(msg.message));
          }
        } catch {}
      };
      window.addEventListener('message', listener);
      return () => window.removeEventListener('message', listener);
    }, [onSelectCoordinate, onMapError]);

    useEffect(() => {
      if (!ready) return;
      postCommand({
        type: 'SYNC_STATE',
        payload: {
          mode,
          pickupPin: isValidCoordinate(pickupPin?.latitude, pickupPin?.longitude) ? pickupPin : null,
          dropPin: isValidCoordinate(dropPin?.latitude, dropPin?.longitude) ? dropPin : null,
          currentLocation: isValidCoordinate(currentLocation?.latitude, currentLocation?.longitude)
            ? currentLocation
            : null,
          routeCoordinates: routeCoordinates || [],
        },
      });
    }, [ready, mode, pickupPin, dropPin, currentLocation, routeCoordinates]);

    useImperativeHandle(ref, () => ({
      zoomIn: () => postCommand({ type: 'ZOOM_IN' }),
      zoomOut: () => postCommand({ type: 'ZOOM_OUT' }),
      recenterTo: (coords: LatLng) => {
        if (isValidCoordinate(coords.latitude, coords.longitude)) {
          postCommand({ type: 'RECENTER', payload: { ...coords, zoom: 16 } });
        }
      },
      fitBothPins: () => {
        const pts: LatLng[] = [];
        if (pickupPin && isValidCoordinate(pickupPin.latitude, pickupPin.longitude)) pts.push(pickupPin);
        if (dropPin && isValidCoordinate(dropPin.latitude, dropPin.longitude)) pts.push(dropPin);
        if (pts.length >= 2) {
          postCommand({ type: 'FIT_BOUNDS', payload: pts });
        }
      },
    }));

    return (
      <View style={styles.wrap}>
        {/* @ts-ignore web-only iframe inside .web.tsx */}
        <iframe
          ref={iframeRef}
          srcDoc={html}
          title="CABZ Location Map"
          style={{
            width: '100%',
            height: '100%',
            border: '0',
            backgroundColor: THEME.colors.background,
          }}
        />
      </View>
    );
  }
);

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: THEME.colors.background,
    overflow: 'hidden',
  },
});
