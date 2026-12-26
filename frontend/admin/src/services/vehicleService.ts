import { api } from './api';
import { Vehicle, ApiResponse, VehiclesListResponse } from '../types';

export const vehicleService = {
  async listVehicles(params?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<VehiclesListResponse> {
    const response = await api.get<ApiResponse<VehiclesListResponse>>('/admin/vehicles', {
      params,
    });
    return response.data.data;
  },

  async getVehicle(vehicleId: string): Promise<Vehicle> {
    const response = await api.get<ApiResponse<{ vehicle: Vehicle }>>(`/admin/vehicles/${vehicleId}`);
    return response.data.data.vehicle;
  },

  async verifyVehicle(vehicleId: string, notes?: string): Promise<Vehicle> {
    const response = await api.post<ApiResponse<{ vehicle: Vehicle }>>(
      `/admin/vehicles/${vehicleId}/verify`,
      { notes }
    );
    return response.data.data.vehicle;
  },

  async rejectVehicle(vehicleId: string, reason: string): Promise<Vehicle> {
    const response = await api.post<ApiResponse<{ vehicle: Vehicle }>>(
      `/admin/vehicles/${vehicleId}/reject`,
      { reason }
    );
    return response.data.data.vehicle;
  },
};

export default vehicleService;

