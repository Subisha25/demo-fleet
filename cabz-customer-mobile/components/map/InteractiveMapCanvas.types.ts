import { LatLng } from '@/services/locationService';

export interface InteractiveMapCanvasProps {
  mode: 'pickup' | 'drop';
  center: LatLng;
  pickupPin?: LatLng | null;
  dropPin?: LatLng | null;
  currentLocation?: LatLng | null;
  routeCoordinates?: LatLng[];
  onSelectCoordinate: (coords: LatLng) => void;
  onMapError?: (message: string) => void;
}

export interface InteractiveMapHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  recenterTo: (coords: LatLng, zoomDelta?: number) => void;
  fitBothPins: () => void;
}
