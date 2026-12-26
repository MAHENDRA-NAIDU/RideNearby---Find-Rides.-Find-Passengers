import { api } from './api';
import { Driver, ApiResponse, DriversListResponse } from '../types';

export const driverService = {
  async listDrivers(params?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<DriversListResponse> {
    const response = await api.get<ApiResponse<DriversListResponse>>('/admin/drivers', {
      params,
    });
    return response.data.data;
  },

  async getDriver(driverId: string): Promise<Driver> {
    const response = await api.get<ApiResponse<{ driver: Driver }>>(`/admin/drivers/${driverId}`);
    return response.data.data.driver;
  },

  async verifyDriver(driverId: string, notes?: string): Promise<Driver> {
    const response = await api.post<ApiResponse<{ driver: Driver }>>(
      `/admin/drivers/${driverId}/verify`,
      { notes }
    );
    return response.data.data.driver;
  },

  async rejectDriver(driverId: string, reason: string): Promise<Driver> {
    const response = await api.post<ApiResponse<{ driver: Driver }>>(
      `/admin/drivers/${driverId}/reject`,
      { reason }
    );
    return response.data.data.driver;
  },
};

export default driverService;

