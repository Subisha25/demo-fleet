import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE, Region } from 'react-native-maps';
import { WebView, WebViewMessageEvent, WebViewProps } from 'react-native-webview';

const TypedWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<any> }
>;
import { THEME } from '@/constants/theme';
import { getMapProviderConfig, isValidCoordinate, LatLng } from '@/services/locationService';
import {
  InteractiveMapCanvasProps,
  InteractiveMapHandle,
} from './InteractiveMapCanvas.types';
import { buildLeafletMapHtml } from './leafletMapHtml';

const CABZ_DARK_GOOGLE_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#181826' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#11111B' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9CA3AF' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2B2B42' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#4338CA' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0F172A' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#142623' }] },
];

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

    const { useNativeGoogleMaps } = getMapProviderConfig();

    const googleMapRef = useRef<MapView | null>(null);
    const webViewRef = useRef<WebView | null>(null);
    const currentRegionRef = useRef<Region>({
      latitude: center.latitude,
      longitude: center.longitude,
      latitudeDelta: 0.025,
      longitudeDelta: 0.025,
    });
    const [webReady, setWebReady] = useState(false);

    const html = useMemo(() => buildLeafletMapHtml(center, mode), []);

    const postToLeaflet = (cmd: Record<string, any>) => {
      if (!webViewRef.current) return;
      const payload = JSON.stringify(cmd);
      webViewRef.current.injectJavaScript(
        `window.CABZ_HANDLE_COMMAND && window.CABZ_HANDLE_COMMAND(${payload}); true;`
      );
    };

    useEffect(() => {
      if (!useNativeGoogleMaps && webReady) {
        postToLeaflet({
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
      }
    }, [useNativeGoogleMaps, webReady, mode, pickupPin, dropPin, currentLocation, routeCoordinates]);

    useImperativeHandle(ref, () => ({
      zoomIn: () => {
        if (useNativeGoogleMaps && googleMapRef.current) {
          const r = currentRegionRef.current;
          googleMapRef.current.animateToRegion(
            {
              ...r,
              latitudeDelta: Math.max(0.002, r.latitudeDelta * 0.55),
              longitudeDelta: Math.max(0.002, r.longitudeDelta * 0.55),
            },
            250
          );
        } else {
          postToLeaflet({ type: 'ZOOM_IN' });
        }
      },
      zoomOut: () => {
        if (useNativeGoogleMaps && googleMapRef.current) {
          const r = currentRegionRef.current;
          googleMapRef.current.animateToRegion(
            {
              ...r,
              latitudeDelta: Math.min(20, r.latitudeDelta * 1.8),
              longitudeDelta: Math.min(20, r.longitudeDelta * 1.8),
            },
            250
          );
        } else {
          postToLeaflet({ type: 'ZOOM_OUT' });
        }
      },
      recenterTo: (coords: LatLng) => {
        if (!isValidCoordinate(coords.latitude, coords.longitude)) return;
        if (useNativeGoogleMaps && googleMapRef.current) {
          googleMapRef.current.animateToRegion(
            {
              latitude: coords.latitude,
              longitude: coords.longitude,
              latitudeDelta: 0.014,
              longitudeDelta: 0.014,
            },
            350
          );
        } else {
          postToLeaflet({ type: 'RECENTER', payload: { ...coords, zoom: 16 } });
        }
      },
      fitBothPins: () => {
        const pts: LatLng[] = [];
        if (pickupPin && isValidCoordinate(pickupPin.latitude, pickupPin.longitude)) pts.push(pickupPin);
        if (dropPin && isValidCoordinate(dropPin.latitude, dropPin.longitude)) pts.push(dropPin);
        if (pts.length < 2) return;

        if (useNativeGoogleMaps && googleMapRef.current) {
          googleMapRef.current.fitToCoordinates(pts, {
            edgePadding: { top: 64, right: 64, bottom: 64, left: 64 },
            animated: true,
          });
        } else {
          postToLeaflet({ type: 'FIT_BOUNDS', payload: pts });
        }
      },
    }));

    const handleWebMessage = (event: WebViewMessageEvent) => {
      try {
        const msg = JSON.parse(event.nativeEvent.data || '{}');
        if (msg.type === 'MAP_READY') {
          setWebReady(true);
        } else if (msg.type === 'SELECT_COORDS' && isValidCoordinate(msg.latitude, msg.longitude)) {
          onSelectCoordinate({ latitude: msg.latitude, longitude: msg.longitude });
        } else if (msg.type === 'MAP_ERROR' && msg.message && onMapError) {
          onMapError(String(msg.message));
        }
      } catch {}
    };

    if (useNativeGoogleMaps) {
      return (
        <View style={styles.wrap}>
          <MapView
            ref={googleMapRef}
            style={StyleSheet.absoluteFill}
            provider={PROVIDER_GOOGLE}
            customMapStyle={CABZ_DARK_GOOGLE_STYLE}
            initialRegion={currentRegionRef.current}
            showsUserLocation={Boolean(currentLocation)}
            showsMyLocationButton={false}
            showsCompass={false}
            toolbarEnabled={false}
            onRegionChangeComplete={(r) => {
              currentRegionRef.current = r;
            }}
            onPress={(e) => {
              const c = e.nativeEvent?.coordinate;
              if (c && isValidCoordinate(c.latitude, c.longitude)) {
                onSelectCoordinate({ latitude: c.latitude, longitude: c.longitude });
              }
            }}
            onPoiClick={(e) => {
              const c = e.nativeEvent?.coordinate;
              if (c && isValidCoordinate(c.latitude, c.longitude)) {
                onSelectCoordinate({ latitude: c.latitude, longitude: c.longitude });
              }
            }}
          >
            {pickupPin && isValidCoordinate(pickupPin.latitude, pickupPin.longitude) ? (
              <Marker
                coordinate={pickupPin}
                title="Pickup Location"
                pinColor="#10B981"
                draggable={mode === 'pickup'}
                onDragEnd={(e) => {
                  const c = e.nativeEvent?.coordinate;
                  if (c) onSelectCoordinate({ latitude: c.latitude, longitude: c.longitude });
                }}
              />
            ) : null}

            {dropPin && isValidCoordinate(dropPin.latitude, dropPin.longitude) ? (
              <Marker
                coordinate={dropPin}
                title="Drop Location"
                pinColor="#7C3AED"
                draggable={mode === 'drop'}
                onDragEnd={(e) => {
                  const c = e.nativeEvent?.coordinate;
                  if (c) onSelectCoordinate({ latitude: c.latitude, longitude: c.longitude });
                }}
              />
            ) : null}

            {routeCoordinates && routeCoordinates.length >= 2 ? (
              <Polyline
                coordinates={routeCoordinates}
                strokeColor="#8B5CF6"
                strokeWidth={4}
              />
            ) : null}
          </MapView>
        </View>
      );
    }

    return (
      <View style={styles.wrap}>
        <TypedWebView
          ref={webViewRef}
          source={{ html }}
          style={styles.webview}
          javaScriptEnabled
          domStorageEnabled
          originWhitelist={['*']}
          onMessage={handleWebMessage}
          onError={() => onMapError?.('Interactive map failed to load. Check network connection or use search.')}
          startInLoadingState
          renderLoading={() => (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="small" color={THEME.colors.purple600} />
            </View>
          )}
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
  webview: {
    flex: 1,
    backgroundColor: THEME.colors.background,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: THEME.colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
