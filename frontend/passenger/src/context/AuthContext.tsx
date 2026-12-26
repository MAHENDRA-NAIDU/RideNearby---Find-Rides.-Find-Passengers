import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, AuthTokens } from '../types';
import authService from '../services/authService';

interface AuthContextType {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setSession: (user: User, tokens: AuthTokens) => void;
  updateUser: (updated: User) => void;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  updateProfileName: (name: string) => Promise<User>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem('rn_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [accessToken, setAccessToken] = useState<string | null>(() => {
    return localStorage.getItem('rn_access_token');
  });

  const [isLoading, setIsLoading] = useState<boolean>(true);

  const setSession = (newUser: User, tokens: AuthTokens) => {
    localStorage.setItem('rn_access_token', tokens.accessToken);
    localStorage.setItem('rn_refresh_token', tokens.refreshToken);
    localStorage.setItem('rn_user', JSON.stringify(newUser));
    setAccessToken(tokens.accessToken);
    setUser(newUser);
  };

  const updateUser = (updated: User) => {
    localStorage.setItem('rn_user', JSON.stringify(updated));
    setUser(updated);
  };

  const clearSession = () => {
    localStorage.removeItem('rn_access_token');
    localStorage.removeItem('rn_refresh_token');
    localStorage.removeItem('rn_user');
    setAccessToken(null);
    setUser(null);
  };

  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      clearSession();
    }
  };

  const logoutAll = async () => {
    try {
      await authService.logoutAll();
    } finally {
      clearSession();
    }
  };

  const updateProfileName = async (name: string): Promise<User> => {
    const updatedUser = await authService.updateProfile(name);
    setUser(updatedUser);
    localStorage.setItem('rn_user', JSON.stringify(updatedUser));
    return updatedUser;
  };

  const refreshProfile = async () => {
    try {
      const freshUser = await authService.getProfile();
      setUser(freshUser);
      localStorage.setItem('rn_user', JSON.stringify(freshUser));
    } catch {
      clearSession();
    }
  };

  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem('rn_access_token');
      if (token) {
        await refreshProfile();
      }
      setIsLoading(false);
    };

    initAuth();

    const handleLogoutEvent = () => clearSession();
    window.addEventListener('auth:logout', handleLogoutEvent);
    return () => window.removeEventListener('auth:logout', handleLogoutEvent);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        isAuthenticated: !!user && !!accessToken,
        isLoading,
        setSession,
        updateUser,
        logout,
        logoutAll,
        updateProfileName,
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
