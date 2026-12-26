import { api } from './api';
import { Route, ApiResponse, RoutesListResponse } from '../types';

export const routeService = {
  async listTownRoutes(townId: string): Promise<Route[]> {
    const response = await api.get<ApiResponse<RoutesListResponse>>(`/towns/${townId}/routes`);
    return response.data.data.routes;
  },

  async getRoute(routeId: string): Promise<Route> {
    const response = await api.get<ApiResponse<{ route: Route }>>(`/routes/${routeId}`);
    return response.data.data.route;
  },

  async createRoute(data: {
    townId: string;
    name: string;
    geometry: {
      type: 'LineString';
      coordinates: [number, number][]; // [[lng, lat], ...]
    };
    directions: string[];
  }): Promise<Route> {
    const response = await api.post<ApiResponse<{ route: Route }>>('/routes/admin', data);
    return response.data.data.route;
  },

  async updateRoute(
    routeId: string,
    data: Partial<{
      name: string;
      directions: string[];
      isActive: boolean;
      geometry: {
        type: 'LineString';
        coordinates: [number, number][];
      };
    }>
  ): Promise<Route> {
    const response = await api.patch<ApiResponse<{ route: Route }>>(`/routes/admin/${routeId}`, data);
    return response.data.data.route;
  },

  async deleteRoute(routeId: string): Promise<Route> {
    const response = await api.delete<ApiResponse<{ route: Route }>>(`/routes/admin/${routeId}`);
    return response.data.data.route;
  },
};

export default routeService;

