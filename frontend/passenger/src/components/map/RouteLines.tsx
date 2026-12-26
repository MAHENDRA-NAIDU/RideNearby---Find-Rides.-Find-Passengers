import React from 'react';
import { Polyline, Tooltip } from 'react-leaflet';
import { Route } from '../../types';

interface RouteLinesProps {
  routes: Route[];
}

export const RouteLines: React.FC<RouteLinesProps> = ({ routes }) => {
  return (
    <>
      {routes.map((route) => {
        if (!route.geometry || !route.geometry.coordinates) return null;

        // Convert GeoJSON [lng, lat] to Leaflet [lat, lng]
        const positions: [number, number][] = route.geometry.coordinates.map(
          ([lng, lat]) => [lat, lng]
        );

        if (positions.length < 2) return null;

        return (
          <Polyline
            key={route.id}
            positions={positions}
            pathOptions={{
              color: '#243D32',
              weight: 4,
              opacity: 0.75,
              dashArray: '6, 8',
            }}
          >
            <Tooltip sticky className="custom-route-tooltip">
              <div className="text-xs font-semibold text-forest-900">{route.name}</div>
            </Tooltip>
          </Polyline>
        );
      })}
    </>
  );
};

