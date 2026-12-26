import { api } from './api';
import { User, AuthTokens, ApiResponse } from '../types';

export interface VerifyOtpResponseData {
  user: User;
  tokens: AuthTokens;
}

export const authService = {
  async requestOtp(phoneNumber: string): Promise<{ success: boolean; message: string }> {
    const response = await api.post('/auth/otp/request', { phoneNumber });
    return response.data;
  },

  async verifyOtp(phoneNumber: string, otp: string): Promise<VerifyOtpResponseData> {
    const response = await api.post<ApiResponse<VerifyOtpResponseData>>('/auth/otp/verify', {
      phoneNumber,
      otp,
    });
    return response.data.data;
  },

  async loginWithEmail(identifier: string, password: string): Promise<VerifyOtpResponseData> {
    const response = await api.post<ApiResponse<VerifyOtpResponseData>>('/auth/email/login', {
      identifier,
      password,
      role: 'ADMIN',
    });
    return response.data.data;
  },

  async requestAdminRegisterOtp(payload: {
    name: string;
    username: string;
    email: string;
    password: string;
    inviteCode: string;
  }): Promise<{ success: boolean; message: string }> {
    const response = await api.post('/auth/admin/register/request-otp', payload);
    return response.data;
  },

  async verifyAdminRegisterOtp(payload: {
    name: string;
    username: string;
    email: string;
    password: string;
    inviteCode: string;
    otp: string;
  }): Promise<VerifyOtpResponseData> {
    const response = await api.post<ApiResponse<VerifyOtpResponseData>>('/auth/admin/register/verify', payload);
    return response.data.data;
  },

  async getProfile(): Promise<User> {
    const response = await api.get<ApiResponse<{ user: User }>>('/me');
    return response.data.data.user;
  },

  async logout(): Promise<void> {
    const refreshToken = localStorage.getItem('rn_admin_refresh_token');
    if (refreshToken) {
      await api.post('/auth/logout', { refreshToken }).catch(() => {});
    }
  },
};

export default authService;

