import { api } from './api';
import { Town, ApiResponse, TownsListResponse } from '../types';

export const townService = {
  async listTowns(params?: { q?: string; state?: string }): Promise<Town[]> {
    const response = await api.get<ApiResponse<TownsListResponse>>('/towns', { params });
    return response.data.data.towns;
  },

  async getTown(townId: string): Promise<Town> {
    const response = await api.get<ApiResponse<{ town: Town }>>(`/towns/${townId}`);
    return response.data.data.town;
  },

  async createTown(data: {
    name: string;
    state: string;
    country?: string;
    center: {
      type: 'Point';
      coordinates: [number, number]; // [lng, lat]
    };
    boundary?: {
      type: 'Polygon';
      coordinates: number[][][];
    };
  }): Promise<Town> {
    const response = await api.post<ApiResponse<{ town: Town }>>('/towns/admin', data);
    return response.data.data.town;
  },

  async updateTown(
    townId: string,
    data: Partial<{
      name: string;
      state: string;
      country: string;
      isActive: boolean;
      center: {
        type: 'Point';
        coordinates: [number, number];
      };
      boundary: {
        type: 'Polygon';
        coordinates: number[][][];
      };
    }>
  ): Promise<Town> {
    const response = await api.patch<ApiResponse<{ town: Town }>>(`/towns/admin/${townId}`, data);
    return response.data.data.town;
  },

  async deleteTown(townId: string): Promise<Town> {
    const response = await api.delete<ApiResponse<{ town: Town }>>(`/towns/admin/${townId}`);
    return response.data.data.town;
  },
};

export default townService;

