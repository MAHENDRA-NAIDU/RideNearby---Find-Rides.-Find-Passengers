import { Types } from 'mongoose';
import { Route, IRoute, IRouteDocument } from '../models/Route';
import { IGeoLineString } from '../types/geo';

export interface RouteDTO {
  id: string;
  townId: string;
  name: string;
  geometry: IGeoLineString;
  directions: string[];
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export class RouteRepository {
  static toDTO(doc: IRouteDocument): RouteDTO {
    return {
      id: doc._id.toString(),
      townId: doc.townId.toString(),
      name: doc.name,
      geometry: doc.geometry,
      directions: doc.directions,
      isActive: doc.isActive,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    };
  }

  static async create(data: {
    townId: string | Types.ObjectId;
    name: string;
    coordinates: [number, number][]; // [[lng, lat], ...]
    directions?: string[];
  }): Promise<RouteDTO> {
    const route = new Route({
      townId: new Types.ObjectId(data.townId),
      name: data.name.trim(),
      geometry: {
        type: 'LineString',
        coordinates: data.coordinates,
      },
      directions: data.directions || ['OUTBOUND', 'INBOUND'],
    });
    const saved = await route.save();
    return this.toDTO(saved);
  }

  static async findById(id: string): Promise<RouteDTO | null> {
    const doc = await Route.findById(id).exec();
    return doc ? this.toDTO(doc) : null;
  }

  static async findByTownId(townId: string): Promise<RouteDTO[]> {
    const docs = await Route.find({ townId: new Types.ObjectId(townId), isActive: true }).exec();
    return docs.map((d) => this.toDTO(d));
  }

  static async findNearPoint(
    townId: string,
    lng: number,
    lat: number,
    maxDistanceMeters: number = 2000
  ): Promise<RouteDTO[]> {
    const docs = await Route.find({
      townId: new Types.ObjectId(townId),
      isActive: true,
      geometry: {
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

  static async update(id: string, updates: Partial<IRoute>): Promise<RouteDTO | null> {
    const updated = await Route.findByIdAndUpdate(id, updates, { new: true, runValidators: true }).exec();
    return updated ? this.toDTO(updated) : null;
  }
}

