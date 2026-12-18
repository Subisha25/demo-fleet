import { LatLng } from '@/services/locationService';

export function buildLeafletMapHtml(initialCenter: LatLng, mode: 'pickup' | 'drop'): string {
  const lat = Number(initialCenter.latitude || 13.0827);
  const lng = Number(initialCenter.longitude || 80.2707);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #11111B;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }
    .leaflet-container {
      background: #11111B;
    }
    .leaflet-tile-pane {
      filter: invert(90%) hue-rotate(205deg) brightness(0.92) contrast(1.06) saturate(1.1);
    }
    .leaflet-control-attribution {
      background: rgba(17, 17, 27, 0.72) !important;
      color: #8E8AA8 !important;
      font-size: 9px !important;
      border-radius: 6px 0 0 0;
    }
    .leaflet-control-attribution a { color: #A78BFA !important; }
    .cabz-pin {
      width: 30px;
      height: 30px;
      border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg);
      display: flex;
      align-items: center;
      justify-content: center;
      border: 2.5px solid #FFFFFF;
      box-shadow: 0 4px 12px rgba(0,0,0,0.45);
    }
    .cabz-pin span {
      transform: rotate(45deg);
      color: #FFFFFF;
      font-size: 12px;
      font-weight: 800;
    }
    .cabz-pin-pickup { background: #10B981; }
    .cabz-pin-drop { background: #7C3AED; }
    .cabz-gps-dot {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #38BDF8;
      border: 3px solid #FFFFFF;
      box-shadow: 0 0 0 6px rgba(56, 189, 248, 0.25);
    }
    #offlineNotice {
      position: absolute;
      top: 10px;
      left: 10px;
      right: 10px;
      z-index: 999;
      background: rgba(28, 28, 43, 0.94);
      border: 1px solid #FBBF24;
      color: #FDE68A;
      padding: 8px 10px;
      border-radius: 10px;
      font-size: 11px;
      font-weight: 600;
      display: none;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <div id="offlineNotice">Map tiles are loading slowly or unavailable offline. Tap anywhere on the grid or search once connected.</div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function() {
      var activeMode = ${JSON.stringify(mode)};
      function postMsg(obj) {
        var str = JSON.stringify(obj);
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(str);
        } else if (window.parent && window.parent !== window) {
          window.parent.postMessage(str, '*');
        }
      }

      if (typeof L === 'undefined') {
        document.getElementById('offlineNotice').style.display = 'block';
        document.getElementById('offlineNotice').innerText = 'Map library failed to load offline. Use address search or GPS once network is restored.';
        postMsg({ type: 'MAP_ERROR', message: 'Map tiles could not load. Check network connection.' });
        return;
      }

      var map = L.map('map', {
        center: [${lat}, ${lng}],
        zoom: 15,
        zoomControl: false,
        attributionControl: true
      });

      var tileErrors = 0;
      var darkLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap'
      });

      darkLayer.on('tileerror', function() {
        tileErrors++;
        if (tileErrors > 6) {
          document.getElementById('offlineNotice').style.display = 'block';
          postMsg({ type: 'MAP_ERROR', message: 'Offline or unstable network: map tiles unavailable.' });
        }
      });

      darkLayer.on('tileload', function() {
        document.getElementById('offlineNotice').style.display = 'none';
      });

      darkLayer.addTo(map);

      var pickupIcon = L.divIcon({
        className: '',
        html: '<div class="cabz-pin cabz-pin-pickup"><span>P</span></div>',
        iconSize: [30, 36],
        iconAnchor: [15, 36]
      });

      var dropIcon = L.divIcon({
        className: '',
        html: '<div class="cabz-pin cabz-pin-drop"><span>D</span></div>',
        iconSize: [30, 36],
        iconAnchor: [15, 36]
      });

      var gpsIcon = L.divIcon({
        className: '',
        html: '<div class="cabz-gps-dot"></div>',
        iconSize: [22, 22],
        iconAnchor: [11, 11]
      });

      var pickupMarker = null;
      var dropMarker = null;
      var gpsMarker = null;
      var routeLine = null;

      function emitSelection(latlng) {
        postMsg({
          type: 'SELECT_COORDS',
          latitude: Number(latlng.lat.toFixed(6)),
          longitude: Number(latlng.lng.toFixed(6))
        });
      }

      map.on('click', function(e) {
        if (!e || !e.latlng) return;
        emitSelection(e.latlng);
      });

      function syncState(state) {
        if (!state) return;
        if (state.mode) activeMode = state.mode;

        if (state.currentLocation && typeof state.currentLocation.latitude === 'number') {
          var gPos = [state.currentLocation.latitude, state.currentLocation.longitude];
          if (!gpsMarker) {
            gpsMarker = L.marker(gPos, { icon: gpsIcon, interactive: false }).addTo(map);
          } else {
            gpsMarker.setLatLng(gPos);
          }
        }

        if (state.pickupPin && typeof state.pickupPin.latitude === 'number') {
          var pPos = [state.pickupPin.latitude, state.pickupPin.longitude];
          var isPickupDraggable = activeMode === 'pickup';
          if (!pickupMarker) {
            pickupMarker = L.marker(pPos, { icon: pickupIcon, draggable: isPickupDraggable }).addTo(map);
            pickupMarker.on('dragend', function(ev) {
              emitSelection(ev.target.getLatLng());
            });
          } else {
            pickupMarker.setLatLng(pPos);
            if (pickupMarker.dragging) {
              isPickupDraggable ? pickupMarker.dragging.enable() : pickupMarker.dragging.disable();
            }
          }
        } else if (pickupMarker) {
          map.removeLayer(pickupMarker);
          pickupMarker = null;
        }

        if (state.dropPin && typeof state.dropPin.latitude === 'number') {
          var dPos = [state.dropPin.latitude, state.dropPin.longitude];
          var isDropDraggable = activeMode === 'drop';
          if (!dropMarker) {
            dropMarker = L.marker(dPos, { icon: dropIcon, draggable: isDropDraggable }).addTo(map);
            dropMarker.on('dragend', function(ev) {
              emitSelection(ev.target.getLatLng());
            });
          } else {
            dropMarker.setLatLng(dPos);
            if (dropMarker.dragging) {
              isDropDraggable ? dropMarker.dragging.enable() : dropMarker.dragging.disable();
            }
          }
        } else if (dropMarker) {
          map.removeLayer(dropMarker);
          dropMarker = null;
        }

        if (Array.isArray(state.routeCoordinates) && state.routeCoordinates.length >= 2) {
          var pts = state.routeCoordinates.map(function(c) { return [c.latitude, c.longitude]; });
          if (!routeLine) {
            routeLine = L.polyline(pts, {
              color: '#8B5CF6',
              weight: 4,
              opacity: 0.9,
              dashArray: state.routeCoordinates.length === 2 ? '8, 6' : null
            }).addTo(map);
          } else {
            routeLine.setLatLngs(pts);
          }
        } else if (routeLine) {
          map.removeLayer(routeLine);
          routeLine = null;
        }
      }

      window.CABZ_HANDLE_COMMAND = function(cmd) {
        if (!cmd) return;
        if (cmd.type === 'SYNC_STATE') {
          syncState(cmd.payload);
        } else if (cmd.type === 'ZOOM_IN') {
          map.setZoom(Math.min(19, map.getZoom() + 1));
        } else if (cmd.type === 'ZOOM_OUT') {
          map.setZoom(Math.max(4, map.getZoom() - 1));
        } else if (cmd.type === 'RECENTER' && cmd.payload) {
          map.setView([cmd.payload.latitude, cmd.payload.longitude], cmd.payload.zoom || Math.max(map.getZoom(), 15), { animate: true });
        } else if (cmd.type === 'FIT_BOUNDS' && Array.isArray(cmd.payload) && cmd.payload.length >= 2) {
          var bounds = L.latLngBounds(cmd.payload.map(function(p) { return [p.latitude, p.longitude]; }));
          map.fitBounds(bounds, { padding: [44, 44], maxZoom: 16 });
        }
      };

      window.addEventListener('message', function(ev) {
        try {
          var data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
          window.CABZ_HANDLE_COMMAND(data);
        } catch (e) {}
      });

      postMsg({ type: 'MAP_READY' });
    })();
  </script>
</body>
</html>`;
}
