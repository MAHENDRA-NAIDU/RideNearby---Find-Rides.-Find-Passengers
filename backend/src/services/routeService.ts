/**
 * RouteService — Business logic for route management.
 *
 * Routes belong to towns. A route has an ordered list of coordinates (a LineString)
 * and defines which directions of travel it supports (OUTBOUND, INBOUND, or ROUND).
 */
import { Route } from '../models/Route';
import { Driver } from '../models/Driver';
import { TownRepository } from '../repositories/TownRepository';
import { RouteRepository, RouteDTO } from '../repositories/RouteRepository';
import { Types } from 'mongoose';

export interface CreateRouteData {
  townId: string;
  name: string;
  coordinates: [number, number][];
  directions?: string[];
}

export interface UpdateRouteData {
  name?: string;
  coordinates?: [number, number][];
  directions?: string[];
  isActive?: boolean;
}

export class RouteService {
  /**
   * Get a single route by ID. Returns null if not found.
   */
  static async getRouteById(routeId: string): Promise<RouteDTO | null> {
    return RouteRepository.findById(routeId);
  }

  /**
   * Admin: Create a new route in a town.
   * Validates that the town exists and is active.
   * Prevents duplicate route names within the same town.
   */
  static async createRoute(data: CreateRouteData): Promise<RouteDTO> {
    // Validate the town exists and is active
    const town = await TownRepository.findById(data.townId);
    if (!town) {
      throw new Error('NOT_FOUND: Town does not exist.');
    }
    if (!town.isActive) {
      throw new Error('FORBIDDEN: Cannot add routes to an inactive town.');
    }

    // Check for duplicate route name in the same town
    const existing = await Route.findOne({
      townId: new Types.ObjectId(data.townId),
      name: new RegExp(`^${data.name.trim()}$`, 'i'),
    }).exec();

    if (existing) {
      throw new Error(
        `CONFLICT: A route named "${data.name}" already exists in this town.`
      );
    }

    return RouteRepository.create({
      townId: data.townId,
      name: data.name,
      coordinates: data.coordinates,
      directions: data.directions || ['OUTBOUND', 'INBOUND'],
    });
  }

  /**
   * Admin: Update a route.
   *
   * Important: If a route is being deactivated, drivers who have selected this route
   * will NOT be forcibly kicked off — they will simply be unable to start a NEW duty
   * session on this route. Existing duty is handled by duty service checks.
   */
  static async updateRoute(routeId: string, updates: UpdateRouteData): Promise<RouteDTO | null> {
    const existing = await RouteRepository.findById(routeId);
    if (!existing) return null;

    // If renaming, check for name collision within the same town
    if (updates.name && updates.name.toLowerCase() !== existing.name.toLowerCase()) {
      const collision = await Route.findOne({
        townId: new Types.ObjectId(existing.townId),
        name: new RegExp(`^${updates.name.trim()}$`, 'i'),
        _id: { $ne: new Types.ObjectId(routeId) },
      }).exec();

      if (collision) {
        throw new Error(
          `CONFLICT: A route named "${updates.name}" already exists in this town.`
        );
      }
    }

    const updateDoc: Record<string, any> = {};
    if (updates.name !== undefined) updateDoc.name = updates.name;
    if (updates.directions !== undefined) updateDoc.directions = updates.directions;
    if (updates.isActive !== undefined) updateDoc.isActive = updates.isActive;
    if (updates.coordinates !== undefined) {
      updateDoc.geometry = { type: 'LineString', coordinates: updates.coordinates };
    }

    return RouteRepository.update(routeId, updateDoc);
  }

  /**
   * Admin: Soft-delete (deactivate) a route.
   * We never hard-delete routes because driver history may reference them.
   */
  static async deactivateRoute(routeId: string): Promise<RouteDTO | null> {
    const route = await RouteRepository.findById(routeId);
    if (!route) return null;
    return RouteRepository.update(routeId, { isActive: false });
  }
}

