import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, AuthTokens } from '../types';
import { authService } from '../services/authService';

interface AuthContextType {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isLoading: boolean;
  loginWithOtp: (phoneNumber: string, otp: string) => Promise<void>;
  loginWithEmail: (identifier: string, password: string) => Promise<void>;
  registerAdmin: (payload: {
    name: string;
    username: string;
    email: string;
    password: string;
    inviteCode: string;
    otp: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem('rn_admin_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [accessToken, setAccessToken] = useState<string | null>(() => {
    return localStorage.getItem('rn_admin_token');
  });

  const [isLoading, setIsLoading] = useState<boolean>(true);

  const setSession = (newUser: User, tokens: AuthTokens) => {
    localStorage.setItem('rn_admin_token', tokens.accessToken);
    localStorage.setItem('rn_admin_refresh_token', tokens.refreshToken);
    localStorage.setItem('rn_admin_user', JSON.stringify(newUser));
    setAccessToken(tokens.accessToken);
    setUser(newUser);
  };

  const clearSession = () => {
    localStorage.removeItem('rn_admin_token');
    localStorage.removeItem('rn_admin_refresh_token');
    localStorage.removeItem('rn_admin_user');
    setAccessToken(null);
    setUser(null);
  };

  const loginWithOtp = async (phoneNumber: string, otp: string) => {
    const data = await authService.verifyOtp(phoneNumber, otp);
    if (data.user.role !== 'ADMIN') {
      clearSession();
      throw new Error('Access denied. Administrator privileges required.');
    }
    setSession(data.user, data.tokens);
  };

  const loginWithEmail = async (identifier: string, password: string) => {
    const data = await authService.loginWithEmail(identifier, password);
    if (data.user.role !== 'ADMIN') {
      clearSession();
      throw new Error('Access denied. Administrator privileges required.');
    }
    setSession(data.user, data.tokens);
  };

  const registerAdmin = async (payload: {
    name: string;
    username: string;
    email: string;
    password: string;
    inviteCode: string;
    otp: string;
  }) => {
    const data = await authService.verifyAdminRegisterOtp(payload);
    if (data.user.role !== 'ADMIN') {
      clearSession();
      throw new Error('Access denied. Administrator privileges required.');
    }
    setSession(data.user, data.tokens);
  };

  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      clearSession();
    }
  };

  const refreshProfile = async () => {
    try {
      const profile = await authService.getProfile();
      if (profile.role !== 'ADMIN') {
        clearSession();
        return;
      }
      setUser(profile);
      localStorage.setItem('rn_admin_user', JSON.stringify(profile));
    } catch {
      clearSession();
    }
  };

  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem('rn_admin_token');
      if (token) {
        await refreshProfile();
      }
      setIsLoading(false);
    };

    initAuth();

    const handleLogoutEvent = () => clearSession();
    window.addEventListener('admin:logout', handleLogoutEvent);
    return () => window.removeEventListener('admin:logout', handleLogoutEvent);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        isAuthenticated: !!user && !!accessToken && user.role === 'ADMIN',
        isAdmin: !!user && user.role === 'ADMIN',
        isLoading,
        loginWithOtp,
        loginWithEmail,
        registerAdmin,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;

