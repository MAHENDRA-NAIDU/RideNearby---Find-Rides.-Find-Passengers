import { api } from './api';
import { Town, Route } from '../types';

export interface TownsResponse {
  code: number;
  message: string;
  data: {
    towns: Town[];
    total: number;
  };
}

export interface TownRoutesResponse {
  code: number;
  message: string;
  data: {
    routes: Route[];
  };
}

export const townService = {
  /**
   * Fetch all active towns supported by the platform.
   */
  async getActiveTowns(query?: { q?: string; state?: string }): Promise<Town[]> {
    const params = new URLSearchParams();
    if (query?.q) params.append('q', query.q);
    if (query?.state) params.append('state', query.state);

    const { data } = await api.get<TownsResponse>(`/towns?${params.toString()}`);
    return data.data.towns;
  },

  /**
   * Fetch single town details by ID.
   */
  async getTownById(townId: string): Promise<Town> {
    const { data } = await api.get<{ code: number; message: string; data: { town: Town } }>(
      `/towns/${townId}`
    );
    return data.data.town;
  },

  /**
   * Fetch approved transit routes for a town.
   */
  async getTownRoutes(townId: string): Promise<Route[]> {
    const { data } = await api.get<TownRoutesResponse>(`/towns/${townId}/routes`);
    return data.data.routes || [];
  },
};

