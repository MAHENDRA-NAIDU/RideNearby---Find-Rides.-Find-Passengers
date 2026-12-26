import api from './api';
import { User, AuthResponse } from '../types';

/**
 * Normalizes any Indian mobile number string into standard E.164 format (+91XXXXXXXXXX).
 * Strips spaces, hyphens, and leading zeroes.
 */
export function normalizeIndianPhoneNumber(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `+91${digits.slice(1)}`;
  }
  return input.startsWith('+') ? input : `+${digits}`;
}

export function isValidIndianMobileNumber(phone: string): boolean {
  const normalized = normalizeIndianPhoneNumber(phone);
  // Must match +91 followed by 10 digits starting with 6, 7, 8, or 9
  return /^\+91[6-9]\d{9}$/.test(normalized);
}

export function maskPhoneNumber(phone: string): string {
  const normalized = normalizeIndianPhoneNumber(phone);
  if (normalized.length >= 13) {
    return `${normalized.slice(0, 5)} **** ${normalized.slice(-3)}`;
  }
  return normalized;
}

export const authService = {
  /**
   * Request an OTP for a phone number.
   */
  async requestOtp(phoneNumber: string): Promise<{ success: boolean; message: string }> {
    const normalized = normalizeIndianPhoneNumber(phoneNumber);
    const { data } = await api.post('/auth/otp/request', { phoneNumber: normalized });
    return data;
  },

  /**
   * Verify an OTP and authenticate or register a Passenger or Driver.
   */
  async verifyOtp(
    phoneNumber: string,
    otp: string,
    name?: string,
    role?: 'PASSENGER' | 'DRIVER'
  ): Promise<AuthResponse['data']> {
    const normalized = normalizeIndianPhoneNumber(phoneNumber);
    const { data } = await api.post('/auth/otp/verify', {
      phoneNumber: normalized,
      otp: otp.trim(),
      ...(name?.trim() ? { name: name.trim() } : {}),
      ...(role ? { role } : {}),
    });
    return data.data;
  },

  /**
   * Request Email OTP via Brevo for Email + Username + Password registration.
   */
  async requestEmailRegisterOtp(payload: {
    name: string;
    username: string;
    email: string;
    password: string;
    role: 'PASSENGER' | 'DRIVER';
  }): Promise<{ success: boolean; message: string }> {
    const { data } = await api.post('/auth/email/register/request-otp', payload);
    return data;
  },

  /**
   * Verify Email OTP and create Passenger or Driver account.
   */
  async verifyEmailRegister(payload: {
    name: string;
    username: string;
    email: string;
    password: string;
    otp: string;
    role: 'PASSENGER' | 'DRIVER';
  }): Promise<AuthResponse['data']> {
    const { data } = await api.post('/auth/email/register/verify', payload);
    return data.data;
  },

  /**
   * Sign in with Email or Username + Password.
   */
  async loginWithEmail(
    identifier: string,
    password: string,
    role: 'PASSENGER' | 'DRIVER'
  ): Promise<AuthResponse['data']> {
    const { data } = await api.post('/auth/email/login', {
      identifier: identifier.trim(),
      password,
      role,
    });
    return data.data;
  },

  /**
   * Sign in / Register with Google OAuth ID Token.
   */
  async loginWithGoogle(
    idToken: string,
    role: 'PASSENGER' | 'DRIVER'
  ): Promise<AuthResponse['data']> {
    const { data } = await api.post('/auth/google', { idToken, role });
    return data.data;
  },

  /**
   * Fetch current authenticated user profile.
   */
  async getProfile(): Promise<User> {
    const { data } = await api.get('/me');
    return data.data.user;
  },

  /**
   * Update user name, username, or avatar URL.
   */
  async updateProfile(payload: { name?: string; username?: string; avatarUrl?: string } | string): Promise<User> {
    const body = typeof payload === 'string' ? { name: payload.trim() } : payload;
    const { data } = await api.patch('/me', body);
    return data.data.user;
  },

  /**
   * Upload profile photo (Cloudinary in production, data URL fallback in dev).
   */
  async uploadProfilePhoto(imageDataUrl: string): Promise<User> {
    const { data } = await api.post('/me/photo', { imageDataUrl });
    return data.data.user;
  },

  /**
   * Set or change account password.
   */
  async changePassword(newPassword: string, currentPassword?: string): Promise<void> {
    await api.patch('/me/password', {
      newPassword,
      ...(currentPassword ? { currentPassword } : {}),
    });
  },

  /**
   * Request a 6-digit password reset OTP via Brevo email.
   */
  async requestForgotPassword(email: string): Promise<{ success: boolean; message: string }> {
    const { data } = await api.post('/auth/email/forgot-password', { email: email.trim().toLowerCase() });
    return data;
  },

  /**
   * Reset password using 6-digit email OTP.
   */
  async resetPassword(
    email: string,
    otp: string,
    newPassword: string
  ): Promise<{ success: boolean; message: string }> {
    const { data } = await api.post('/auth/email/reset-password', {
      email: email.trim().toLowerCase(),
      otp: otp.trim(),
      newPassword,
    });
    return data;
  },

  /**
   * Terminate current refresh token session.
   */
  async logout(): Promise<void> {
    const refreshToken = localStorage.getItem('rn_refresh_token');
    if (refreshToken) {
      await api.post('/auth/logout', { refreshToken }).catch(() => {});
    }
  },

  /**
   * Revoke all active sessions for this passenger across all devices.
   */
  async logoutAll(): Promise<void> {
    await api.post('/auth/logout-all');
  },
};

export default authService;
