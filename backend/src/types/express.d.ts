import { UserRole } from '../models/User';

export interface AuthUserDTO {
  id: string;
  name: string;
  username?: string;
  email?: string;
  avatarUrl?: string;
  phoneNumber?: string;
  role: UserRole;
  isPhoneVerified: boolean;
  isEmailVerified: boolean;
  hasPassword?: boolean;
  isActive: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUserDTO;
    }
  }
}

