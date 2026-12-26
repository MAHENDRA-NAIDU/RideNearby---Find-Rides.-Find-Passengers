import { WaitingPin } from '../types';
import { api } from './api';

export interface WaitingPinResponse {
  code: number;
  message: string;
  data: { pin: WaitingPin };
}

export interface NearbyPinsResponse {
  code: number;
  message: string;
  data: { pins: PublicWaitingPin[]; total: number };
}

export interface PublicWaitingPin {
  id: string;
  townId: string;
  location: { type: 'Point'; coordinates: [number, number] };
  status: string;
  expiresAt: string;
  remainingSeconds: number;
  createdAt?: string;
}

export const pinService = {
  async createPin(townId: string, coordinates: [number, number]): Promise<WaitingPin> {
    const response = await api.post<WaitingPinResponse>('/pins', { townId, coordinates });
    return response.data.data.pin;
  },

  async getMyActivePin(): Promise<WaitingPin | null> {
    try {
      const response = await api.get<WaitingPinResponse>('/pins/me');
      return response.data.data.pin;
    } catch (err: any) {
      // 404 means no active pin — not an error
      if (err?.response?.status === 404) {
        return null;
      }
      throw err;
    }
  },

  async cancelPin(pinId: string): Promise<WaitingPin> {
    const response = await api.delete<WaitingPinResponse>(`/pins/${pinId}`);
    return response.data.data.pin;
  },

  async getNearbyPins(
    townId: string,
    lng?: number,
    lat?: number,
    radius?: number
  ): Promise<PublicWaitingPin[]> {
    const params: Record<string, string | number> = { townId };
    if (lng !== undefined) params.lng = lng;
    if (lat !== undefined) params.lat = lat;
    if (radius !== undefined) params.radius = radius;

    const response = await api.get<NearbyPinsResponse>('/pins/nearby', { params });
    return response.data.data.pins;
  },
};
