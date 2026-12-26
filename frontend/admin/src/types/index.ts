export type UserRole = 'PASSENGER' | 'DRIVER' | 'ADMIN';

export interface User {
  id: string;
  name: string;
  username?: string;
  email?: string;
  phoneNumber: string;
  avatarUrl?: string;
  role: UserRole;
  isEmailVerified?: boolean;
  isPhoneVerified: boolean;
  isActive?: boolean;
  createdAt?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export type DriverVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';
export type DriverDutyStatus = 'OFF_DUTY' | 'ON_DUTY';

export interface Driver {
  id: string;
  userId: string;
  verificationStatus: DriverVerificationStatus;
  dutyStatus: DriverDutyStatus;
  selectedRouteId?: string | null;
  selectedDirection?: string;
  activeVehicleId?: string | null;
  dutyStartedAt?: string | null;
  licenseNumber?: string | null;
  licenseFrontUrl?: string | null;
  licenseBackUrl?: string | null;
  selfieUrl?: string | null;
  createdAt?: string;
  updatedAt?: string;
  user?: {
    name: string;
    phoneNumber?: string;
    email?: string;
    username?: string;
    avatarUrl?: string;
    role: string;
  };
}

export type VehicleType = 'AUTO_RICKSHAW' | 'TAXI' | 'CAB' | 'BIKE' | 'MINIBUS' | 'OTHER';
export type VehicleVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface Vehicle {
  id: string;
  driverId: string;
  vehicleType: VehicleType;
  registrationNumber: string;
  capacity?: number;
  rcPhotoUrl?: string | null;
  vehiclePhotoUrl?: string | null;
  verificationStatus: VehicleVerificationStatus;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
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
  boundary?: {
    type: 'Polygon';
    coordinates: number[][][];
  };
  hasBoundary?: boolean;
  isActive: boolean;
  createdAt?: string;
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
  createdAt?: string;
}

export interface AdminRide {
  id: string;
  rideId: string;
  passengerName: string;
  passengerPhone?: string;
  driverName?: string;
  driverPhone?: string;
  vehicleType?: string;
  vehicleReg?: string;
  pickup: { address: string; coordinates: [number, number] };
  dropoff: { address: string; coordinates: [number, number] };
  distanceKm?: number;
  rating?: number;
  review?: string;
  cancelReason?: string;
  status: string;
  createdAt?: string;
}

export interface AdminAnalytics {
  users: { total: number; passengers: number; drivers: number; suspended: number };
  fleet: { onDutyDrivers: number; onlineVehicles: number };
  rides: {
    total: number;
    active: number;
    completed: number;
    cancelled: number;
    averageRating: number | null;
    ratingCount: number;
  };
  reports: { open: number; total: number };
}

export interface ApiResponse<T> {
  code?: number;
  success?: boolean;
  message?: string;
  data: T;
}

export interface DriversListResponse {
  drivers: Driver[];
  total: number;
}

export interface VehiclesListResponse {
  vehicles: Vehicle[];
  total: number;
}

export interface TownsListResponse {
  towns: Town[];
  total: number;
}

export interface RoutesListResponse {
  routes: Route[];
  total: number;
}

