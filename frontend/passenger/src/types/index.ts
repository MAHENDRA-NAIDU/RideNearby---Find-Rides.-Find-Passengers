export type UserRole = 'PASSENGER' | 'DRIVER' | 'ADMIN';

export interface User {
  id: string;
  name: string;
  username?: string;
  email?: string;
  avatarUrl?: string;
  phoneNumber?: string;
  role: UserRole;
  isPhoneVerified: boolean;
  isEmailVerified?: boolean;
  hasPassword?: boolean;
  isActive?: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  data: {
    user: User;
    tokens: AuthTokens;
  };
}

export interface Town {
  id: string;
  name: string;
  state: string;
  country: string;
  center: {
    type: 'Point';
    coordinates: [number, number]; // [lng, lat]
  };
  hasBoundary?: boolean;
  isActive: boolean;
}

export interface Route {
  id: string;
  townId: string;
  name: string;
  geometry: {
    type: 'LineString';
    coordinates: [number, number][]; // [[lng, lat], ...]
  };
  directions: string[];
  isActive: boolean;
}

export interface VehicleLocation {
  vehicleId: string;
  driverId: string;
  vehicleType: string;
  registrationNumber: string;
  currentLocation: {
    type: 'Point';
    coordinates: [number, number];
  };
  heading?: number;
  speed?: number;
  isOnline: boolean;
  updatedAt: string;
  isFresh: boolean;
  routeId?: string;
  direction?: string;
}

export interface WaitingPin {
  id: string;
  passengerId: string;
  townId: string;
  location: {
    type: 'Point';
    coordinates: [number, number];
  };
  status: 'ACTIVE' | 'CANCELLED' | 'EXPIRED';
  expiresAt: string;
  remainingSeconds: number;
  createdAt?: string;
}

