import { api } from './api';

export interface PublicVehicle {
  vehicleId: string;
  vehicleType: string;
  registrationNumber: string;
  capacity?: number;
  driverId?: string;
  driverName?: string;
  driverPhone?: string;
  rating?: number;
  routeName?: string;
  routeId?: string;
  direction?: 'INBOUND' | 'OUTBOUND' | string;
  location?: {
    type: 'Point';
    coordinates: [number, number]; // [lng, lat]
  };
  currentLocation?: {
    type: 'Point';
    coordinates: [number, number];
  };
  heading?: number;
  speed?: number;
  recordedAt?: string;
  updatedAt?: string;
  locationStatus?: 'FRESH' | 'STALE' | 'OFFLINE';
  isOnline?: boolean;
}

export interface TownVehiclesResponse {
  code: number;
  message: string;
  data: {
    vehicles: PublicVehicle[];
    total: number;
  };
}

export const locationService = {
  /**
   * Fetch active, fresh vehicles operating in a selected town.
   */
  async getTownVehicles(townId: string, limit = 50): Promise<PublicVehicle[]> {
    const { data } = await api.get<TownVehiclesResponse>(`/locations/town/${townId}`, {
      params: { limit },
    });
    return data.data.vehicles || [];
  },

  /**
   * Discover active vehicles within a given radius around coordinates.
   */
  async getNearbyVehicles(
    lng: number,
    lat: number,
    radius = 3000,
    limit = 50
  ): Promise<PublicVehicle[]> {
    const { data } = await api.get<TownVehiclesResponse>('/locations/nearby', {
      params: { lng, lat, radius, limit },
    });
    return data.data.vehicles || [];
  },
};

