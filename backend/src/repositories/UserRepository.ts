import { User, IUser, IUserDocument } from '../models/User';
import { normalizePhoneNumber } from '../types/geo';

export interface UserDTO {
  id: string;
  name: string;
  username?: string;
  email?: string;
  avatarUrl?: string;
  phoneNumber?: string;
  role: string;
  isPhoneVerified: boolean;
  isEmailVerified?: boolean;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export class UserRepository {
  static toDTO(doc: IUserDocument): UserDTO {
    return {
      id: doc._id.toString(),
      name: doc.name,
      username: doc.username,
      email: doc.email,
      avatarUrl: doc.avatarUrl,
      phoneNumber: doc.phoneNumber,
      role: doc.role,
      isPhoneVerified: doc.isPhoneVerified,
      isEmailVerified: doc.isEmailVerified,
      isActive: doc.isActive,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }

  static async create(data: Partial<IUser>): Promise<UserDTO> {
    const user = new User(data);
    const saved = await user.save();
    return this.toDTO(saved);
  }

  static async findById(id: string): Promise<UserDTO | null> {
    const doc = await User.findById(id).exec();
    return doc ? this.toDTO(doc) : null;
  }

  static async findByPhoneNumber(phoneNumber: string): Promise<UserDTO | null> {
    const normalized = normalizePhoneNumber(phoneNumber);
    const doc = await User.findOne({ phoneNumber: normalized }).exec();
    return doc ? this.toDTO(doc) : null;
  }

  static async update(id: string, updates: Partial<IUser>): Promise<UserDTO | null> {
    const updated = await User.findByIdAndUpdate(id, updates, { new: true, runValidators: true }).exec();
    return updated ? this.toDTO(updated) : null;
  }

  static async setPhoneVerified(id: string): Promise<UserDTO | null> {
    return this.update(id, { isPhoneVerified: true });
  }
}

