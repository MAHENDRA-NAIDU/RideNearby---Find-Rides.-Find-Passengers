import React, { useEffect } from 'react';
import { useMap } from 'react-leaflet';

interface MapControllerProps {
  center: [number, number]; // [lat, lng]
  zoom: number;
  trigger?: any;
}

export const MapController: React.FC<MapControllerProps> = ({ center, zoom, trigger }) => {
  const map = useMap();

  useEffect(() => {
    if (center && center[0] !== 0 && center[1] !== 0) {
      map.flyTo(center, zoom, {
        duration: 1.2,
        easeLinearity: 0.25,
      });
    }
  }, [center[0], center[1], zoom, trigger, map]);

  return null;
};

