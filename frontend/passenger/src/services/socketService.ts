import { io, Socket } from 'socket.io-client';
import { PublicVehicle } from './locationService';
import { PublicWaitingPin } from './pinService';

export type SocketConnectionState = 'CONNECTING' | 'CONNECTED' | 'DISCONNECTED' | 'ERROR';

export type LocationUpdateHandler = (vehicle: PublicVehicle) => void;
export type VehicleOfflineHandler = (data: { townId: string; vehicleId: string }) => void;
export type ConnectionStateChangeHandler = (state: SocketConnectionState) => void;

export type PinCreatedHandler = (pin: PublicWaitingPin) => void;
export type PinCancelledHandler = (data: { pinId: string; townId: string }) => void;
export type PinExpiredHandler = (data: { pinId: string; townId: string }) => void;

export interface RideRequestPayload {
  rideId: string;
  townId: string;
  passengerId: string;
  passengerName: string;
  passengerPhone: string;
  pickup: { address: string; coordinates: [number, number] };
  dropoff: { address: string; coordinates: [number, number] };
  vehicleType: string;
  estimatedFare?: number;
  fareType?: string;
  distanceKm?: number;
  targetDriverId?: string;
  targetVehicleId?: string;
  createdAt?: string;
}

export interface RideResponsePayload {
  rideId: string;
  townId?: string;
  status: 'ACCEPTED' | 'DECLINED' | 'ARRIVED' | 'IN_TRANSIT' | 'COMPLETED' | 'CANCELLED';
  driverUserId?: string;
  driverName?: string;
  driverPhone?: string;
  driverPhoto?: string;
  driverRoute?: string;
  vehicleType?: string;
  vehicleReg?: string;
  startOtp?: string;
  cancelReason?: string;
  etaMins?: number;
  updatedAt?: string;
}

export interface ChatMessagePayload {
  id: string;
  rideId: string;
  senderId: string;
  senderName: string;
  senderRole: 'PASSENGER' | 'DRIVER';
  text: string;
  timestamp: string;
}

export type RideRequestHandler = (ride: RideRequestPayload) => void;
export type RideUpdatedHandler = (data: RideResponsePayload) => void;
export type ChatMessageHandler = (message: ChatMessagePayload) => void;

class SocketService {
  private socket: Socket | null = null;
  private currentTownId: string | null = null;
  private connectionState: SocketConnectionState = 'DISCONNECTED';
  private locationListeners = new Set<LocationUpdateHandler>();
  private offlineListeners = new Set<VehicleOfflineHandler>();
  private stateListeners = new Set<ConnectionStateChangeHandler>();
  private pinCreatedListeners = new Set<PinCreatedHandler>();
  private pinCancelledListeners = new Set<PinCancelledHandler>();
  private pinExpiredListeners = new Set<PinExpiredHandler>();
  private rideRequestListeners = new Set<RideRequestHandler>();
  private rideUpdatedListeners = new Set<RideUpdatedHandler>();
  private chatMessageListeners = new Set<ChatMessageHandler>();

  /**
   * Initializes or reuses the Socket.IO client instance.
   */
  connect(): Socket {
    if (this.socket && this.socket.connected) {
      return this.socket;
    }

    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    const socketUrl = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3000';
    const token = localStorage.getItem('rn_access_token');

    this.setConnectionState('CONNECTING');

    this.socket = io(socketUrl, {
      auth: {
        token: token || '',
      },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });

    this.socket.on('connect', () => {
      this.setConnectionState('CONNECTED');
      // If a town was previously joined, re-join on reconnect
      if (this.currentTownId) {
        this.joinTown(this.currentTownId);
      }
    });

    this.socket.on('disconnect', (reason) => {
      this.setConnectionState('DISCONNECTED');
      if (reason === 'io server disconnect') {
        // the disconnection was initiated by the server, reconnect manually
        this.socket?.connect();
      }
    });

    this.socket.on('connect_error', (_err) => {
      this.setConnectionState('ERROR');
    });

    // Listen for live vehicle telemetry updates
    this.socket.on('location:updated', (payload: PublicVehicle) => {
      if (payload && payload.vehicleId) {
        this.locationListeners.forEach((listener) => {
          try {
            listener(payload);
          } catch (e) {
            console.error('Error handling location:updated event:', e);
          }
        });
      }
    });

    // Listen for vehicles going offline
    this.socket.on('vehicle:offline', (data: { townId: string; vehicleId: string }) => {
      if (data && data.vehicleId) {
        this.offlineListeners.forEach((listener) => {
          try {
            listener(data);
          } catch (e) {
            console.error('Error handling vehicle:offline event:', e);
          }
        });
      }
    });

    // Listen for new waiting pins placed in the town
    this.socket.on('pin:created', (payload: PublicWaitingPin) => {
      if (payload && payload.id) {
        this.pinCreatedListeners.forEach((listener) => {
          try {
            listener(payload);
          } catch (e) {
            console.error('Error handling pin:created event:', e);
          }
        });
      }
    });

    // Listen for cancelled waiting pins
    this.socket.on('pin:cancelled', (data: { pinId: string; townId: string }) => {
      if (data && data.pinId) {
        this.pinCancelledListeners.forEach((listener) => {
          try {
            listener(data);
          } catch (e) {
            console.error('Error handling pin:cancelled event:', e);
          }
        });
      }
    });

    // Listen for expired waiting pins
    this.socket.on('pin:expired', (data: { pinId: string; townId: string }) => {
      if (data && data.pinId) {
        this.pinExpiredListeners.forEach((listener) => {
          try {
            listener(data);
          } catch (e) {
            console.error('Error handling pin:expired event:', e);
          }
        });
      }
    });

    // Listen for incoming ride requests (for drivers or notifications)
    this.socket.on('ride:new_request', (ride: RideRequestPayload) => {
      if (ride && ride.rideId) {
        this.rideRequestListeners.forEach((listener) => {
          try {
            listener(ride);
          } catch (e) {
            console.error('Error handling ride:new_request event:', e);
          }
        });
      }
    });

    // Listen for ride status updates (accept, decline, complete)
    this.socket.on('ride:updated', (data: RideResponsePayload) => {
      if (data && data.rideId) {
        this.rideUpdatedListeners.forEach((listener) => {
          try {
            listener(data);
          } catch (e) {
            console.error('Error handling ride:updated event:', e);
          }
        });
      }
    });

    // Listen for real-time chat messages
    this.socket.on('chat:message', (msg: ChatMessagePayload) => {
      if (msg && msg.rideId) {
        this.chatMessageListeners.forEach((listener) => {
          try {
            listener(msg);
          } catch (e) {
            console.error('Error handling chat:message event:', e);
          }
        });
      }
    });

    return this.socket;
  }

  /**
   * Subscribes to the isolated town room for live vehicle telemetry.
   */
  joinTown(townId: string, onJoined?: (success: boolean) => void): void {
    if (!townId) return;

    if (!this.socket || !this.socket.connected) {
      this.currentTownId = townId;
      this.connect();
      return;
    }

    // Leave previous town room if different
    if (this.currentTownId && this.currentTownId !== townId) {
      this.leaveTown(this.currentTownId);
    }

    this.currentTownId = townId;
    this.socket.emit('town:join', { townId }, (res: any) => {
      if (onJoined) {
        onJoined(res?.success ?? false);
      }
    });
  }

  /**
   * Unsubscribes from the town room.
   */
  leaveTown(townId: string): void {
    if (this.socket && this.socket.connected && townId) {
      this.socket.emit('town:leave', { townId });
      if (this.currentTownId === townId) {
        this.currentTownId = null;
      }
    }
  }

  /**
   * Register a listener for location:updated events.
   */
  onLocationUpdate(listener: LocationUpdateHandler): () => void {
    this.locationListeners.add(listener);
    return () => {
      this.locationListeners.delete(listener);
    };
  }

  /**
   * Register a listener for vehicle:offline events.
   */
  onVehicleOffline(listener: VehicleOfflineHandler): () => void {
    this.offlineListeners.add(listener);
    return () => {
      this.offlineListeners.delete(listener);
    };
  }

  /**
   * Register a listener for connection state changes.
   */
  onConnectionStateChange(listener: ConnectionStateChangeHandler): () => void {
    this.stateListeners.add(listener);
    listener(this.connectionState);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  /**
   * Register a listener for pin:created events.
   */
  onPinCreated(listener: PinCreatedHandler): () => void {
    this.pinCreatedListeners.add(listener);
    return () => {
      this.pinCreatedListeners.delete(listener);
    };
  }

  /**
   * Register a listener for pin:cancelled events.
   */
  onPinCancelled(listener: PinCancelledHandler): () => void {
    this.pinCancelledListeners.add(listener);
    return () => {
      this.pinCancelledListeners.delete(listener);
    };
  }

  /**
   * Register a listener for pin:expired events.
   */
  onPinExpired(listener: PinExpiredHandler): () => void {
    this.pinExpiredListeners.add(listener);
    return () => {
      this.pinExpiredListeners.delete(listener);
    };
  }

  /**
   * Register a listener for incoming ride requests (driver alert).
   */
  onRideNewRequest(listener: RideRequestHandler): () => void {
    this.rideRequestListeners.add(listener);
    return () => {
      this.rideRequestListeners.delete(listener);
    };
  }

  /**
   * Register a listener for ride status updates.
   */
  onRideUpdated(listener: RideUpdatedHandler): () => void {
    this.rideUpdatedListeners.add(listener);
    return () => {
      this.rideUpdatedListeners.delete(listener);
    };
  }

  /**
   * Register a listener for chat messages.
   */
  onChatMessage(listener: ChatMessageHandler): () => void {
    this.chatMessageListeners.add(listener);
    return () => {
      this.chatMessageListeners.delete(listener);
    };
  }

  /**
   * Join a private ride room for live tracking and chat.
   */
  joinRide(rideId: string, callback?: (res: any) => void): void {
    if (!this.socket) this.connect();
    this.socket?.emit('ride:join', { rideId }, callback);
  }

  /**
   * Request a ride from driver or broadcast to nearby drivers.
   */
  requestRide(payload: RideRequestPayload, callback?: (res: any) => void): void {
    if (!this.socket) this.connect();
    this.socket?.emit('ride:request', payload, callback);
  }

  /**
   * Driver responds to a ride request (accept / decline / arrived / in_transit / complete).
   */
  respondRide(payload: RideResponsePayload, callback?: (res: any) => void): void {
    if (!this.socket) this.connect();
    this.socket?.emit('ride:respond', payload, callback);
  }

  /**
   * Passenger cancels a ride request or active ride.
   */
  cancelRide(payload: { rideId: string; reason?: string }, callback?: (res: any) => void): void {
    if (!this.socket) this.connect();
    this.socket?.emit('ride:cancel', payload, callback);
  }

  /**
   * Send a chat message.
   */
  sendChatMessage(
    payload: {
      rideId: string;
      townId?: string;
      text: string;
      senderId?: string;
      senderName?: string;
      senderRole?: 'PASSENGER' | 'DRIVER';
    },
    callback?: (res: any) => void
  ): void {
    if (!this.socket) this.connect();
    this.socket?.emit('chat:send', payload, callback);
  }

  /**
   * Driver emits location update
   */
  emitLocationUpdate(payload: any, callback?: (res: any) => void): void {
    if (!this.socket) this.connect();
    this.socket?.emit('location:update', payload, callback);
  }

  /**
   * Driver emits vehicle offline event
   */
  emitVehicleOffline(payload: { townId: string; vehicleId: string }, callback?: (res: any) => void): void {
    if (!this.socket) this.connect();
    this.socket?.emit('vehicle:offline', payload, callback);
  }

  getConnectionState(): SocketConnectionState {
    return this.connectionState;
  }

  private setConnectionState(state: SocketConnectionState) {
    this.connectionState = state;
    this.stateListeners.forEach((l) => l(state));
  }

  /**
   * Disconnect socket and clean up listeners.
   */
  disconnect(): void {
    if (this.currentTownId) {
      this.leaveTown(this.currentTownId);
    }
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.setConnectionState('DISCONNECTED');
  }
}

export const socketService = new SocketService();
