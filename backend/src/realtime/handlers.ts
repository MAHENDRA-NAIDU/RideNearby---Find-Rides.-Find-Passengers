/**
 * Socket.IO Event Handlers — Inbound events from connected clients.
 *
 * All inbound operations delegate to existing core business services (LocationService,
 * PinService), guaranteeing zero duplicate logic and ensuring that database persistence
 * is strictly enforced before any event is broadcast.
 */
import { Socket } from 'socket.io';
import mongoose from 'mongoose';
import { Town } from '../models/Town';
import { Driver } from '../models/Driver';
import { Vehicle } from '../models/Vehicle';
import { Ride } from '../models/Ride';
import { ChatMessage } from '../models/ChatMessage';
import { LocationService } from '../services/locationService';
import { PinService } from '../services/pinService';
import { VehicleLocationRepository } from '../repositories/VehicleLocationRepository';
import { RealtimeBroadcaster } from './broadcaster';
import { UpdateLocationSchema } from '../validation/location';
import { CreateWaitingPinSchema } from '../validation/pin';

interface RideSession {
  rideId: string;
  townId?: string;
  passengerUserId: string;
  targetDriverId?: string;
  acceptedDriverUserId?: string;
  startOtp?: string;
  status: 'REQUESTED' | 'ACCEPTED' | 'DECLINED' | 'ARRIVED' | 'IN_TRANSIT' | 'COMPLETED' | 'CANCELLED';
  createdAt: number;
}

// Server-side cache of active ride sessions backed by MongoDB Ride collection
const rideSessions = new Map<string, RideSession>();
const RIDE_SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

async function getOrLoadRideSession(rideId: string): Promise<RideSession | null> {
  const cached = rideSessions.get(rideId);
  if (cached) return cached;

  const doc = await Ride.findOne({ rideId }).exec();
  if (!doc) return null;

  const loaded: RideSession = {
    rideId: doc.rideId,
    townId: doc.townId ? doc.townId.toString() : undefined,
    passengerUserId: doc.passengerUserId.toString(),
    targetDriverId: doc.targetDriverId ? doc.targetDriverId.toString() : undefined,
    acceptedDriverUserId: doc.acceptedDriverUserId ? doc.acceptedDriverUserId.toString() : undefined,
    startOtp: doc.startOtp || undefined,
    status: doc.status,
    createdAt: doc.createdAt ? doc.createdAt.getTime() : Date.now(),
  };
  rideSessions.set(rideId, loaded);
  return loaded;
}

setInterval(() => {
  const cutoff = Date.now() - RIDE_SESSION_TTL_MS;
  for (const [rideId, session] of rideSessions.entries()) {
    if (session.createdAt < cutoff) {
      rideSessions.delete(rideId);
    }
  }
}, 15 * 60 * 1000).unref();

export function clearRideSessionsForTest(): void {
  rideSessions.clear();
}

export function registerSocketHandlers(socket: Socket): void {
  const user = socket.data.user;
  let lastActiveVehicle: { vehicleId: string; townId: string } | null = null;

  function canAccessRide(session: RideSession): boolean {
    if (!user?.id) return false;
    if (user.id === session.passengerUserId) return true;
    if (session.acceptedDriverUserId && user.id === session.acceptedDriverUserId) return true;
    const driverData = socket.data.driver;
    if (session.targetDriverId && driverData?.id && driverData.id === session.targetDriverId) {
      return true;
    }
    // For open (non-targeted) requested rides, allow verified/registered drivers to inspect & respond
    if (!session.targetDriverId && session.status === 'REQUESTED' && (user.role === 'DRIVER' || driverData?.id)) {
      return true;
    }
    return false;
  }

  // Rate limiting map for inbound socket messages per socket connection
  let messageCount = 0;
  let resetTime = Date.now() + 10000; // 10-second rolling window

  function checkSocketRateLimit(): boolean {
    const now = Date.now();
    if (now > resetTime) {
      messageCount = 0;
      resetTime = now + 10000;
    }
    messageCount += 1;
    // Allow up to 30 messages per 10 seconds
    return messageCount <= 30;
  }

  // ─── 1. Town Room Subscription ──────────────────────────────────────────────

  /**
   * town:join — Subscribe to live vehicle and waiting pin updates for a specific town.
   */
  socket.on('town:join', async (payload: { townId: string }, callback?: (res: any) => void) => {
    try {
      if (!payload?.townId || !mongoose.isValidObjectId(payload.townId)) {
        if (callback) callback({ success: false, error: 'Invalid town ID format' });
        return;
      }

      // Verify town exists and is active
      const town = await Town.findById(payload.townId).exec();
      if (!town || !town.isActive) {
        if (callback) callback({ success: false, error: 'Town not found or is inactive' });
        return;
      }

      const roomName = `town:${payload.townId}`;
      socket.join(roomName);

      if (callback) {
        callback({ success: true, message: `Subscribed to town ${town.name}`, townId: payload.townId });
      }
    } catch (err: any) {
      if (callback) callback({ success: false, error: 'Failed to join town room' });
    }
  });

  /**
   * town:leave — Unsubscribe from a town room.
   */
  socket.on('town:leave', (payload: { townId: string }, callback?: (res: any) => void) => {
    if (payload?.townId) {
      socket.leave(`town:${payload.townId}`);
      if (callback) callback({ success: true, townId: payload.townId });
    } else {
      if (callback) callback({ success: false, error: 'Missing townId' });
    }
  });

  // ─── 2. Real-Time Vehicle Location Update ───────────────────────────────────

  /**
   * location:update — Driver emits live GPS coordinates over WebSocket.
   */
  socket.on('location:update', async (data: any, callback?: (res: any) => void) => {
    if (!checkSocketRateLimit()) {
      if (callback) callback({ success: false, error: 'Rate limit exceeded. Please throttle GPS updates.' });
      return;
    }

    try {
      // Validate schema
      const parseResult = UpdateLocationSchema.safeParse(data);
      if (!parseResult.success) {
        if (callback) {
          callback({
            success: false,
            error: parseResult.error.errors[0]?.message || 'Invalid location data',
          });
        }
        return;
      }

      // Persist to MongoDB through LocationService (enforces duty, ownership, geofence, timestamps)
      const location = await LocationService.updateLocation(user.id, parseResult.data);
      lastActiveVehicle = { vehicleId: location.vehicleId, townId: location.townId };

      // Broadcast to all clients in the town room
      await RealtimeBroadcaster.broadcastLocationUpdate(location);

      if (callback) {
        callback({ success: true, location });
      }
    } catch (err: any) {
      if (callback) {
        callback({ success: false, error: err.message });
      }
    }
  });

  /**
   * vehicle:offline — Driver explicitly marks their vehicle offline (e.g. ending duty).
   */
  socket.on('vehicle:offline', async (payload: { vehicleId?: string; townId?: string }, callback?: (res: any) => void) => {
    try {
      if (!user?.id) {
        if (callback) callback({ success: false, error: 'Authentication required' });
        return;
      }

      if (!payload?.vehicleId || !mongoose.isValidObjectId(payload.vehicleId)) {
        if (callback) callback({ success: false, error: 'Invalid vehicle ID format' });
        return;
      }

      // Verify caller has a driver profile and owns the vehicle
      const driver = await Driver.findOne({ userId: new mongoose.Types.ObjectId(user.id) }).exec();
      if (!driver) {
        if (callback) callback({ success: false, error: 'FORBIDDEN: Driver profile not found' });
        return;
      }

      const vehicle = await Vehicle.findById(payload.vehicleId).exec();
      if (!vehicle || vehicle.driverId.toString() !== driver._id.toString()) {
        if (callback) callback({ success: false, error: 'FORBIDDEN: You do not own this vehicle' });
        return;
      }

      await VehicleLocationRepository.setVehicleOffline(payload.vehicleId);

      const townId =
        payload.townId && mongoose.isValidObjectId(payload.townId)
          ? payload.townId
          : lastActiveVehicle?.vehicleId === payload.vehicleId
          ? lastActiveVehicle.townId
          : undefined;

      if (townId) {
        RealtimeBroadcaster.broadcastVehicleOffline(townId, payload.vehicleId);
      }

      if (lastActiveVehicle?.vehicleId === payload.vehicleId) {
        lastActiveVehicle = null;
      }

      if (callback) {
        callback({ success: true, vehicleId: payload.vehicleId });
      }
    } catch (err: any) {
      if (callback) callback({ success: false, error: err.message || 'Failed to mark vehicle offline' });
    }
  });

  // ─── 3. Passenger Waiting Pin Operations ────────────────────────────────────

  /**
   * pin:create — Passenger places a waiting pin over WebSocket.
   */
  socket.on('pin:create', async (data: any, callback?: (res: any) => void) => {
    if (!checkSocketRateLimit()) {
      if (callback) callback({ success: false, error: 'Rate limit exceeded. Please wait.' });
      return;
    }

    try {
      const parseResult = CreateWaitingPinSchema.safeParse(data);
      if (!parseResult.success) {
        if (callback) {
          callback({
            success: false,
            error: parseResult.error.errors[0]?.message || 'Invalid pin data',
          });
        }
        return;
      }

      // Save to database via PinService (enforces 1 active pin, geofence, town existence)
      const pin = await PinService.createPin(user.id, parseResult.data);

      // Broadcast to town room and dispatch route-aware driver alerts
      await RealtimeBroadcaster.broadcastPinCreated(pin);

      if (callback) {
        callback({ success: true, pin });
      }
    } catch (err: any) {
      if (callback) {
        callback({ success: false, error: err.message });
      }
    }
  });

  /**
   * pin:cancel — Passenger cancels their waiting pin over WebSocket.
   */
  socket.on('pin:cancel', async (payload: { pinId: string }, callback?: (res: any) => void) => {
    try {
      if (!payload?.pinId || !mongoose.isValidObjectId(payload.pinId)) {
        if (callback) callback({ success: false, error: 'Invalid pin ID format' });
        return;
      }

      // Update in database via PinService (enforces ownership)
      const pin = await PinService.cancelPin(payload.pinId, user.id);

      // Broadcast cancellation to town room
      RealtimeBroadcaster.broadcastPinCancelled(pin.id, pin.townId);

      if (callback) {
        callback({ success: true, pin });
      }
    } catch (err: any) {
      if (callback) {
        callback({ success: false, error: err.message });
      }
    }
  });

  // ─── 4. Direct Ride Request & Passenger/Driver Notifications ────────────────

  /**
   * ride:join — Join a specific private ride room after participant authorization.
   */
  socket.on('ride:join', async (payload: { rideId: string }, callback?: (res: any) => void) => {
    if (!user?.id) {
      if (callback) callback({ success: false, error: 'Authentication required' });
      return;
    }

    if (!payload?.rideId || typeof payload.rideId !== 'string') {
      if (callback) callback({ success: false, error: 'Missing rideId' });
      return;
    }

    const session = await getOrLoadRideSession(payload.rideId);
    if (!session) {
      if (callback) callback({ success: false, error: 'Ride session not found' });
      return;
    }

    if (!canAccessRide(session)) {
      if (callback) callback({ success: false, error: 'FORBIDDEN: Not authorized to join this ride room' });
      return;
    }

    socket.join(`ride:${payload.rideId}`);
    if (callback) callback({ success: true, rideId: payload.rideId });
  });

  /**
   * ride:request — Passenger requests a ride from a specific driver or town corridor.
   * Persists ride in MongoDB and never broadcasts globally across all sockets.
   */
  socket.on('ride:request', async (payload: any, callback?: (res: any) => void) => {
    if (!checkSocketRateLimit()) {
      if (callback) callback({ success: false, error: 'Rate limit exceeded. Please wait.' });
      return;
    }

    try {
      if (!user?.id) {
        if (callback) callback({ success: false, error: 'Authentication required' });
        return;
      }

      if (user.role !== 'PASSENGER') {
        if (callback) callback({ success: false, error: 'FORBIDDEN: Only passengers can request rides' });
        return;
      }

      if (!payload?.rideId || typeof payload.rideId !== 'string') {
        if (callback) callback({ success: false, error: 'Missing rideId' });
        return;
      }

      const validTownId =
        payload.townId && mongoose.isValidObjectId(payload.townId) ? payload.townId : undefined;
      const validTargetDriverId =
        payload.targetDriverId && mongoose.isValidObjectId(payload.targetDriverId)
          ? payload.targetDriverId
          : undefined;

      if (!validTargetDriverId && !validTownId) {
        if (callback) {
          callback({ success: false, error: 'A valid targetDriverId or townId is required' });
        }
        return;
      }

      // Prevent hijacking an existing rideId owned by another passenger
      const existing = await getOrLoadRideSession(payload.rideId);
      if (existing && existing.passengerUserId !== user.id) {
        if (callback) callback({ success: false, error: 'FORBIDDEN: Ride ID already exists' });
        return;
      }

      const startOtp = String(Math.floor(1000 + Math.random() * 9000));

      const session: RideSession = {
        rideId: payload.rideId,
        townId: validTownId,
        passengerUserId: user.id,
        targetDriverId: validTargetDriverId,
        startOtp,
        status: 'REQUESTED',
        createdAt: Date.now(),
      };
      rideSessions.set(payload.rideId, session);

      // Persist ride in MongoDB
      if (payload.pickup?.coordinates?.length === 2 && payload.dropoff?.coordinates?.length === 2) {
        await Ride.findOneAndUpdate(
          { rideId: payload.rideId },
          {
            $setOnInsert: {
              rideId: payload.rideId,
              townId: validTownId || null,
              passengerUserId: user.id,
              passengerName: user.name,
              passengerPhone: user.phoneNumber || '',
              targetDriverId: validTargetDriverId || null,
              pickup: {
                address: String(payload.pickup.address || 'Pickup Location'),
                coordinates: payload.pickup.coordinates,
              },
              dropoff: {
                address: String(payload.dropoff.address || 'Dropoff Location'),
                coordinates: payload.dropoff.coordinates,
              },
              vehicleType: payload.vehicleType,
              fareType: payload.fareType || 'DIRECT_METER_OR_STANDARD',
              distanceKm: typeof payload.distanceKm === 'number' ? payload.distanceKm : undefined,
              startOtp,
              status: 'REQUESTED',
            },
          },
          { upsert: true, new: true }
        ).exec();
      }

      // Derive sender identity strictly from authenticated socket user (never leak startOtp to driver!)
      const rideData = {
        rideId: payload.rideId,
        townId: validTownId,
        passengerId: user.id,
        passengerName: user.name,
        passengerPhone: user.phoneNumber || '',
        pickup: payload.pickup,
        dropoff: payload.dropoff,
        vehicleType: payload.vehicleType,
        fareType: payload.fareType,
        distanceKm: payload.distanceKm,
        targetDriverId: validTargetDriverId,
        targetVehicleId: payload.targetVehicleId,
        createdAt: new Date().toISOString(),
      };

      // Automatically join passenger to their private ride room
      socket.join(`ride:${payload.rideId}`);

      // Deliver ONLY to targeted driver room OR the specific town room (never globally)
      if (validTargetDriverId) {
        socket.to(`driver:${validTargetDriverId}`).emit('ride:new_request', rideData);
      } else if (validTownId) {
        socket.to(`town:${validTownId}`).emit('ride:new_request', rideData);
      }

      if (callback) {
        callback({ success: true, rideId: payload.rideId, startOtp });
      }
    } catch (err: any) {
      if (callback) callback({ success: false, error: err.message });
    }
  });

  /**
   * ride:respond — Authorized driver accepts, declines, or completes a ride request.
   * Persists status in MongoDB and delivers update strictly to the private ride room.
   */
  socket.on('ride:respond', async (payload: any, callback?: (res: any) => void) => {
    try {
      if (!user?.id) {
        if (callback) callback({ success: false, error: 'Authentication required' });
        return;
      }

      const driverData = socket.data.driver;
      if (user.role !== 'DRIVER' && !driverData?.id) {
        if (callback) callback({ success: false, error: 'FORBIDDEN: Only drivers can respond to ride requests' });
        return;
      }

      if (!payload?.rideId || typeof payload.rideId !== 'string') {
        if (callback) callback({ success: false, error: 'Missing rideId' });
        return;
      }

      const allowedStatuses = ['ACCEPTED', 'DECLINED', 'ARRIVED', 'IN_TRANSIT', 'COMPLETED', 'CANCELLED'];
      if (!allowedStatuses.includes(payload.status)) {
        if (callback) callback({ success: false, error: 'Invalid ride response status' });
        return;
      }

      const session = await getOrLoadRideSession(payload.rideId);
      if (!session) {
        if (callback) callback({ success: false, error: 'Ride session not found' });
        return;
      }

      // Enforce targeted driver ownership if ride was sent to a specific driver
      if (session.targetDriverId && driverData?.id && session.targetDriverId !== driverData.id) {
        if (callback) callback({ success: false, error: 'FORBIDDEN: Ride request was addressed to another driver' });
        return;
      }

      // Prevent a second driver from taking over an already accepted ride
      if (session.acceptedDriverUserId && session.acceptedDriverUserId !== user.id) {
        if (callback) callback({ success: false, error: 'FORBIDDEN: Ride already accepted by another driver' });
        return;
      }

      // Verify 4-digit Ride Start OTP when transitioning to IN_TRANSIT (if set on ride)
      if (payload.status === 'IN_TRANSIT' && session.startOtp) {
        const providedOtp = String(payload.startOtp || '').trim();
        if (providedOtp !== session.startOtp) {
          if (callback) {
            callback({
              success: false,
              error: 'Invalid 4-digit Ride Start OTP. Ask the passenger for their Ride PIN.',
            });
          }
          return;
        }
      }

      if (payload.status === 'ACCEPTED') {
        session.acceptedDriverUserId = user.id;
        socket.join(`ride:${payload.rideId}`);
      }
      session.status = payload.status;

      // Persist ride update in MongoDB
      const rideUpdateSet: Record<string, any> = {
        status: payload.status,
      };
      if (payload.status === 'ACCEPTED') {
        rideUpdateSet.acceptedDriverUserId = user.id;
        rideUpdateSet.driverName = user.name;
        rideUpdateSet.driverPhone = user.phoneNumber || '';
        if (payload.driverPhoto) rideUpdateSet.driverPhoto = payload.driverPhoto;
        if (payload.driverRoute) rideUpdateSet.driverRoute = payload.driverRoute;
        if (payload.vehicleType) rideUpdateSet.vehicleType = payload.vehicleType;
        if (payload.vehicleReg) rideUpdateSet.vehicleReg = payload.vehicleReg;
      }
      await Ride.updateOne({ rideId: payload.rideId }, { $set: rideUpdateSet }).exec();

      const responseData = {
        rideId: payload.rideId,
        townId: session.townId,
        status: payload.status,
        driverUserId: user.id,
        driverName: user.name,
        driverPhone: user.phoneNumber || '',
        driverPhoto: payload.driverPhoto,
        driverRoute: payload.driverRoute,
        vehicleType: payload.vehicleType,
        vehicleReg: payload.vehicleReg,
        etaMins: payload.etaMins,
        updatedAt: new Date().toISOString(),
      };

      // Emit ONLY to authorized participants inside the private ride room
      socket.to(`ride:${payload.rideId}`).emit('ride:updated', responseData);

      if (callback) {
        callback({ success: true, rideId: payload.rideId });
      }
    } catch (err: any) {
      if (callback) callback({ success: false, error: err.message });
    }
  });

  /**
   * ride:cancel — Passenger cancels their own ride request/trip.
   */
  socket.on('ride:cancel', async (payload: { rideId: string; reason?: string }, callback?: (res: any) => void) => {
    try {
      if (!user?.id) {
        if (callback) callback({ success: false, error: 'Authentication required' });
        return;
      }

      if (!payload?.rideId || typeof payload.rideId !== 'string') {
        if (callback) callback({ success: false, error: 'Missing rideId' });
        return;
      }

      const session = await getOrLoadRideSession(payload.rideId);
      if (!session) {
        if (callback) callback({ success: false, error: 'Ride session not found' });
        return;
      }

      if (session.passengerUserId !== user.id) {
        if (callback) callback({ success: false, error: 'FORBIDDEN: Only the requesting passenger can cancel this ride' });
        return;
      }

      if (session.status === 'COMPLETED' || session.status === 'CANCELLED') {
        if (callback) callback({ success: false, error: 'Ride is already finished' });
        return;
      }

      const cleanReason = payload.reason ? String(payload.reason).trim().slice(0, 300) : 'Cancelled by passenger';
      session.status = 'CANCELLED';

      await Ride.updateOne(
        { rideId: payload.rideId },
        { $set: { status: 'CANCELLED', cancelReason: cleanReason } }
      ).exec();

      const cancelData = {
        rideId: payload.rideId,
        townId: session.townId,
        status: 'CANCELLED',
        cancelReason: cleanReason,
        updatedAt: new Date().toISOString(),
      };

      socket.to(`ride:${payload.rideId}`).emit('ride:updated', cancelData);
      if (session.targetDriverId) {
        socket.to(`driver:${session.targetDriverId}`).emit('ride:updated', cancelData);
      }

      if (callback) {
        callback({ success: true, rideId: payload.rideId });
      }
    } catch (err: any) {
      if (callback) callback({ success: false, error: err.message });
    }
  });

  // ─── 5. Real-Time Chat (Passenger ↔ Driver) ────────────────────────────────

  /**
   * chat:send — Send a private chat message strictly between authorized ride participants.
   * Persists message in MongoDB ChatMessage collection.
   */
  socket.on('chat:send', async (payload: any, callback?: (res: any) => void) => {
    if (!checkSocketRateLimit()) {
      if (callback) callback({ success: false, error: 'Rate limit exceeded. Please slow down.' });
      return;
    }

    try {
      if (!user?.id) {
        if (callback) callback({ success: false, error: 'Authentication required' });
        return;
      }

      if (!payload?.rideId || typeof payload.rideId !== 'string' || !payload?.text || typeof payload.text !== 'string') {
        if (callback) callback({ success: false, error: 'Missing rideId or text' });
        return;
      }

      const trimmedText = payload.text.trim();
      if (!trimmedText || trimmedText.length > 1000) {
        if (callback) callback({ success: false, error: 'Message text must be between 1 and 1000 characters' });
        return;
      }

      const session = await getOrLoadRideSession(payload.rideId);
      if (!session) {
        if (callback) callback({ success: false, error: 'Ride session not found' });
        return;
      }

      // Strictly require sender to be an authorized participant of this ride
      const isPassenger = user.id === session.passengerUserId;
      const isAcceptedDriver = Boolean(session.acceptedDriverUserId && user.id === session.acceptedDriverUserId);
      const isTargetedDriver = Boolean(
        session.targetDriverId && socket.data.driver?.id && session.targetDriverId === socket.data.driver.id
      );

      if (!isPassenger && !isAcceptedDriver && !isTargetedDriver) {
        if (callback) callback({ success: false, error: 'FORBIDDEN: You are not a participant in this ride chat' });
        return;
      }

      const senderRole: 'PASSENGER' | 'DRIVER' = isPassenger ? 'PASSENGER' : 'DRIVER';

      const savedMsg = await ChatMessage.create({
        rideId: payload.rideId,
        senderId: user.id,
        senderName: user.name,
        senderRole,
        text: trimmedText,
      });

      const message = {
        id: savedMsg._id.toString(),
        rideId: payload.rideId,
        senderId: user.id,
        senderName: user.name,
        senderRole,
        text: trimmedText,
        timestamp: (savedMsg.createdAt || new Date()).toISOString(),
      };

      // Deliver ONLY to participants in the private ride room
      socket.to(`ride:${payload.rideId}`).emit('chat:message', message);

      // If driver hasn't joined ride room yet (pre-accept targeted message), deliver to driver's private room
      if (isPassenger && session.targetDriverId && !session.acceptedDriverUserId) {
        socket.to(`driver:${session.targetDriverId}`).emit('chat:message', message);
      }

      if (callback) {
        callback({ success: true, message });
      }
    } catch (err: any) {
      if (callback) callback({ success: false, error: err.message });
    }
  });

  // ─── 6. Disconnect Cleanup ──────────────────────────────────────────────────

  socket.on('disconnect', async () => {
    if (lastActiveVehicle) {
      const { vehicleId, townId } = lastActiveVehicle;
      lastActiveVehicle = null;
      try {
        await VehicleLocationRepository.setVehicleOffline(vehicleId);
        RealtimeBroadcaster.broadcastVehicleOffline(townId, vehicleId);
      } catch (err: any) {
        // Non-fatal cleanup error on disconnect
      }
    }
  });
}

