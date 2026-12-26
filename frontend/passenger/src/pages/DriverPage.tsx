import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import L from 'leaflet';
import {
  Car,
  Radio,
  Power,
  MessageSquare,
  Bell,
  Route as RouteIcon,
  Locate,
  MapPin,
  Search,
  Loader2,
  X,
  Navigation,
  History,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { townService } from '../services/townService';
import { socketService, RideRequestPayload } from '../services/socketService';
import { mapService, GeocodedPlace } from '../services/mapService';
import { usePassengerLocation } from '../hooks/usePassengerLocation';
import { useWakeLock } from '../hooks/useWakeLock';
import { playRideAlertChime } from '../utils/soundAlert';
import { MapController } from '../components/map/MapController';
import { createPassengerIcon } from '../components/map/icons';
import { Route } from '../types';
import { RideChatModal } from '../components/chat/RideChatModal';
import DriverKycPanel, { DriverKycProfile, DriverVehicleRecord } from '../components/driver/DriverKycPanel';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';

const TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL ||
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  import.meta.env.VITE_MAP_TILE_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const fromPinIcon = L.divIcon({
  className: 'driver-from-pin',
  html: `<div style="background:#059669;width:16px;height:16px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

const toPinIcon = L.divIcon({
  className: 'driver-to-pin',
  html: `<div style="background:#dc2626;width:16px;height:16px;border-radius:4px;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

export const DriverPage: React.FC = () => {
  const { user } = useAuth();

  // Driver on-duty state & registered backend vehicle ObjectId
  const [isOnDuty, setIsOnDuty] = useState(false);
  const [activeVehicleId, setActiveVehicleId] = useState<string>('');
  const [gpsError, setGpsError] = useState<string>('');
  const [vehicleType, setVehicleType] = useState<'AUTO_RICKSHAW' | 'TAXI' | 'CAB' | 'BIKE'>('AUTO_RICKSHAW');
  const [regNumber, setRegNumber] = useState('');
  const [capacity, setCapacity] = useState(3);
  const [driverPhotoUrl, setDriverPhotoUrl] = useState(user?.avatarUrl || '');

  // Driver From / To Route Inputs (Mapbox Autocomplete)
  const [fromText, setFromText] = useState('');
  const [fromCoords, setFromCoords] = useState<[number, number] | null>(null);
  const [fromResults, setFromResults] = useState<GeocodedPlace[]>([]);
  const [fromOpen, setFromOpen] = useState(false);
  const [isSearchingFrom, setIsSearchingFrom] = useState(false);

  const [toText, setToText] = useState('');
  const [toCoords, setToCoords] = useState<[number, number] | null>(null);
  const [toResults, setToResults] = useState<GeocodedPlace[]>([]);
  const [toOpen, setToOpen] = useState(false);
  const [isSearchingTo, setIsSearchingTo] = useState(false);

  const [routePolyline, setRoutePolyline] = useState<[number, number][]>([]);
  const [routeDistanceKm, setRouteDistanceKm] = useState(0);
  const fromRef = useRef<HTMLDivElement>(null);
  const toRef = useRef<HTMLDivElement>(null);

  // Driver GPS & Map
  const { location: driverLocation, requestLocation, status: geoStatus } = usePassengerLocation();
  const [mapCenter, setMapCenter] = useState<[number, number]>([20.5937, 78.9629]); // Neutral India center until GPS arrives
  const [mapZoom, setMapZoom] = useState(5);
  const [mapFlyTrigger, setMapFlyTrigger] = useState(0);
  const driverMarkerIcon = useMemo(() => createPassengerIcon(), []);

  // Unread passenger chat messages
  const [unreadMessages, setUnreadMessages] = useState(0);

  // Route & Direction
  const [selectedTown, setSelectedTown] = useState<any>(null);
  const [selectedRoute, setSelectedRoute] = useState<Route | null>(null);
  const [direction, setDirection] = useState<'OUTBOUND' | 'INBOUND'>('OUTBOUND');

  // GPS Simulation / Live Broadcaster
  const [currentSpeed, setCurrentSpeed] = useState(0);

  // Incoming Ride Requests (with 30s countdown), Active Ride Start OTP & Ride History
  const [incomingRequests, setIncomingRequests] = useState<Array<RideRequestPayload & { receivedAtMs: number }>>([]);
  const [nowMs, setNowMs] = useState(Date.now());
  const [activeRide, setActiveRide] = useState<RideRequestPayload | null>(null);
  const [activeRideStatus, setActiveRideStatus] = useState<'ACCEPTED' | 'ARRIVED' | 'IN_TRANSIT' | 'COMPLETED'>('ACCEPTED');
  const [startOtpInput, setStartOtpInput] = useState('');
  const [startOtpError, setStartOtpError] = useState('');
  const [rideHistory, setRideHistory] = useState<any[]>([]);

  // Keep driver screen awake while ON DUTY
  const isWakeLocked = useWakeLock(isOnDuty);

  // Chat Modal
  const [isChatOpen, setIsChatOpen] = useState(false);

  // Stats & KYC Verification Gate
  const [tripsCompleted, setTripsCompleted] = useState(0);
  const [driverProfile, setDriverProfile] = useState<DriverKycProfile | null>(null);
  const [driverVehicles, setDriverVehicles] = useState<DriverVehicleRecord[]>([]);
  const [isLoadingKyc, setIsLoadingKyc] = useState(true);

  const isDriverVerified = Boolean(
    driverProfile?.verificationStatus === 'VERIFIED' &&
      driverVehicles.some((v) => v.verificationStatus === 'VERIFIED' && v.isActive)
  );

  const loadDriverKycAndVehicles = async () => {
    setIsLoadingKyc(true);
    try {
      const [driverRes, vehiclesRes] = await Promise.allSettled([
        api.get('/drivers/me'),
        api.get('/vehicles/me'),
      ]);

      if (driverRes.status === 'fulfilled') {
        const d = driverRes.value.data?.data?.driver || null;
        setDriverProfile(d);
        if (d?.selfieUrl && !driverPhotoUrl) {
          setDriverPhotoUrl(d.selfieUrl);
        }
      } else {
        setDriverProfile(null);
      }

      if (vehiclesRes.status === 'fulfilled') {
        const list: DriverVehicleRecord[] = vehiclesRes.value.data?.data?.vehicles || [];
        setDriverVehicles(list);
        if (list.length > 0) {
          const preferred = list.find((v) => v.verificationStatus === 'VERIFIED' && v.isActive) || list[0];
          if (preferred?.id) setActiveVehicleId(preferred.id);
          if (preferred?.registrationNumber) setRegNumber(preferred.registrationNumber);
          if (preferred?.vehicleType) setVehicleType(preferred.vehicleType as any);
          if (preferred?.capacity) setCapacity(preferred.capacity);
        }
      } else {
        setDriverVehicles([]);
      }
    } finally {
      setIsLoadingKyc(false);
    }
  };

  // Fetch Towns, Routes & authenticated driver's KYC + real registered vehicle ObjectId
  useEffect(() => {
    const initData = async () => {
      try {
        const townList = await townService.getActiveTowns();
        if (townList.length > 0) {
          const t = townList[0];
          setSelectedTown(t);
          const routeList = await townService.getTownRoutes(t.id);
          if (routeList.length > 0) {
            setSelectedRoute(routeList[0]);
          }
        }
      } catch (err) {
        console.error('Failed to init driver data:', err);
      }

      await loadDriverKycAndVehicles();
    };
    initData();
  }, []);

  // Force OFF DUTY if driver or vehicle is not admin-verified
  useEffect(() => {
    if (!isLoadingKyc && !isDriverVerified && isOnDuty) {
      setIsOnDuty(false);
    }
  }, [isLoadingKyc, isDriverVerified, isOnDuty]);

  // ─── PERSIST DRIVER VEHICLE, ROUTE & DUTY STATE ACROSS LOGOUT/LOGIN ─────────
  const driverStorageKey = user?.id ? `rn_driver_state_${user.id}` : 'rn_driver_state_guest';
  const hasRestoredDriverRef = useRef(false);

  useEffect(() => {
    if (!user?.id) return;
    try {
      const raw = localStorage.getItem(driverStorageKey);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.regNumber) setRegNumber(saved.regNumber);
        if (saved.vehicleType) setVehicleType(saved.vehicleType);
        if (typeof saved.capacity === 'number') setCapacity(saved.capacity);
        if (saved.driverPhotoUrl) setDriverPhotoUrl(saved.driverPhotoUrl);
        if (saved.fromText) setFromText(saved.fromText);
        if (Array.isArray(saved.fromCoords) && saved.fromCoords.length === 2) setFromCoords(saved.fromCoords);
        if (saved.toText) setToText(saved.toText);
        if (Array.isArray(saved.toCoords) && saved.toCoords.length === 2) setToCoords(saved.toCoords);
        if (saved.direction === 'INBOUND' || saved.direction === 'OUTBOUND') setDirection(saved.direction);
        if (typeof saved.isOnDuty === 'boolean') setIsOnDuty(saved.isOnDuty);
      }
    } catch {
      // Ignore corrupt saved state
    } finally {
      hasRestoredDriverRef.current = true;
    }
  }, [driverStorageKey, user?.id]);

  useEffect(() => {
    if (!user?.id || !hasRestoredDriverRef.current) return;
    try {
      localStorage.setItem(
        driverStorageKey,
        JSON.stringify({
          regNumber,
          vehicleType,
          capacity,
          driverPhotoUrl,
          fromText,
          fromCoords,
          toText,
          toCoords,
          direction,
          isOnDuty,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    driverStorageKey,
    user?.id,
    regNumber,
    vehicleType,
    capacity,
    driverPhotoUrl,
    fromText,
    fromCoords,
    toText,
    toCoords,
    direction,
    isOnDuty,
  ]);

  // Keep driver photo synced with profile avatar
  useEffect(() => {
    if (user?.avatarUrl && !driverPhotoUrl) {
      setDriverPhotoUrl(user.avatarUrl);
    }
  }, [user?.avatarUrl, driverPhotoUrl]);

  // Request driver GPS on mount
  useEffect(() => {
    requestLocation();
  }, [requestLocation]);

  // Center map on driver GPS ONLY when accuracy is reliable (<= 2 km)
  useEffect(() => {
    if (!driverLocation) return;
    const isAccurateGps = !driverLocation.accuracy || driverLocation.accuracy <= 2000;
    if (!isAccurateGps) return;
    setMapCenter([driverLocation.lat, driverLocation.lng]);
    setMapZoom(15);
    setMapFlyTrigger((p) => p + 1);
  }, [driverLocation]);

  // Dismiss autocomplete dropdowns on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (fromRef.current && !fromRef.current.contains(target)) setFromOpen(false);
      if (toRef.current && !toRef.current.contains(target)) setToOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  // Debounced Mapbox autocomplete for Driver FROM address
  useEffect(() => {
    if (!fromText || fromText.trim().length < 2) {
      setFromResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearchingFrom(true);
      const proximity: [number, number] | undefined = driverLocation
        ? [driverLocation.lng, driverLocation.lat]
        : undefined;
      const places = await mapService.searchPlaces(fromText, proximity);
      setFromResults(places);
      setIsSearchingFrom(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [fromText, driverLocation]);

  // Debounced Mapbox autocomplete for Driver TO address
  useEffect(() => {
    if (!toText || toText.trim().length < 2) {
      setToResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearchingTo(true);
      const proximity: [number, number] | undefined = driverLocation
        ? [driverLocation.lng, driverLocation.lat]
        : undefined;
      const places = await mapService.searchPlaces(toText, proximity);
      setToResults(places);
      setIsSearchingTo(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [toText, driverLocation]);

  // Fetch driving route polyline when both From & To are selected
  useEffect(() => {
    if (!fromCoords || !toCoords) {
      setRoutePolyline([]);
      setRouteDistanceKm(0);
      return;
    }
    let active = true;
    mapService.getDrivingDirections(fromCoords, toCoords).then((dirs) => {
      if (!active || !dirs) return;
      setRoutePolyline(dirs.polylinePoints);
      setRouteDistanceKm(dirs.distanceKm);
      const midLat = (fromCoords[1] + toCoords[1]) / 2;
      const midLng = (fromCoords[0] + toCoords[0]) / 2;
      setMapCenter([midLat, midLng]);
      setMapZoom(12);
      setMapFlyTrigger((p) => p + 1);
    });
    return () => {
      active = false;
    };
  }, [fromCoords, toCoords]);

  const activeDriverRouteLabel =
    fromText && toText
      ? `${fromText} to ${toText}`
      : selectedRoute?.name || 'Custom Route';

  // Connect socket and listen for incoming passenger ride requests & chat messages
  useEffect(() => {
    socketService.connect();

    if (selectedTown) {
      socketService.joinTown(selectedTown.id);
    }

    const unsubscribeRequest = socketService.onRideNewRequest((newRide) => {
      playRideAlertChime();
      setIncomingRequests((prev) => {
        if (prev.some((r) => r.rideId === newRide.rideId)) return prev;
        return [{ ...newRide, receivedAtMs: Date.now() }, ...prev];
      });
    });

    const unsubscribeRideUpdated = socketService.onRideUpdated((res) => {
      if (res.status === 'CANCELLED') {
        setIncomingRequests((prev) => prev.filter((r) => r.rideId !== res.rideId));
        setActiveRide((curr) => (curr && curr.rideId === res.rideId ? null : curr));
      }
    });

    const unsubscribeChat = socketService.onChatMessage((msg) => {
      if (msg.senderRole === 'PASSENGER') {
        setUnreadMessages((prev) => (isChatOpen ? 0 : prev + 1));
      }
    });

    return () => {
      unsubscribeRequest();
      unsubscribeRideUpdated();
      unsubscribeChat();
    };
  }, [selectedTown, isChatOpen]);

  // 1-second tick for 30s incoming request countdown & auto-expiry
  useEffect(() => {
    if (incomingRequests.length === 0) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      setIncomingRequests((prev) => prev.filter((r) => current - r.receivedAtMs < 30000));
    }, 1000);
    return () => clearInterval(timer);
  }, [incomingRequests.length]);

  // Load persisted ride history on mount
  const fetchRideHistory = async () => {
    try {
      const { data } = await api.get('/rides/my');
      const list = data?.data?.rides || [];
      setRideHistory(list);
      const completedCount = list.filter((r: any) => r.status === 'COMPLETED').length;
      if (completedCount > 0) setTripsCompleted(completedCount);
    } catch {
      // Ignore if unauthenticated
    }
  };

  useEffect(() => {
    fetchRideHistory();
  }, []);

  // Real device GPS tracking & live telemetry broadcaster when driver is ON DUTY
  useEffect(() => {
    if (!isOnDuty) {
      setCurrentSpeed(0);
      setGpsError('');
      return;
    }

    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }

    const isValidObjectId = /^[a-f\d]{24}$/i.test(activeVehicleId);
    if (!isValidObjectId) {
      setGpsError('Register and verify your vehicle in the admin portal before streaming live GPS.');
      return;
    }

    setGpsError('');

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, speed, heading } = pos.coords;
        const currentSpeedKmh = speed !== null && speed >= 0 ? Math.round(speed * 3.6) : 0;
        setCurrentSpeed(currentSpeedKmh);

        // Emit payload matching backend UpdateLocationSchema: { vehicleId, coordinates: [lng, lat], heading, speed, recordedAt }
        socketService.emitLocationUpdate(
          {
            vehicleId: activeVehicleId,
            coordinates: [longitude, latitude],
            heading: typeof heading === 'number' && !isNaN(heading) ? Math.min(360, Math.max(0, heading)) : 0,
            speed: currentSpeedKmh,
            recordedAt: new Date().toISOString(),
          },
          (res: any) => {
            if (res && res.success === false) {
              setGpsError(res.error || 'Failed to update live GPS location.');
            } else {
              setGpsError('');
            }
          }
        );
      },
      (err) => {
        setGpsError(err.message || 'Unable to read GPS location.');
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 10000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
      // When switching off duty or leaving page, notify backend to mark vehicle offline
      socketService.emitVehicleOffline({
        townId: selectedTown?.id || '',
        vehicleId: activeVehicleId,
      });
    };
  }, [isOnDuty, activeVehicleId, selectedTown]);

  // Accept incoming ride request
  const handleAcceptRide = (ride: RideRequestPayload) => {
    socketService.respondRide({
      rideId: ride.rideId,
      townId: selectedTown?.id,
      status: 'ACCEPTED',
      driverUserId: user?.id,
      driverName: user?.name || 'Verified Driver',
      driverPhone: user?.phoneNumber || '',
      driverPhoto: driverPhotoUrl.trim() || undefined,
      driverRoute: activeDriverRouteLabel,
      vehicleType,
      vehicleReg: regNumber,
      etaMins: 3,
    });

    setActiveRide(ride);
    setActiveRideStatus('ACCEPTED');
    setStartOtpInput('');
    setStartOtpError('');
    setUnreadMessages(0);
    setIncomingRequests((prev) => prev.filter((r) => r.rideId !== ride.rideId));
  };

  // Decline incoming ride request
  const handleDeclineRide = (rideId: string) => {
    socketService.respondRide({
      rideId,
      townId: selectedTown?.id,
      status: 'DECLINED',
      driverUserId: user?.id,
      driverName: user?.name || 'Driver',
    });
    setIncomingRequests((prev) => prev.filter((r) => r.rideId !== rideId));
  };

  const handleMarkArrived = () => {
    if (!activeRide) return;
    socketService.respondRide({
      rideId: activeRide.rideId,
      townId: selectedTown?.id,
      status: 'ARRIVED',
    });
    setActiveRideStatus('ARRIVED');
  };

  const handleStartTripWithOtp = () => {
    if (!activeRide) return;
    setStartOtpError('');
    if (startOtpInput.trim().length !== 4) {
      setStartOtpError('Enter the 4-digit Ride Start PIN from the passenger.');
      return;
    }
    socketService.respondRide(
      {
        rideId: activeRide.rideId,
        townId: selectedTown?.id,
        status: 'IN_TRANSIT',
        startOtp: startOtpInput.trim(),
      },
      (res: any) => {
        if (res?.success) {
          setActiveRideStatus('IN_TRANSIT');
          setStartOtpError('');
        } else {
          setStartOtpError(res?.error || 'Invalid Ride Start PIN.');
        }
      }
    );
  };

  // Complete active ride
  const handleCompleteRide = () => {
    if (activeRide) {
      socketService.respondRide({
        rideId: activeRide.rideId,
        townId: selectedTown?.id,
        status: 'COMPLETED',
      });
      setTripsCompleted((p) => p + 1);
      setActiveRide(null);
      setTimeout(fetchRideHistory, 400);
    }
  };

  const openGoogleMapsNav = (coords?: [number, number]) => {
    if (!coords || coords.length < 2) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${coords[1]},${coords[0]}&travelmode=driving`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8F3EA] text-forest-900 pb-16">
      {/* ─── Top Header Banner ─────────────────────────────────────────────── */}
      <div className="bg-forest-900 text-cream-100 py-6 px-4 sm:px-6 lg:px-8 shadow-md">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-sage-400 uppercase tracking-widest">
                Driver Operations Portal
              </span>
              <Badge variant="olive" size="sm" dot>Live Network</Badge>
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-extrabold tracking-tight text-cream-100">
              Welcome, {user?.name || 'Verified Driver'}
            </h1>
            <p className="text-xs text-cream-200/80">
              {regNumber} · {vehicleType.replace('_', ' ')} · 100% Direct Cash/UPI Fares
              {isOnDuty && isWakeLocked && ' · Screen Wake Lock Active'}
            </p>
          </div>

          {/* On Duty / Off Duty Toggle Switch (Locked until KYC + Vehicle Verified) */}
          <div className="flex items-center gap-3 bg-forest-800 p-2 rounded-2xl border border-warmbrown-500/25">
            <button
              disabled={!isDriverVerified}
              onClick={() => isDriverVerified && setIsOnDuty(true)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                isOnDuty
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-cream-200/70 hover:text-white'
              }`}
              title={!isDriverVerified ? 'Complete KYC verification first' : 'Go On Duty'}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-white animate-pulse" />
              <span>ON DUTY</span>
            </button>
            <button
              onClick={() => setIsOnDuty(false)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                !isOnDuty
                  ? 'bg-red-700 text-white shadow-md'
                  : 'text-cream-200/70 hover:text-white'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>OFF DUTY</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6">
        {!isLoadingKyc && !isDriverVerified ? (
          <DriverKycPanel
            driverProfile={driverProfile}
            vehicles={driverVehicles}
            onSubmitted={loadDriverKycAndVehicles}
          />
        ) : (
          <>
        {gpsError && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-900 flex items-center justify-between gap-2">
            <span>{gpsError}</span>
            <button
              type="button"
              onClick={() => setGpsError('')}
              className="p-1 rounded hover:bg-amber-200/60"
              aria-label="Dismiss GPS notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {/* ─── STATS ROW ──────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-white border border-warmbrown-500/20 shadow-xs">
            <span className="text-xs text-warmbrown-500 font-semibold block">Fare Policy</span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-xl font-serif font-extrabold text-forest-900">Direct Meter</span>
              <span className="text-[10px] text-emerald-600 font-bold">100% to Driver</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-warmbrown-500/20 shadow-xs">
            <span className="text-xs text-warmbrown-500 font-semibold block">Completed Rides</span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-2xl font-serif font-extrabold text-forest-900">{tripsCompleted}</span>
              <span className="text-[10px] text-warmbrown-500 font-semibold">trips</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-warmbrown-500/20 shadow-xs">
            <span className="text-xs text-warmbrown-500 font-semibold block">GPS Telemetry</span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-2xl font-serif font-extrabold text-forest-900">{currentSpeed}</span>
              <span className="text-[10px] text-warmbrown-500 font-semibold">km/h · Active</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-warmbrown-500/20 shadow-xs">
            <span className="text-xs text-warmbrown-500 font-semibold block">Active Corridor</span>
            <div className="flex items-baseline gap-1 mt-1 truncate">
              <span className="text-sm font-serif font-bold text-forest-900 truncate">
                {selectedRoute?.name || 'Active Corridor'}
              </span>
            </div>
          </div>
        </div>

        {/* ─── ACTIVE RIDE TRIP BANNER (IF IN PROGRESS) ────────────────────────── */}
        {activeRide && (
          <div className="p-6 rounded-3xl bg-forest-900 text-cream-100 border border-forest-800 shadow-2xl space-y-4 animate-in fade-in slide-in-from-top-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-cream-100/15">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-400 animate-ping" />
                <h3 className="font-serif text-lg font-bold">
                  Active Passenger Trip · Standard Meter
                </h3>
              </div>
              <Badge variant="sage" size="md">
                Status: {activeRideStatus}
              </Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3 rounded-xl bg-forest-800/80 space-y-1">
                <span className="text-warmbrown-300 font-bold uppercase text-[10px]">Passenger</span>
                <p className="font-bold text-sm text-cream-100">{activeRide.passengerName || 'Passenger'}</p>
                <p className="text-cream-200/80">{activeRide.passengerPhone || '+919999999999'}</p>
              </div>

              <div className="p-3 rounded-xl bg-forest-800/80 space-y-1">
                <span className="text-warmbrown-300 font-bold uppercase text-[10px]">Trip Route</span>
                <p className="font-semibold text-cream-100">🟢 {activeRide.pickup?.address}</p>
                <p className="font-semibold text-cream-100">🔴 {activeRide.dropoff?.address}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    setUnreadMessages(0);
                    setIsChatOpen(true);
                  }}
                  className="relative px-4 py-2.5 rounded-xl bg-sage-500 hover:bg-sage-400 text-forest-900 text-xs font-bold flex items-center gap-2 transition-all shadow-sm"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Chat with Passenger</span>
                  {unreadMessages > 0 && (
                    <span className="ml-1 px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold">
                      {unreadMessages}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    openGoogleMapsNav(
                      activeRideStatus === 'IN_TRANSIT'
                        ? activeRide.dropoff?.coordinates
                        : activeRide.pickup?.coordinates
                    )
                  }
                  className="px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>
                    {activeRideStatus === 'IN_TRANSIT' ? 'Navigate Dropoff' : 'Navigate Pickup'}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeRideStatus === 'ACCEPTED' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-cream-100 border-cream-100/30"
                    onClick={handleMarkArrived}
                  >
                    I Have Arrived
                  </Button>
                )}
                {activeRideStatus === 'ARRIVED' && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="flex items-center bg-forest-800 border border-cream-100/25 rounded-xl px-2.5 py-1.5 gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-sage-300" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={startOtpInput}
                        onChange={(e) => setStartOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="4-digit PIN"
                        className="w-24 bg-transparent text-xs font-mono font-bold text-white placeholder-cream-200/50 focus:outline-none"
                      />
                    </div>
                    <Button variant="primary" size="sm" onClick={handleStartTripWithOtp}>
                      Verify PIN &amp; Start Trip
                    </Button>
                  </div>
                )}
                {activeRideStatus === 'IN_TRANSIT' && (
                  <Button variant="olive" size="sm" onClick={handleCompleteRide}>
                    Complete Trip (Receive Cash/UPI)
                  </Button>
                )}
              </div>
            </div>
            {startOtpError && (
              <p className="text-xs font-bold text-amber-300">{startOtpError}</p>
            )}
          </div>
        )}

        {/* ─── INCOMING RIDE REQUESTS QUEUE ───────────────────────────────────── */}
        <div className="bg-white rounded-3xl border border-warmbrown-500/20 shadow-elevated p-6 sm:p-8 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-olive-600" />
              <h2 className="font-serif text-xl font-bold text-forest-900">
                Incoming Passenger Requests ({incomingRequests.length})
              </h2>
            </div>
            <span className="text-xs text-warmbrown-500 font-semibold">
              Listening on town WebSocket
            </span>
          </div>

          {incomingRequests.length === 0 ? (
            <div className="py-8 text-center space-y-2 text-warmbrown-500 bg-cream-50 rounded-2xl border border-warmbrown-500/10">
              <Radio className="w-6 h-6 mx-auto animate-pulse text-olive-600" />
              <p className="text-xs sm:text-sm font-semibold text-forest-900">
                Waiting for nearby passenger requests...
              </p>
              <p className="text-[11px] text-warmbrown-500 max-w-sm mx-auto">
                When a passenger in your corridor clicks "Request a Ride", the request appears here instantly with an audible notification.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {incomingRequests.map((req) => {
                const remainingSec = Math.max(
                  0,
                  Math.ceil((30000 - (nowMs - req.receivedAtMs)) / 1000)
                );
                return (
                <div
                  key={req.rideId}
                  className="p-4 rounded-2xl border-2 border-olive-600/40 bg-cream-50 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-forest-900">
                        {req.passengerName || 'Passenger'}
                      </span>
                      <Badge variant="sage" size="sm">Standard Meter</Badge>
                      <Badge variant="cherry" size="sm">{remainingSec}s</Badge>
                      <span className="text-[11px] text-warmbrown-500 font-semibold">
                        ~{req.distanceKm || 4.2} km
                      </span>
                    </div>

                    <div className="text-xs space-y-0.5">
                      <p className="text-forest-900">
                        <strong>Pickup:</strong> {req.pickup?.address}
                      </p>
                      <p className="text-forest-900">
                        <strong>Dropoff:</strong> {req.dropoff?.address}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => {
                        setActiveRide(req);
                        setIsChatOpen(true);
                      }}
                      className="p-2.5 rounded-xl border border-warmbrown-500/20 bg-white hover:bg-cream-100 text-forest-900 text-xs font-bold flex items-center gap-1.5"
                      title="Chat with passenger"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>Chat</span>
                    </button>

                    <button
                      onClick={() => handleDeclineRide(req.rideId)}
                      className="px-4 py-2.5 rounded-xl bg-red-100 hover:bg-red-200 text-red-700 text-xs font-bold transition-colors"
                    >
                      Decline
                    </button>

                    <button
                      onClick={() => handleAcceptRide(req)}
                      className="px-5 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-cream-100 text-xs font-bold transition-all shadow-md active:scale-95"
                    >
                      Accept Ride (Standard Meter)
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ─── DRIVER & VEHICLE SETUP CONTROLS ─────────────────────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Vehicle Profile Setup */}
          <div className="bg-white rounded-3xl border border-warmbrown-500/20 shadow-elevated p-6 space-y-4">
            <h3 className="font-serif text-lg font-bold text-forest-900 flex items-center gap-2">
              <Car className="w-5 h-5 text-forest-900" />
              <span>Vehicle Settings</span>
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-warmbrown-500 uppercase text-[10px] block mb-1">
                  Vehicle Type
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => setVehicleType('AUTO_RICKSHAW')}
                    className={`py-2 px-3 rounded-xl border font-bold ${
                      vehicleType === 'AUTO_RICKSHAW'
                        ? 'bg-forest-900 text-cream-100 border-forest-900'
                        : 'bg-cream-100 border-warmbrown-500/20 text-forest-900'
                    }`}
                  >
                    🛺 Auto
                  </button>
                  <button
                    onClick={() => setVehicleType('TAXI')}
                    className={`py-2 px-3 rounded-xl border font-bold ${
                      vehicleType === 'TAXI' || vehicleType === 'CAB'
                        ? 'bg-forest-900 text-cream-100 border-forest-900'
                        : 'bg-cream-100 border-warmbrown-500/20 text-forest-900'
                    }`}
                  >
                    🚕 Taxi / Cab
                  </button>
                  <button
                    onClick={() => setVehicleType('BIKE')}
                    className={`py-2 px-3 rounded-xl border font-bold ${
                      vehicleType === 'BIKE'
                        ? 'bg-forest-900 text-cream-100 border-forest-900'
                        : 'bg-cream-100 border-warmbrown-500/20 text-forest-900'
                    }`}
                  >
                    🏍️ Bike
                  </button>
                </div>
              </div>

              <div>
                <label className="font-bold text-warmbrown-500 uppercase text-[10px] block mb-1">
                  Registration Number
                </label>
                <input
                  type="text"
                  value={regNumber}
                  onChange={(e) => setRegNumber(e.target.value.toUpperCase())}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-warmbrown-500/25 bg-cream-100/50 font-mono font-bold text-sm text-forest-900"
                />
              </div>

              <div>
                <label className="font-bold text-warmbrown-500 uppercase text-[10px] block mb-1">
                  Passenger Capacity (Seats)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-warmbrown-500/25 bg-cream-100/50 font-bold text-sm text-forest-900"
                />
              </div>

              <div>
                <label className="font-bold text-warmbrown-500 uppercase text-[10px] block mb-1">
                  Driver Photo URL (Shown to Passenger on Accept)
                </label>
                <div className="flex items-center gap-2.5">
                  {driverPhotoUrl.trim() ? (
                    <img
                      src={driverPhotoUrl.trim()}
                      alt="Driver"
                      className="w-10 h-10 rounded-xl object-cover border border-warmbrown-500/25 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-xl bg-forest-900 text-cream-100 flex items-center justify-center font-bold text-sm shrink-0">
                      {(user?.name || 'D').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <input
                    type="url"
                    value={driverPhotoUrl}
                    onChange={(e) => setDriverPhotoUrl(e.target.value)}
                    placeholder="https://... (optional photo link)"
                    className="w-full px-3 py-2.5 rounded-xl border border-warmbrown-500/25 bg-cream-100/50 text-xs text-forest-900"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Driver Route (From / To Address) & Live Map */}
          <div className="bg-white rounded-3xl border border-warmbrown-500/20 shadow-elevated p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-forest-900 flex items-center gap-2">
                <RouteIcon className="w-5 h-5 text-forest-900" />
                <span>Your Route &amp; Live Map</span>
              </h3>
              {routeDistanceKm > 0 && (
                <Badge variant="sage" size="sm">{routeDistanceKm} km</Badge>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {/* From Input */}
              <div ref={fromRef} className="relative">
                <label className="font-bold text-warmbrown-500 uppercase text-[10px] block mb-1">
                  From Address
                </label>
                <div className="flex items-center bg-cream-100/60 border border-warmbrown-500/25 rounded-xl px-2.5 py-2">
                  <Search className="w-3.5 h-3.5 text-emerald-600 mr-2 shrink-0" />
                  <input
                    type="text"
                    value={fromText}
                    onChange={(e) => {
                      setFromText(e.target.value);
                      setFromOpen(true);
                    }}
                    onFocus={() => setFromOpen(true)}
                    placeholder="Enter starting area..."
                    className="w-full bg-transparent text-xs font-semibold text-forest-900 focus:outline-none"
                  />
                  {isSearchingFrom && <Loader2 className="w-3.5 h-3.5 animate-spin text-olive-600 ml-1" />}
                  {fromText && (
                    <button
                      type="button"
                      onClick={() => {
                        setFromText('');
                        setFromCoords(null);
                        setFromResults([]);
                      }}
                      className="text-warmbrown-500 hover:text-forest-900 ml-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {fromOpen && fromResults.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white rounded-xl shadow-2xl border border-warmbrown-500/20 py-1 z-50 max-h-48 overflow-y-auto">
                    {fromResults.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => {
                          setFromText(place.shortName || place.name);
                          setFromCoords(place.coordinates);
                          setFromOpen(false);
                          setMapCenter([place.coordinates[1], place.coordinates[0]]);
                          setMapZoom(14);
                          setMapFlyTrigger((p) => p + 1);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-cream-100 text-xs flex items-start gap-2 border-b border-warmbrown-500/5 last:border-b-0"
                      >
                        <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-bold text-forest-900">{place.shortName}</div>
                          <div className="truncate text-[10px] text-warmbrown-500">{place.name}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* To Input */}
              <div ref={toRef} className="relative">
                <label className="font-bold text-warmbrown-500 uppercase text-[10px] block mb-1">
                  To Address
                </label>
                <div className="flex items-center bg-cream-100/60 border border-warmbrown-500/25 rounded-xl px-2.5 py-2">
                  <Search className="w-3.5 h-3.5 text-red-600 mr-2 shrink-0" />
                  <input
                    type="text"
                    value={toText}
                    onChange={(e) => {
                      setToText(e.target.value);
                      setToOpen(true);
                    }}
                    onFocus={() => setToOpen(true)}
                    placeholder="Enter destination area..."
                    className="w-full bg-transparent text-xs font-semibold text-forest-900 focus:outline-none"
                  />
                  {isSearchingTo && <Loader2 className="w-3.5 h-3.5 animate-spin text-olive-600 ml-1" />}
                  {toText && (
                    <button
                      type="button"
                      onClick={() => {
                        setToText('');
                        setToCoords(null);
                        setToResults([]);
                      }}
                      className="text-warmbrown-500 hover:text-forest-900 ml-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {toOpen && toResults.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white rounded-xl shadow-2xl border border-warmbrown-500/20 py-1 z-50 max-h-48 overflow-y-auto">
                    {toResults.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => {
                          setToText(place.shortName || place.name);
                          setToCoords(place.coordinates);
                          setToOpen(false);
                          setMapCenter([place.coordinates[1], place.coordinates[0]]);
                          setMapZoom(14);
                          setMapFlyTrigger((p) => p + 1);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-cream-100 text-xs flex items-start gap-2 border-b border-warmbrown-500/5 last:border-b-0"
                      >
                        <MapPin className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-bold text-forest-900">{place.shortName}</div>
                          <div className="truncate text-[10px] text-warmbrown-500">{place.name}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Direction Toggle */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setDirection('OUTBOUND')}
                className={`py-2 px-3 rounded-xl border font-bold ${
                  direction === 'OUTBOUND'
                    ? 'bg-forest-900 text-cream-100 border-forest-900'
                    : 'bg-cream-100 border-warmbrown-500/20 text-forest-900'
                }`}
              >
                Outbound
              </button>
              <button
                type="button"
                onClick={() => setDirection('INBOUND')}
                className={`py-2 px-3 rounded-xl border font-bold ${
                  direction === 'INBOUND'
                    ? 'bg-forest-900 text-cream-100 border-forest-900'
                    : 'bg-cream-100 border-warmbrown-500/20 text-forest-900'
                }`}
              >
                Inbound
              </button>
            </div>

            {/* Live Driver Map */}
            <div className="relative w-full h-64 rounded-2xl overflow-hidden border border-warmbrown-500/20 shadow-inner">
              <button
                type="button"
                onClick={() => {
                  if (driverLocation) {
                    setMapCenter([driverLocation.lat, driverLocation.lng]);
                    setMapZoom(15);
                    setMapFlyTrigger((p) => p + 1);
                  } else {
                    requestLocation();
                  }
                }}
                className="absolute bottom-3 right-3 z-[999] px-3 py-1.5 rounded-xl bg-white hover:bg-cream-100 text-forest-900 shadow-lg border border-warmbrown-500/20 text-xs font-bold flex items-center gap-1.5"
              >
                <Locate className={`w-3.5 h-3.5 text-emerald-600 ${geoStatus === 'LOCATING' ? 'animate-spin' : ''}`} />
                <span>My Location</span>
              </button>

              <MapContainer center={mapCenter} zoom={mapZoom} zoomControl={false} className="w-full h-full z-0">
                <MapController center={mapCenter} zoom={mapZoom} trigger={mapFlyTrigger} />
                <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={19} tileSize={512} zoomOffset={-1} />
                {driverLocation && (
                  <Marker position={[driverLocation.lat, driverLocation.lng]} icon={driverMarkerIcon}>
                    <Popup><span className="text-xs font-bold">Your Driver Location</span></Popup>
                  </Marker>
                )}
                {fromCoords && (
                  <Marker position={[fromCoords[1], fromCoords[0]]} icon={fromPinIcon}>
                    <Popup><span className="text-xs font-bold">From: {fromText}</span></Popup>
                  </Marker>
                )}
                {toCoords && (
                  <Marker position={[toCoords[1], toCoords[0]]} icon={toPinIcon}>
                    <Popup><span className="text-xs font-bold">To: {toText}</span></Popup>
                  </Marker>
                )}
                {routePolyline.length > 0 && (
                  <Polyline positions={routePolyline} pathOptions={{ color: '#2B1D16', weight: 4, opacity: 0.85 }} />
                )}
              </MapContainer>
            </div>
          </div>
        </div>

        {/* ─── DRIVER RIDE HISTORY & DAILY LOG ─────────────────────────────── */}
        <div className="bg-white rounded-3xl border border-warmbrown-500/20 shadow-elevated p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-lg font-bold text-forest-900 flex items-center gap-2">
              <History className="w-5 h-5 text-olive-600" />
              <span>Recent Trips &amp; Daily Log ({rideHistory.length})</span>
            </h3>
            <button
              type="button"
              onClick={fetchRideHistory}
              className="text-xs font-bold text-olive-700 hover:underline"
            >
              Refresh
            </button>
          </div>

          {rideHistory.length === 0 ? (
            <p className="text-xs text-warmbrown-500">
              Completed and accepted rides will appear here automatically.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {rideHistory.slice(0, 6).map((r) => (
                <div
                  key={r.rideId}
                  className="p-3.5 rounded-2xl bg-cream-50 border border-warmbrown-500/15 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-forest-900">{r.passengerName || 'Passenger'}</span>
                    <Badge variant={r.status === 'COMPLETED' ? 'olive' : 'cream'} size="sm">
                      {r.status}
                    </Badge>
                  </div>
                  <p className="truncate text-warmbrown-500">From: {r.pickup?.address}</p>
                  <p className="truncate text-warmbrown-500">To: {r.dropoff?.address}</p>
                  {typeof r.rating === 'number' && (
                    <p className="text-amber-600 font-bold">★ {r.rating}/5 {r.review ? `— "${r.review}"` : ''}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
          </>
        )}
      </div>

      {/* ─── LIVE CHAT MODAL ─────────────────────────────────────────────────── */}
      <RideChatModal
        isOpen={isChatOpen}
        onClose={() => {
          setIsChatOpen(false);
          setUnreadMessages(0);
        }}
        rideId={activeRide?.rideId || 'driver-corridor-chat'}
        townId={selectedTown?.id}
        currentUserId={user?.id || 'driver-user'}
        currentUserName={user?.name || 'Driver'}
        currentUserRole="DRIVER"
        otherPartyName={activeRide?.passengerName || 'Passenger'}
        otherPartyRole="Passenger"
        vehicleReg={regNumber}
      />
    </div>
  );
};

export default DriverPage;
