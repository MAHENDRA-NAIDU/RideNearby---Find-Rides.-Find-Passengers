import { api } from './api';
import { AdminAnalytics, AdminRide, ApiResponse, User } from '../types';

export const operationsService = {
  async getAnalytics(): Promise<AdminAnalytics> {
    const res = await api.get<ApiResponse<{ analytics: AdminAnalytics }>>('/admin/analytics');
    return res.data.data.analytics;
  },

  async listRides(params?: {
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{ rides: AdminRide[]; total: number; page: number; totalPages: number }> {
    const res = await api.get<
      ApiResponse<{ rides: AdminRide[]; total: number; page: number; totalPages: number }>
    >('/admin/rides', { params });
    return res.data.data;
  },

  async cancelRide(rideId: string, reason?: string): Promise<AdminRide> {
    const res = await api.post<ApiResponse<{ ride: AdminRide }>>(`/admin/rides/${rideId}/cancel`, {
      reason,
    });
    return res.data.data.ride;
  },

  async listUsers(params?: {
    role?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{ users: User[]; total: number; page: number; totalPages: number }> {
    const res = await api.get<
      ApiResponse<{ users: User[]; total: number; page: number; totalPages: number }>
    >('/admin/users', { params });
    return res.data.data;
  },

  async updateUserStatus(userId: string, isActive: boolean): Promise<User> {
    const res = await api.patch<ApiResponse<{ user: User }>>(`/admin/users/${userId}/status`, {
      isActive,
    });
    return res.data.data.user;
  },
};

export default operationsService;
