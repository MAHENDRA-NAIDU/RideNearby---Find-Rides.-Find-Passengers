/**
 * TownService — Business logic for town management.
 *
 * This service sits between routes/controllers and the database.
 * It enforces business rules like duplicate prevention and safe deletion.
 */
import { Town } from '../models/Town';
import { Route } from '../models/Route';
import { TownRepository, TownDTO } from '../repositories/TownRepository';
import { RouteRepository, RouteDTO } from '../repositories/RouteRepository';
import { IGeoBoundary } from '../types/geo';

export interface CreateTownData {
  name: string;
  state: string;
  country?: string;
  center: [number, number];
  boundary?: IGeoBoundary;
}

export interface UpdateTownData {
  name?: string;
  state?: string;
  country?: string;
  center?: [number, number];
  boundary?: IGeoBoundary | null;
  isActive?: boolean;
}

export interface TownListResult {
  towns: TownDTO[];
  total: number;
}

export class TownService {
  /**
   * List all active towns, optionally filtered by name search or state.
   */
  static async listActiveTowns(query?: {
    q?: string;
    state?: string;
  }): Promise<TownListResult> {
    const filter: Record<string, any> = { isActive: true };

    if (query?.q) {
      filter.name = { $regex: query.q.trim(), $options: 'i' };
    }
    if (query?.state) {
      filter.state = { $regex: `^${query.state.trim()}$`, $options: 'i' };
    }

    const docs = await Town.find(filter).sort({ name: 1 }).exec();
    const towns = docs.map((d) => TownRepository.toDTO(d));
    return { towns, total: towns.length };
  }

  /**
   * Get a single active town by ID.
   * Returns null if not found or inactive.
   */
  static async getTownById(townId: string): Promise<TownDTO | null> {
    const town = await TownRepository.findById(townId);
    if (!town || !town.isActive) return null;
    return town;
  }

  /**
   * Get all active routes for a specific town.
   */
  static async getTownRoutes(townId: string): Promise<RouteDTO[]> {
    return RouteRepository.findByTownId(townId);
  }

  /**
   * Admin: Create a new town.
   * Prevents duplicate towns by name+state combination.
   */
  static async createTown(data: CreateTownData): Promise<TownDTO> {
    // Check for duplicate (name + state combination must be unique)
    const existing = await TownRepository.findByName(data.name, data.state);
    if (existing) {
      throw new Error(`CONFLICT: A town named "${data.name}" already exists in "${data.state}".`);
    }

    return TownRepository.create(data);
  }

  /**
   * Admin: Update a town's details.
   * Handles partial updates; name+state uniqueness is re-checked if changed.
   */
  static async updateTown(townId: string, updates: UpdateTownData): Promise<TownDTO | null> {
    const existing = await TownRepository.findById(townId);
    if (!existing) return null;

    // If renaming, verify there is no name collision in the same state
    if (updates.name || updates.state) {
      const newName = updates.name || existing.name;
      const newState = updates.state || existing.state;
      const collision = await TownRepository.findByName(newName, newState);
      if (collision && collision.id !== townId) {
        throw new Error(
          `CONFLICT: A town named "${newName}" already exists in "${newState}".`
        );
      }
    }

    // Build the update document
    const updateDoc: Record<string, any> = {};
    if (updates.name !== undefined) updateDoc.name = updates.name;
    if (updates.state !== undefined) updateDoc.state = updates.state;
    if (updates.country !== undefined) updateDoc.country = updates.country;
    if (updates.isActive !== undefined) updateDoc.isActive = updates.isActive;
    if (updates.center !== undefined) {
      updateDoc.center = { type: 'Point', coordinates: updates.center };
    }
    if (updates.boundary !== undefined) {
      // Allow explicit null to remove boundary
      updateDoc.boundary = updates.boundary ?? undefined;
    }

    return TownRepository.update(townId, updateDoc);
  }

  /**
   * Admin: Soft-delete (deactivate) a town.
   *
   * We prefer deactivation over hard deletion because routes and driver records
   * may reference this town. Hard deletion would leave orphan references.
   *
   * Before deactivating, we also deactivate all routes belonging to the town
   * so no driver can select them.
   */
  static async deactivateTown(townId: string): Promise<TownDTO | null> {
    const town = await TownRepository.findById(townId);
    if (!town) return null;

    // Deactivate all routes in this town first
    await Route.updateMany({ townId }, { isActive: false }).exec();

    // Then deactivate the town
    return TownRepository.update(townId, { isActive: false });
  }
}

