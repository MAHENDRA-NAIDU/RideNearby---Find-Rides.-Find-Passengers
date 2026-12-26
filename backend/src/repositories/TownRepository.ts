import { Town, ITown, ITownDocument } from '../models/Town';
import { IGeoPoint, IGeoBoundary } from '../types/geo';

export interface TownDTO {
  id: string;
  name: string;
  state: string;
  country: string;
  center: IGeoPoint;
  boundary?: IGeoBoundary;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export class TownRepository {
  static toDTO(doc: ITownDocument): TownDTO {
    return {
      id: doc._id.toString(),
      name: doc.name,
      state: doc.state,
      country: doc.country,
      center: doc.center,
      boundary: doc.boundary,
      isActive: doc.isActive,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }

  static async create(data: {
    name: string;
    state: string;
    country?: string;
    center: [number, number]; // [lng, lat]
    boundary?: IGeoBoundary;
  }): Promise<TownDTO> {
    const town = new Town({
      name: data.name.trim(),
      state: data.state.trim(),
      country: data.country || 'India',
      center: {
        type: 'Point',
        coordinates: data.center,
      },
      boundary: data.boundary,
    });
    const saved = await town.save();
    return this.toDTO(saved);
  }

  static async findById(id: string): Promise<TownDTO | null> {
    const doc = await Town.findById(id).exec();
    return doc ? this.toDTO(doc) : null;
  }

  static async findByName(name: string, state: string): Promise<TownDTO | null> {
    const doc = await Town.findOne({
      name: new RegExp(`^${name.trim()}$`, 'i'),
      state: new RegExp(`^${state.trim()}$`, 'i'),
    }).exec();
    return doc ? this.toDTO(doc) : null;
  }

  static async findAllActive(): Promise<TownDTO[]> {
    const docs = await Town.find({ isActive: true }).sort({ name: 1 }).exec();
    return docs.map((d) => this.toDTO(d));
  }

  static async findNearPoint(lng: number, lat: number, maxDistanceMeters: number = 25000): Promise<TownDTO[]> {
    const docs = await Town.find({
      isActive: true,
      center: {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [lng, lat],
          },
          $maxDistance: maxDistanceMeters,
        },
      },
    }).exec();
    return docs.map((d) => this.toDTO(d));
  }

  static async update(id: string, updates: Partial<ITown>): Promise<TownDTO | null> {
    const updated = await Town.findByIdAndUpdate(id, updates, { new: true, runValidators: true }).exec();
    return updated ? this.toDTO(updated) : null;
  }
}

