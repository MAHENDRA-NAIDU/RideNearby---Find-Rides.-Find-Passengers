import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import L from 'leaflet';
import {
  MapPin,
  Locate,
  Clock,
  Radio,
  ShieldCheck,
  MessageSquare,
  Send,
  ArrowRight,
  Star,
  RefreshCw,
  X,
  Search,
  Loader2,
  Phone,
  AlertTriangle,
  Share2,
  Bookmark,
  Flag,
  KeyRound,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { usePassengerLocation } from '../hooks/usePassengerLocation';
import { townService } from '../services/townService';
import { locationService, PublicVehicle } from '../services/locationService';
import { socketService, RideResponsePayload } from '../services/socketService';
import { mapService, GeocodedPlace } from '../services/mapService';
import { Town, Route } from '../types';
import { MapController } from '../components/map/MapController';
import { createPassengerIcon } from '../components/map/icons';
import { RideChatModal } from '../components/chat/RideChatModal';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';

export interface LocationSuggestion {
  name: string;
  coordinates: [number, number]; // [lng, lat]
  source?: 'ROUTE' | 'POPULAR' | 'SEARCH';
}

// Real locations are loaded dynamically via Mapbox Places Autocomplete & backend routes
const DEFAULT_LOCATIONS: LocationSuggestion[] = [];

// Helper to calculate distance in KM
function calculateDistanceKm(coord1: [number, number], coord2: [number, number]): number {
  const [lon1, lat1] = coord1;
  const [lon2, lat2] = coord2;
  const R = 6371; // km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(1));
}

// Generate realistic road coordinates between pickup & dropoff
function generateRoadPath(
  p1: [number, number],
  p2: [number, number]
): [number, number][] {
  const [lng1, lat1] = p1;
  const [lng2, lat2] = p2;
  const steps = 8;
  const path: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const fraction = i / steps;
    // slight curve offset for natural road appearance
    const curve = Math.sin(fraction * Math.PI) * 0.0025;
    const lat = lat1 + (lat2 - lat1) * fraction + curve;
    const lng = lng1 + (lng2 - lng1) * fraction;
    path.push([lat, lng]);
  }
  return path;
}

// Custom Leaflet Icons
const pickupIcon = L.divIcon({
  className: 'custom-pickup-pin',
  html: `<div style="background-color: #15803D; width: 28px; height: 28px; border-radius: 50%; border: 3px solid #FFFFFF; box-shadow: 0 4px 10px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center;"><div style="width: 8px; height: 8px; background: white; border-radius: 50%;"></div></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

const dropoffIcon = L.divIcon({
  className: 'custom-dropoff-pin',
  html: `<div style="background-color: #B7473D; width: 28px; height: 28px; border-radius: 6px; border: 3px solid #FFFFFF; box-shadow: 0 4px 10px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center;"><div style="width: 8px; height: 8px; background: white; border-radius: 2px;"></div></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

const autoVehicleIcon = L.divIcon({
  className: 'custom-auto-pin',
  html: `<div style="background-color: #2B1D16; color: #F6F0E6; width: 34px; height: 34px; border-radius: 10px; border: 2px solid #BA8252; box-shadow: 0 4px 12px rgba(0,0,0,0.35); display: flex; align-items: center; justify-content: center; font-size: 16px;">🛺</div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 17],
});

const cabVehicleIcon = L.divIcon({
  className: 'custom-cab-pin',
  html: `<div style="background-color: #2B1D16; color: #F6F0E6; width: 34px; height: 34px; border-radius: 10px; border: 2px solid #A0522D; box-shadow: 0 4px 12px rgba(0,0,0,0.35); display: flex; align-items: center; justify-content: center; font-size: 16px;">🚕</div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 17],
});

const bikeVehicleIcon = L.divIcon({
  className: 'custom-bike-pin',
  html: `<div style="background-color: #2B1D16; color: #F6F0E6; width: 34px; height: 34px; border-radius: 10px; border: 2px solid #BA8252; box-shadow: 0 4px 12px rgba(0,0,0,0.35); display: flex; align-items: center; justify-content: center; font-size: 16px;">🏍️</div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 17],
});

const TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL ||
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const RidePage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const passengerMarkerIcon = useMemo(() => createPassengerIcon(), []);

  // Location inputs & coordinates (Dynamic from real device GPS)
  const [pickupText, setPickupText] = useState('');
  const [pickupCoords, setPickupCoords] = useState<[number, number] | null>(null); // [lng, lat]
  const [dropoffText, setDropoffText] = useState('');
  const [dropoffCoords, setDropoffCoords] = useState<[number, number] | null>(null); // [lng, lat]
  const [userLocationLabel, setUserLocationLabel] = useState<string>('');

  // UI state for dropdown suggestions
  const [pickupSuggestionsOpen, setPickupSuggestionsOpen] = useState(false);
  const [dropoffSuggestionsOpen, setDropoffSuggestionsOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | 'AUTO' | 'CAB' | 'BIKE'>('ALL');
  const [hasSearched, setHasSearched] = useState(false);

  // References for outside click detection
  const pickupContainerRef = useRef<HTMLDivElement>(null);
  const dropoffContainerRef = useRef<HTMLDivElement>(null);

  // Data state from real live APIs
  const [selectedTown, setSelectedTown] = useState<Town | null>(null);
  const [townRoutes, setTownRoutes] = useState<Route[]>([]);
  const [locationSuggestions, setLocationSuggestions] = useState<LocationSuggestion[]>(DEFAULT_LOCATIONS);
  const [vehicles, setVehicles] = useState<PublicVehicle[]>([]);
  const [isLoadingVehicles, setIsLoadingVehicles] = useState(false);

  // Selected vehicle & ride request state
  const [selectedVehicle, setSelectedVehicle] = useState<PublicVehicle | null>(null);
  const [isRequestingRide, setIsRequestingRide] = useState(false);
  const [currentRideId, setCurrentRideId] = useState<string>('');
  const [rideStatus, setRideStatus] = useState<
    'IDLE' | 'REQUESTED' | 'ACCEPTED' | 'ARRIVED' | 'IN_TRANSIT' | 'COMPLETED' | 'DECLINED' | 'CANCELLED'
  >('IDLE');
  const [rideResponse, setRideResponse] = useState<RideResponsePayload | null>(null);
  const [rideStartOtp, setRideStartOtp] = useState<string>('');

  // Phase 2: Safety, Cancel, Report, Rating & Saved Places
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [cancelReason, setCancelReason] = useState('Changed plans');
  const [showReportBox, setShowReportBox] = useState(false);
  const [reportReason, setReportReason] = useState<'RUDE_BEHAVIOUR' | 'OVERCHARGING' | 'SAFETY_CONCERN' | 'FAKE_LOCATION' | 'OTHER'>('SAFETY_CONCERN');
  const [reportDescription, setReportDescription] = useState('');
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [reviewText, setReviewText] = useState('');
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [savedPlaces, setSavedPlaces] = useState<Array<{ label: string; address: string; coordinates: [number, number] }>>(() => {
    try {
      const raw = localStorage.getItem('rn_saved_places');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [savePlaceTarget, setSavePlaceTarget] = useState<'PICKUP' | 'DROPOFF'>('DROPOFF');

  // Chat modal state
  const [isChatOpen, setIsChatOpen] = useState(false);

  // Geolocation
  const { location: passengerLocation, requestLocation, status: geoStatus } = usePassengerLocation();

  // Map state (neutral India view until device GPS or user search arrives)
  const [mapCenter, setMapCenter] = useState<[number, number]>([20.5937, 78.9629]);
  const [mapZoom, setMapZoom] = useState(5);
  const [mapFlyTrigger, setMapFlyTrigger] = useState(0);

  // ─── ASK LOCATION PERMISSION ON MOUNT & DETECT REAL GPS LOCATION ───────────
  useEffect(() => {
    requestLocation();
  }, [requestLocation]);

  // When real GPS coordinates arrive, center map ONLY if accuracy is reliable (<= 2 km)
  useEffect(() => {
    if (!passengerLocation) return;
    const isAccurateGps = !passengerLocation.accuracy || passengerLocation.accuracy <= 2000;
    if (!isAccurateGps) {
      // Desktop ISP/Wi-Fi estimate (±100 km) is often in another city — do not zoom in or overwrite pickup
      return;
    }

    const coords: [number, number] = [passengerLocation.lng, passengerLocation.lat];
    setMapCenter([passengerLocation.lat, passengerLocation.lng]);
    setMapZoom(15);
    setMapFlyTrigger((p) => p + 1);

    // Auto-set pickup to real location if not manually entered yet
    mapService.reverseGeocodeDetails(coords).then((details) => {
      setPickupCoords((prev) => (prev ? prev : coords));
      setPickupText((prev) => (prev ? prev : (details.shortAddress || details.formattedAddress)));
      setUserLocationLabel(details.cityOrArea);
    });
  }, [passengerLocation]);

  // ─── PERSIST PASSENGER FROM/TO & CATEGORY ACROSS LOGOUT/LOGIN ───────────────
  const passengerStorageKey = user?.id ? `rn_passenger_state_${user.id}` : 'rn_passenger_state_guest';

  useEffect(() => {
    try {
      const raw = localStorage.getItem(passengerStorageKey);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.pickupText) setPickupText(saved.pickupText);
      if (Array.isArray(saved.pickupCoords) && saved.pickupCoords.length === 2) setPickupCoords(saved.pickupCoords);
      if (saved.dropoffText) setDropoffText(saved.dropoffText);
      if (Array.isArray(saved.dropoffCoords) && saved.dropoffCoords.length === 2) setDropoffCoords(saved.dropoffCoords);
      if (saved.selectedCategory) setSelectedCategory(saved.selectedCategory);
      if (saved.pickupCoords && saved.pickupCoords.length === 2) {
        setMapCenter([saved.pickupCoords[1], saved.pickupCoords[0]]);
        setMapZoom(14);
        setMapFlyTrigger((p) => p + 1);
      }
    } catch {
      // Ignore corrupt saved state
    }
  }, [passengerStorageKey]);

  useEffect(() => {
    if (!pickupText && !dropoffText && !pickupCoords && !dropoffCoords) return;
    try {
      localStorage.setItem(
        passengerStorageKey,
        JSON.stringify({
          pickupText,
          pickupCoords,
          dropoffText,
          dropoffCoords,
          selectedCategory,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [passengerStorageKey, pickupText, pickupCoords, dropoffText, dropoffCoords, selectedCategory]);

  // Live Mapbox Search & Routing state
  const [pickupSearchResults, setPickupSearchResults] = useState<GeocodedPlace[]>([]);
  const [dropoffSearchResults, setDropoffSearchResults] = useState<GeocodedPlace[]>([]);
  const [isSearchingPickup, setIsSearchingPickup] = useState(false);
  const [isSearchingDropoff, setIsSearchingDropoff] = useState(false);
  const [roadPolyline, setRoadPolyline] = useState<[number, number][]>([]);
  const [drivingDistanceKm, setDrivingDistanceKm] = useState<number>(0);
  const [drivingDurationMins, setDrivingDurationMins] = useState<number>(0);

  // ─── OUTSIDE CLICK HANDLER ──────────────────────────────────────────────────
  // Dismisses suggestions dropdowns immediately when user touches/clicks anywhere outside
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (pickupContainerRef.current && !pickupContainerRef.current.contains(target)) {
        setPickupSuggestionsOpen(false);
      }
      if (dropoffContainerRef.current && !dropoffContainerRef.current.contains(target)) {
        setDropoffSuggestionsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, []);

  // ─── REAL LIVE APIS: LOAD TOWNS & ROUTES ────────────────────────────────────
  useEffect(() => {
    const fetchTownAndRoutes = async () => {
      try {
        const towns = await townService.getActiveTowns();
        if (towns && towns.length > 0) {
          const activeTown = towns[0];
          setSelectedTown(activeTown);
          // Only fall back to town center if geolocation is unavailable/denied
          if (!passengerLocation && (geoStatus === 'DENIED' || geoStatus === 'UNAVAILABLE' || geoStatus === 'ERROR' || geoStatus === 'TIMEOUT')) {
            const [lng, lat] = activeTown.center.coordinates;
            setMapCenter([lat, lng]);
          }

          // Fetch real routes from backend for this town
          const routes = await townService.getTownRoutes(activeTown.id);
          setTownRoutes(routes);

          // Extract real route endpoints and corridor stops
          const routeStops: LocationSuggestion[] = [];
          routes.forEach((route) => {
            const coords = route.geometry.coordinates;
            if (coords && coords.length > 0) {
              const startCoord = coords[0];
              const endCoord = coords[coords.length - 1];
              const parts = route.name.split(' to ');
              if (parts.length === 2) {
                routeStops.push({
                  name: `${parts[0].trim()}, ${activeTown.name}`,
                  coordinates: startCoord,
                  source: 'ROUTE',
                });
                routeStops.push({
                  name: `${parts[1].trim()}, ${activeTown.name}`,
                  coordinates: endCoord,
                  source: 'ROUTE',
                });
              }
            }
          });

          // Combine with popular landmarks, de-duplicate by name
          const combined = [...routeStops, ...DEFAULT_LOCATIONS];
          const unique = Array.from(new Map(combined.map((item) => [item.name, item])).values());
          setLocationSuggestions(unique);
        }
      } catch (err) {
        console.error('Failed to load live towns/routes:', err);
      }
    };
    fetchTownAndRoutes();
  }, []);

  // ─── REAL LIVE API: FETCH REAL ON-DUTY VEHICLES ─────────────────────────────
  const fetchVehicles = useCallback(async () => {
    if (!selectedTown) return;
    setIsLoadingVehicles(true);
    try {
      const list = await locationService.getTownVehicles(selectedTown.id);
      setVehicles(list);
    } catch (err) {
      console.error('Failed to load live vehicles from API:', err);
    } finally {
      setIsLoadingVehicles(false);
    }
  }, [selectedTown]);

  useEffect(() => {
    if (selectedTown) {
      fetchVehicles();
    }
  }, [selectedTown, fetchVehicles]);

  // ─── REALTIME WEBSOCKET: ROOM SUBSCRIPTION & LIVE GPS UPDATES ───────────────
  useEffect(() => {
    socketService.connect();

    if (selectedTown) {
      socketService.joinTown(selectedTown.id);
    }

    // Real-time GPS location updates from active drivers
    const unsubscribeLocation = socketService.onLocationUpdate((update) => {
      setVehicles((prev) => {
        const index = prev.findIndex((v) => v.vehicleId === update.vehicleId);
        if (index >= 0) {
          const updated = [...prev];
          updated[index] = {
            ...updated[index],
            location: update.location,
            currentLocation: update.location,
            heading: update.heading,
            speed: update.speed,
            updatedAt: update.recordedAt,
            locationStatus: 'FRESH',
          };
          return updated;
        }
        return prev;
      });
    });

    // Real-time Ride Response from Driver
    const unsubscribeRideUpdated = socketService.onRideUpdated((res) => {
      if (res.rideId === currentRideId || currentRideId === '') {
        setRideResponse(res);
        if (
          res.status === 'ACCEPTED' ||
          res.status === 'ARRIVED' ||
          res.status === 'IN_TRANSIT' ||
          res.status === 'COMPLETED' ||
          res.status === 'DECLINED' ||
          res.status === 'CANCELLED'
        ) {
          setRideStatus(res.status);
          if (res.status === 'CANCELLED' || res.status === 'DECLINED') {
            setShowCancelBox(false);
          }
        }
      }
    });

    return () => {
      unsubscribeLocation();
      unsubscribeRideUpdated();
    };
  }, [selectedTown, currentRideId]);

  // Center map immediately when user picks or searches a location
  const focusMapOnArea = useCallback((coords: [number, number], zoom = 15) => {
    setMapCenter([coords[1], coords[0]]);
    setMapZoom(zoom);
    setMapFlyTrigger((prev) => prev + 1);
  }, []);

  // Set pickup to current GPS location
  const handleUseCurrentLocation = async () => {
    if (passengerLocation) {
      const coords: [number, number] = [passengerLocation.lng, passengerLocation.lat];
      setPickupCoords(coords);
      setMapCenter([passengerLocation.lat, passengerLocation.lng]);
      setMapZoom(16);
      setMapFlyTrigger((prev) => prev + 1);
      setPickupSuggestionsOpen(false);
      const details = await mapService.reverseGeocodeDetails(coords);
      setPickupText(details.shortAddress || details.formattedAddress);
      setUserLocationLabel(details.cityOrArea);
    } else {
      requestLocation();
    }
  };

  // Live Mapbox Driving Directions & Road Path
  useEffect(() => {
    let isCurrent = true;
    const fetchDirections = async () => {
      if (!pickupCoords || !dropoffCoords) {
        setRoadPolyline([]);
        setDrivingDistanceKm(0);
        setDrivingDurationMins(0);
        return;
      }
      const directions = await mapService.getDrivingDirections(pickupCoords, dropoffCoords);
      if (!isCurrent) return;
      if (directions && directions.polylinePoints.length > 0) {
        setRoadPolyline(directions.polylinePoints);
        setDrivingDistanceKm(directions.distanceKm);
        setDrivingDurationMins(directions.durationMinutes);
      } else {
        setRoadPolyline([]);
        setDrivingDistanceKm(0);
        setDrivingDurationMins(0);
      }
    };
    fetchDirections();
    return () => {
      isCurrent = false;
    };
  }, [pickupCoords, dropoffCoords]);

  // Debounced Mapbox Places Autocomplete for Pickup
  useEffect(() => {
    if (!pickupText || pickupText.trim().length < 2) {
      setPickupSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearchingPickup(true);
      const townCenter = selectedTown?.center?.coordinates;
      const places = await mapService.searchPlaces(pickupText, townCenter);
      setPickupSearchResults(places);
      setIsSearchingPickup(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [pickupText, selectedTown]);

  // Debounced Mapbox Places Autocomplete for Dropoff
  useEffect(() => {
    if (!dropoffText || dropoffText.trim().length < 2) {
      setDropoffSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearchingDropoff(true);
      const townCenter = selectedTown?.center?.coordinates;
      const places = await mapService.searchPlaces(dropoffText, townCenter);
      setDropoffSearchResults(places);
      setIsSearchingDropoff(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [dropoffText, selectedTown]);

  // Distance & travel calculations (Real road directions with fallback)
  const distanceKm = useMemo(() => {
    if (!pickupCoords || !dropoffCoords) return 0;
    return calculateDistanceKm(pickupCoords, dropoffCoords);
  }, [pickupCoords, dropoffCoords]);

  const estimatedMinutes = useMemo(() => {
    if (distanceKm === 0) return 0;
    return Math.max(3, Math.round(distanceKm * 2.4));
  }, [distanceKm]);

  const displayDistanceKm = drivingDistanceKm > 0 ? drivingDistanceKm : distanceKm;
  const displayDurationMins = drivingDurationMins > 0 ? drivingDurationMins : estimatedMinutes;

  // Route path coordinates between pickup and dropoff (Real road polyline with fallback)
  const routePolyline = useMemo(() => {
    if (!pickupCoords || !dropoffCoords) return [];
    return generateRoadPath(pickupCoords, dropoffCoords);
  }, [pickupCoords, dropoffCoords]);

  const displayPolyline = roadPolyline.length > 0 ? roadPolyline : routePolyline;

  // Filter vehicles by category
  const filteredVehicles = useMemo(() => {
    if (selectedCategory === 'ALL') return vehicles;
    if (selectedCategory === 'AUTO') {
      return vehicles.filter((v) => v.vehicleType === 'AUTO_RICKSHAW');
    }
    if (selectedCategory === 'CAB') {
      return vehicles.filter((v) => v.vehicleType === 'TAXI' || v.vehicleType === 'CAB');
    }
    if (selectedCategory === 'BIKE') {
      return vehicles.filter((v) => v.vehicleType === 'BIKE');
    }
    return vehicles;
  }, [vehicles, selectedCategory]);

  // Handle Search Rides
  const handleSearchRides = () => {
    setHasSearched(true);
    setPickupSuggestionsOpen(false);
    setDropoffSuggestionsOpen(false);

    // Recenter map to midpoint of route or pickup or real GPS
    if (pickupCoords && dropoffCoords) {
      const midLat = (pickupCoords[1] + dropoffCoords[1]) / 2;
      const midLng = (pickupCoords[0] + dropoffCoords[0]) / 2;
      setMapCenter([midLat, midLng]);
      setMapZoom(13);
      setMapFlyTrigger((p) => p + 1);
    } else if (pickupCoords) {
      setMapCenter([pickupCoords[1], pickupCoords[0]]);
      setMapZoom(15);
      setMapFlyTrigger((p) => p + 1);
    } else if (passengerLocation) {
      setMapCenter([passengerLocation.lat, passengerLocation.lng]);
      setMapZoom(15);
      setMapFlyTrigger((p) => p + 1);
    }
    fetchVehicles();
  };

  // Handle Request a Ride (Direct Meter / Cash / UPI without artificial pricing)
  const handleRequestRide = (vehicle?: PublicVehicle) => {
    const pickupFinal = pickupCoords || (passengerLocation ? [passengerLocation.lng, passengerLocation.lat] as [number, number] : null);
    if (!pickupFinal) {
      requestLocation();
      alert('Please allow location access or select a pickup address before requesting a ride.');
      return;
    }

    const rideId = `ride-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    setCurrentRideId(rideId);
    setIsRequestingRide(true);
    setRideStartOtp('');
    setShowCancelBox(false);
    setShowReportBox(false);
    setReportSubmitted(false);
    setRatingSubmitted(false);
    setReviewText('');

    const targetVehicle = vehicle || selectedVehicle;
    const dropoffFinal = dropoffCoords || pickupFinal;

    const payload = {
      rideId,
      townId: selectedTown?.id || '',
      passengerId: user?.id || 'guest-passenger',
      passengerName: user?.name || 'Passenger',
      passengerPhone: user?.phoneNumber || '',
      pickup: { address: pickupText || 'Current Location', coordinates: pickupFinal },
      dropoff: { address: dropoffText || 'Destination', coordinates: dropoffFinal },
      vehicleType: targetVehicle?.vehicleType || selectedCategory,
      fareType: 'DIRECT_METER_OR_STANDARD',
      distanceKm,
      targetDriverId: targetVehicle?.driverId,
      targetVehicleId: targetVehicle?.vehicleId,
    };

    socketService.requestRide(payload, (res) => {
      setIsRequestingRide(false);
      if (res?.success) {
        setRideStatus('REQUESTED');
        if (res.startOtp) {
          setRideStartOtp(res.startOtp);
        }
      }
    });

    setTimeout(() => {
      setIsRequestingRide(false);
      setRideStatus((prev) => (prev === 'IDLE' ? 'REQUESTED' : prev));
    }, 600);
  };

  const handleSavePlace = (label: string) => {
    const coords = savePlaceTarget === 'PICKUP' ? pickupCoords : dropoffCoords;
    const address = savePlaceTarget === 'PICKUP' ? pickupText : dropoffText;
    if (!coords || !address.trim()) {
      alert(`Please enter a ${savePlaceTarget.toLowerCase()} address first to save it as ${label}.`);
      return;
    }
    const next = [
      ...savedPlaces.filter((p) => p.label !== label),
      { label, address: address.trim(), coordinates: coords },
    ];
    setSavedPlaces(next);
    try {
      localStorage.setItem('rn_saved_places', JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleApplySavedPlace = (place: { label: string; address: string; coordinates: [number, number] }) => {
    if (savePlaceTarget === 'PICKUP') {
      setPickupText(place.address);
      setPickupCoords(place.coordinates);
    } else {
      setDropoffText(place.address);
      setDropoffCoords(place.coordinates);
    }
    setMapCenter([place.coordinates[1], place.coordinates[0]]);
    setMapZoom(14);
    setMapFlyTrigger((p) => p + 1);
  };

  const handleCancelRide = () => {
    if (!currentRideId) return;
    socketService.cancelRide({ rideId: currentRideId, reason: cancelReason }, (res) => {
      if (res?.success) {
        setRideStatus('CANCELLED');
        setShowCancelBox(false);
      }
    });
  };

  const handleShareTrip = () => {
    const driverName = rideResponse?.driverName || selectedVehicle?.driverName || 'Driver';
    const plate = rideResponse?.vehicleReg || selectedVehicle?.registrationNumber || 'Auto';
    const locStr = passengerLocation ? `${passengerLocation.lat.toFixed(5)},${passengerLocation.lng.toFixed(5)}` : '';
    const mapsLink = locStr ? `https://maps.google.com/?q=${locStr}` : '';
    const summary = `RideNearby Live Trip\nDriver: ${driverName} (${plate})\nFrom: ${pickupText || 'Pickup'}\nTo: ${dropoffText || 'Dropoff'}${mapsLink ? `\nLocation: ${mapsLink}` : ''}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(summary).catch(() => {});
    }
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 3000);
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reportDescription.trim().length < 5) return;
    try {
      await api.post('/reports', {
        relatedVehicleId: selectedVehicle?.vehicleId,
        reason: reportReason,
        description: reportDescription.trim(),
      });
      setReportSubmitted(true);
      setReportDescription('');
    } catch {
      alert('Failed to submit report. Please sign in and try again.');
    }
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentRideId) return;
    try {
      await api.post(`/rides/${currentRideId}/rate`, {
        rating: ratingValue,
        review: reviewText.trim() || undefined,
      });
      setRatingSubmitted(true);
    } catch {
      alert('Could not save rating right now.');
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#F8F3EA] text-forest-900 pb-12">
      {/* ─── Top Sub-Header Bar ─────────────────────────────────────────────── */}
      <div className="bg-cream-100 border-b border-warmbrown-500/15 py-3 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-serif text-lg sm:text-xl font-bold tracking-tight text-forest-900">
              Request a Ride
            </span>
            <span className="hidden sm:inline-block">
              <Badge variant="sage" size="sm">Direct Meter & UPI</Badge>
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Live Town Badge */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-warmbrown-500/20 text-xs font-semibold text-forest-900 shadow-sm">
              <MapPin className="w-3.5 h-3.5 text-olive-600" />
              <span>{userLocationLabel || (selectedTown ? `${selectedTown.name}, ${selectedTown.state}` : 'Current Location')}</span>
            </div>

            {/* Quick Link to Live Map */}
            <button
              onClick={() => navigate('/map')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-cream-100 text-xs font-bold transition-all shadow-sm active:scale-95"
            >
              <MapPin className="w-3.5 h-3.5 text-sage-400" />
              <span>Live Map</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-8">
        {/* ─── STEP 1: REQUEST A RIDE & LOCAL TRANSIT SHOWCASE ─────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Column: Clean Booking Input Fields */}
          <div className="lg:col-span-6 bg-white rounded-3xl border border-warmbrown-500/20 shadow-elevated p-6 sm:p-8 flex flex-col justify-between">
            <div className="space-y-6">
              {/* Town & Transit Mode Selector */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-forest-900/80">
                  <MapPin className="w-4 h-4 text-olive-600" />
                  <span>{userLocationLabel || (selectedTown ? `${selectedTown.name}, ${selectedTown.state}` : 'Your Location')}</span>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cream-100 text-xs font-semibold text-forest-900 border border-warmbrown-500/15">
                  <Clock className="w-3.5 h-3.5 text-sage-600" />
                  <span>Pickup Now</span>
                </div>
              </div>

              <h1 className="font-serif text-3xl sm:text-4xl font-extrabold tracking-tight text-forest-900">
                Request a ride
              </h1>

              {/* Saved Places Quick Bar */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 font-bold text-warmbrown-500 mr-1">
                  <Bookmark className="w-3 h-3" />
                  Apply to:
                </span>
                <button
                  type="button"
                  onClick={() => setSavePlaceTarget('PICKUP')}
                  className={`px-2 py-0.5 rounded-lg font-bold transition-colors ${
                    savePlaceTarget === 'PICKUP' ? 'bg-forest-900 text-cream-100' : 'bg-cream-100 text-forest-900/70'
                  }`}
                >
                  From
                </button>
                <button
                  type="button"
                  onClick={() => setSavePlaceTarget('DROPOFF')}
                  className={`px-2 py-0.5 rounded-lg font-bold transition-colors mr-1 ${
                    savePlaceTarget === 'DROPOFF' ? 'bg-forest-900 text-cream-100' : 'bg-cream-100 text-forest-900/70'
                  }`}
                >
                  To
                </button>
                {['Home', 'Work', 'College', 'Bus Stand', 'Railway Station'].map((label) => {
                  const existing = savedPlaces.find((p) => p.label === label);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => (existing ? handleApplySavedPlace(existing) : handleSavePlace(label))}
                      title={existing ? `Set ${savePlaceTarget.toLowerCase()} to ${existing.address}` : `Save current ${savePlaceTarget.toLowerCase()} as ${label}`}
                      className={`px-2.5 py-1 rounded-full font-semibold border transition-colors ${
                        existing
                          ? 'bg-sage-100 border-sage-400/50 text-forest-900 hover:bg-sage-200'
                          : 'bg-white border-warmbrown-500/20 text-warmbrown-500 hover:text-forest-900 hover:border-forest-900/40'
                      }`}
                    >
                      {existing ? label : `+ ${label}`}
                    </button>
                  );
                })}
              </div>

              {/* Pickup & Dropoff Inputs with Connected Transit Line */}
              <div className="relative space-y-4">
                {/* Connecting transit vertical bar */}
                <div className="absolute left-[21px] top-[26px] bottom-[26px] w-[2px] bg-warmbrown-500/30 z-0 pointer-events-none" />

                {/* Pickup Input Container */}
                <div ref={pickupContainerRef} className="relative z-20">
                  <div className="flex items-center gap-3 bg-cream-100/90 hover:bg-cream-100 border border-warmbrown-500/25 rounded-2xl px-3.5 py-3 transition-all focus-within:ring-2 focus-within:ring-forest-900/30 focus-within:border-forest-900">
                    <div className="w-4 h-4 rounded-full bg-emerald-600 border-2 border-white shadow-sm flex-shrink-0" />
                    <input
                      type="text"
                      value={pickupText}
                      onChange={(e) => {
                        setPickupText(e.target.value);
                        setPickupSuggestionsOpen(true);
                      }}
                      onFocus={() => {
                        setPickupSuggestionsOpen(true);
                        setDropoffSuggestionsOpen(false);
                      }}
                      placeholder="Enter your from address"
                      className="w-full bg-transparent text-sm font-semibold text-forest-900 placeholder-warmbrown-500/60 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      className="p-1.5 rounded-xl bg-white hover:bg-cream-200 text-forest-900 border border-warmbrown-500/20 shadow-xs transition-colors flex-shrink-0"
                      title="Use current GPS location"
                    >
                      <Locate className={`w-4 h-4 ${geoStatus === 'LOCATING' ? 'animate-spin text-olive-600' : ''}`} />
                    </button>
                  </div>

                  {/* Pickup Suggestions Dropdown (Closes on click outside or on item pick) */}
                  {pickupSuggestionsOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-2xl shadow-2xl border border-warmbrown-500/20 py-2 z-50 max-h-64 overflow-y-auto">
                      <div className="px-3.5 py-1.5 flex items-center justify-between border-b border-warmbrown-500/10 mb-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-warmbrown-500">
                          {pickupSearchResults.length > 0 ? 'Mapbox Places & Stops' : 'Select Pickup Stop'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPickupSuggestionsOpen(false)}
                          className="p-1 rounded-md text-warmbrown-500 hover:text-forest-900 hover:bg-cream-100"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {isSearchingPickup && (
                        <div className="px-3.5 py-2 text-xs text-warmbrown-500 flex items-center gap-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-olive-600" />
                          <span>Searching places...</span>
                        </div>
                      )}

                      {/* Mapbox Live Geocoding Results */}
                      {pickupSearchResults.map((place) => (
                        <button
                          key={place.id}
                          type="button"
                          onClick={() => {
                            setPickupText(place.name);
                            setPickupCoords(place.coordinates);
                            setPickupSuggestionsOpen(false);
                            focusMapOnArea(place.coordinates, 15);
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-cream-100 text-xs font-semibold text-forest-900 flex items-start gap-2.5 transition-colors border-b border-warmbrown-500/5"
                        >
                          <Search className="w-3.5 h-3.5 text-sage-600 flex-shrink-0 mt-0.5" />
                          <div className="flex-1 min-w-0">
                            <div className="truncate font-bold text-forest-900">{place.shortName}</div>
                            <div className="truncate text-[10px] text-warmbrown-500">{place.name}</div>
                          </div>
                        </button>
                      ))}

                      {/* Corridor Stops */}
                      {locationSuggestions.map((loc) => (
                        <button
                          key={loc.name}
                          type="button"
                          onClick={() => {
                            setPickupText(loc.name);
                            setPickupCoords(loc.coordinates);
                            setPickupSuggestionsOpen(false);
                            focusMapOnArea(loc.coordinates, 15);
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-cream-100 text-xs font-semibold text-forest-900 flex items-center justify-between gap-2.5 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <MapPin className="w-3.5 h-3.5 text-sage-600 flex-shrink-0" />
                            <span className="truncate">{loc.name}</span>
                          </div>
                          {loc.source === 'ROUTE' && (
                            <span className="text-[10px] font-bold text-olive-700 bg-olive-50 px-2 py-0.5 rounded-md flex-shrink-0">
                              Corridor Stop
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Dropoff Input Container */}
                <div ref={dropoffContainerRef} className="relative z-10">
                  <div className="flex items-center gap-3 bg-cream-100/90 hover:bg-cream-100 border border-warmbrown-500/25 rounded-2xl px-3.5 py-3 transition-all focus-within:ring-2 focus-within:ring-forest-900/30 focus-within:border-forest-900">
                    <div className="w-4 h-4 rounded-sm bg-cherry-600 border-2 border-white shadow-sm flex-shrink-0" />
                    <input
                      type="text"
                      value={dropoffText}
                      onChange={(e) => {
                        setDropoffText(e.target.value);
                        setDropoffSuggestionsOpen(true);
                      }}
                      onFocus={() => {
                        setDropoffSuggestionsOpen(true);
                        setPickupSuggestionsOpen(false);
                      }}
                      placeholder="Enter your to address"
                      className="w-full bg-transparent text-sm font-semibold text-forest-900 placeholder-warmbrown-500/60 focus:outline-none"
                    />
                  </div>

                  {/* Dropoff Suggestions Dropdown (Closes on click outside or on item pick) */}
                  {dropoffSuggestionsOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-2xl shadow-2xl border border-warmbrown-500/20 py-2 z-50 max-h-64 overflow-y-auto">
                      <div className="px-3.5 py-1.5 flex items-center justify-between border-b border-warmbrown-500/10 mb-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-warmbrown-500">
                          {dropoffSearchResults.length > 0 ? 'Mapbox Places & Stops' : 'Select Dropoff Stop'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDropoffSuggestionsOpen(false)}
                          className="p-1 rounded-md text-warmbrown-500 hover:text-forest-900 hover:bg-cream-100"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {isSearchingDropoff && (
                        <div className="px-3.5 py-2 text-xs text-warmbrown-500 flex items-center gap-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-cherry-600" />
                          <span>Searching places...</span>
                        </div>
                      )}

                      {/* Mapbox Live Geocoding Results */}
                      {dropoffSearchResults.map((place) => (
                        <button
                          key={place.id}
                          type="button"
                          onClick={() => {
                            setDropoffText(place.name);
                            setDropoffCoords(place.coordinates);
                            setDropoffSuggestionsOpen(false);
                            focusMapOnArea(place.coordinates, 15);
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-cream-100 text-xs font-semibold text-forest-900 flex items-start gap-2.5 transition-colors border-b border-warmbrown-500/5"
                        >
                          <Search className="w-3.5 h-3.5 text-cherry-600 flex-shrink-0 mt-0.5" />
                          <div className="flex-1 min-w-0">
                            <div className="truncate font-bold text-forest-900">{place.shortName}</div>
                            <div className="truncate text-[10px] text-warmbrown-500">{place.name}</div>
                          </div>
                        </button>
                      ))}

                      {/* Corridor Stops */}
                      {locationSuggestions.map((loc) => (
                        <button
                          key={loc.name}
                          type="button"
                          onClick={() => {
                            setDropoffText(loc.name);
                            setDropoffCoords(loc.coordinates);
                            setDropoffSuggestionsOpen(false);
                            focusMapOnArea(loc.coordinates, 15);
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-cream-100 text-xs font-semibold text-forest-900 flex items-center justify-between gap-2.5 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <MapPin className="w-3.5 h-3.5 text-cherry-600 flex-shrink-0" />
                            <span className="truncate">{loc.name}</span>
                          </div>
                          {loc.source === 'ROUTE' && (
                            <span className="text-[10px] font-bold text-olive-700 bg-olive-50 px-2 py-0.5 rounded-md flex-shrink-0">
                              Corridor Stop
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Vehicle Options Selector without fake pricing */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-warmbrown-500 uppercase tracking-wider block">
                  Select Vehicle Category
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('AUTO')}
                    className={`p-3 rounded-2xl border text-center transition-all ${
                      selectedCategory === 'AUTO'
                        ? 'bg-forest-900 text-cream-100 border-forest-900 shadow-md scale-[1.02]'
                        : 'bg-cream-100/70 border-warmbrown-500/20 text-forest-900 hover:bg-cream-200/60'
                    }`}
                  >
                    <div className="text-2xl mb-1">🛺</div>
                    <div className="font-bold text-xs">Auto</div>
                    <div className="text-[11px] opacity-75 font-medium mt-0.5">3 Seats · Meter</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedCategory('CAB')}
                    className={`p-3 rounded-2xl border text-center transition-all ${
                      selectedCategory === 'CAB'
                        ? 'bg-forest-900 text-cream-100 border-forest-900 shadow-md scale-[1.02]'
                        : 'bg-cream-100/70 border-warmbrown-500/20 text-forest-900 hover:bg-cream-200/60'
                    }`}
                  >
                    <div className="text-2xl mb-1">🚕</div>
                    <div className="font-bold text-xs">Cab / Taxi</div>
                    <div className="text-[11px] opacity-75 font-medium mt-0.5">4 Seats · Meter</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedCategory('BIKE')}
                    className={`p-3 rounded-2xl border text-center transition-all ${
                      selectedCategory === 'BIKE'
                        ? 'bg-forest-900 text-cream-100 border-forest-900 shadow-md scale-[1.02]'
                        : 'bg-cream-100/70 border-warmbrown-500/20 text-forest-900 hover:bg-cream-200/60'
                    }`}
                  >
                    <div className="text-2xl mb-1">🏍️</div>
                    <div className="font-bold text-xs">Bike</div>
                    <div className="text-[11px] opacity-75 font-medium mt-0.5">1 Seat · Quick</div>
                  </button>
                </div>
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="pt-6 border-t border-warmbrown-500/15 flex items-center justify-between gap-4 mt-6">
              <div className="text-xs text-warmbrown-500">
                {pickupCoords && dropoffCoords ? (
                  <>
                    <span>Distance: </span>
                    <strong className="text-forest-900 font-bold">{displayDistanceKm} km</strong>
                    <span> · ~{displayDurationMins} mins</span>
                  </>
                ) : (
                  <span className="italic text-forest-900/60">
                    {pickupText ? 'Enter your to address to see route & distance' : 'Enter from and to addresses'}
                  </span>
                )}
              </div>

              <Button
                variant="primary"
                size="md"
                className="px-6 py-3 text-sm font-bold shadow-md hover:shadow-lg"
                onClick={handleSearchRides}
                icon={<ArrowRight className="w-4 h-4" />}
              >
                See Available Rides
              </Button>
            </div>
          </div>

          {/* Right Column: Branded Transit Artwork Card (Clean SVG/CSS, No Navbar Images) */}
          <div className="lg:col-span-6 relative rounded-3xl overflow-hidden shadow-elevated border border-warmbrown-500/20 bg-gradient-to-br from-[#2B1D16] via-[#38261E] to-[#1F1510] text-cream-100 p-6 sm:p-8 flex flex-col justify-between min-h-[380px]">
            {/* Elegant SVG Transit Graphic Overlay */}
            <div className="absolute right-0 bottom-0 opacity-15 pointer-events-none w-72 h-72">
              <svg viewBox="0 0 200 200" fill="none" className="w-full h-full text-warmbrown-300">
                <circle cx="100" cy="100" r="80" stroke="currentColor" strokeWidth="2" strokeDasharray="6 6" />
                <path d="M40 100 Q 100 40 160 100 T 40 100" stroke="currentColor" strokeWidth="2" />
                <circle cx="100" cy="100" r="12" fill="#BA8252" />
                <circle cx="140" cy="70" r="6" fill="#8EA885" />
                <circle cx="60" cy="130" r="6" fill="#B7473D" />
              </svg>
            </div>

            {/* Top Badge Indicators */}
            <div className="relative z-10 flex items-center justify-between">
              <span className="px-3.5 py-1.5 rounded-full bg-forest-900/90 border border-warmbrown-500/40 text-xs font-bold text-sage-300 shadow-sm">
                Direct Local Transit
              </span>
              <span className="text-xs text-cream-200/80 font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Zero Commission Network
              </span>
            </div>

            {/* Middle Feature Highlights */}
            <div className="relative z-10 my-6 space-y-4">
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-cream-100 leading-tight">
                Ride directly with verified local drivers.
              </h2>
              <p className="text-xs sm:text-sm text-cream-200/85 leading-relaxed max-w-md">
                No middleman commissions. Connect directly with autos, cabs, and bikes operating on your town corridors. Pay verified standard meter rates directly via cash or UPI.
              </p>

              {/* Transit Values Row */}
              <div className="grid grid-cols-3 gap-3 pt-2">
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm">
                  <div className="text-lg font-bold font-serif text-sage-300">0%</div>
                  <div className="text-[10px] text-cream-200/75 uppercase tracking-wider font-semibold">Commission</div>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm">
                  <div className="text-lg font-bold font-serif text-sage-300">100%</div>
                  <div className="text-[10px] text-cream-200/75 uppercase tracking-wider font-semibold">Direct to Driver</div>
                </div>
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm">
                  <div className="text-lg font-bold font-serif text-sage-300">Live</div>
                  <div className="text-[10px] text-cream-200/75 uppercase tracking-wider font-semibold">GPS Corridor</div>
                </div>
              </div>
            </div>

            {/* Bottom Footer Info */}
            <div className="relative z-10 pt-2 flex items-center justify-between border-t border-white/10 text-xs text-cream-200/80">
              <span className="flex items-center gap-1.5 font-semibold text-sage-300">
                <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                {filteredVehicles.length} Vehicles On Duty
              </span>
              <span className="text-[11px] font-mono text-cream-200/60">
                {townRoutes.length} Active Corridors
              </span>
            </div>
          </div>
        </div>

        {/* ─── STEP 2: ROUTE MAP & NEARBY VEHICLES DISCOVERY ──────────────────── */}
        <div className="bg-white rounded-3xl border border-warmbrown-500/20 shadow-elevated p-6 sm:p-8 space-y-6">
          {/* Header & Category Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-warmbrown-500/15">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-forest-900">
                  {hasSearched ? 'Select Vehicle & Driver' : 'Live Corridor Map & Nearby Vehicles'}
                </h2>
                <Badge variant="olive" size="sm" dot>Live</Badge>
              </div>
              <p className="text-xs sm:text-sm text-warmbrown-500 mt-1">
                {pickupText && dropoffText ? (
                  <>
                    Route: <strong className="text-forest-900">{pickupText}</strong> ➔{' '}
                    <strong className="text-forest-900">{dropoffText}</strong> ({displayDistanceKm} km)
                  </>
                ) : (
                  <span>
                    {pickupText ? `Pickup: ${pickupText}` : 'Enter your from and to address to find corridor rides'}
                  </span>
                )}
              </p>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
              {(['ALL', 'AUTO', 'CAB', 'BIKE'] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    selectedCategory === cat
                      ? 'bg-forest-900 text-cream-100 shadow-sm'
                      : 'bg-cream-100 text-forest-900/80 hover:bg-cream-200/80 border border-warmbrown-500/20'
                  }`}
                >
                  {cat === 'ALL' && 'All Vehicles'}
                  {cat === 'AUTO' && '🛺 Auto Rickshaws'}
                  {cat === 'CAB' && '🚕 Cabs / Taxis'}
                  {cat === 'BIKE' && '🏍️ Bikes'}
                </button>
              ))}
            </div>
          </div>

          {/* Map View showing Route Path from Pickup to Dropoff + Live Vehicles */}
          <div className="relative w-full h-[360px] sm:h-[440px] rounded-2xl overflow-hidden border border-warmbrown-500/20 shadow-inner">
            {/* Route Stats Overlay Pill on Map */}
            {pickupCoords && dropoffCoords ? (
              <div className="absolute top-4 left-4 z-[999] bg-white/95 backdrop-blur-md px-4 py-2 rounded-2xl shadow-lg border border-warmbrown-500/20 flex items-center gap-3 text-xs">
                <div>
                  <span className="text-[10px] text-warmbrown-500 uppercase font-bold block">Distance</span>
                  <span className="font-bold text-forest-900">{displayDistanceKm} km</span>
                </div>
                <div className="w-[1px] h-6 bg-warmbrown-500/20" />
                <div>
                  <span className="text-[10px] text-warmbrown-500 uppercase font-bold block">Est. Time</span>
                  <span className="font-bold text-forest-900">~{displayDurationMins} mins</span>
                </div>
                <div className="w-[1px] h-6 bg-warmbrown-500/20" />
                <div>
                  <span className="text-[10px] text-warmbrown-500 uppercase font-bold block">Active Nearby</span>
                  <span className="font-bold text-olive-600">{filteredVehicles.length} vehicles</span>
                </div>
              </div>
            ) : (
              <div className="absolute top-4 left-4 right-4 sm:right-auto z-[999] bg-white/95 backdrop-blur-md px-4 py-2 rounded-2xl shadow-lg border border-warmbrown-500/20 flex items-center gap-2 text-xs font-semibold text-forest-900">
                <span className={`w-2.5 h-2.5 rounded-full ${passengerLocation?.accuracy && passengerLocation.accuracy > 2000 ? 'bg-amber-500' : 'bg-emerald-500 animate-pulse'}`} />
                <span>
                  {passengerLocation
                    ? passengerLocation.accuracy && passengerLocation.accuracy > 2000
                      ? `Approximate IP/Wi-Fi location (±${Math.round(passengerLocation.accuracy / 1000)} km). Search your exact area above.`
                      : 'Live GPS Active · Centered on Your Real Location'
                    : 'Detecting your location...'}
                </span>
              </div>
            )}

            {/* Locate Me Floating Button */}
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              className="absolute bottom-4 right-4 z-[999] px-3.5 py-2.5 rounded-2xl bg-white hover:bg-cream-100 text-forest-900 shadow-xl border border-warmbrown-500/20 transition-all active:scale-95 flex items-center gap-2 text-xs font-bold"
              title="Center on my current location"
            >
              <Locate className={`w-4 h-4 text-emerald-600 ${geoStatus === 'LOCATING' ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">My Location</span>
            </button>

            <MapContainer
              center={mapCenter}
              zoom={mapZoom}
              zoomControl={false}
              className="w-full h-full z-0"
            >
              <MapController center={mapCenter} zoom={mapZoom} trigger={mapFlyTrigger} />
              <TileLayer
                url={TILE_URL}
                attribution={TILE_ATTRIBUTION}
                maxZoom={19}
                tileSize={512}
                zoomOffset={-1}
              />

              {/* User Real GPS Location Marker */}
              {passengerLocation && (
                <Marker position={[passengerLocation.lat, passengerLocation.lng]} icon={passengerMarkerIcon}>
                  <Popup className="custom-popup">
                    <div className="text-xs font-bold text-forest-900">
                      📍 Your Real GPS Location
                    </div>
                  </Popup>
                </Marker>
              )}

              {/* Pickup Marker */}
              {pickupCoords && (
                <Marker position={[pickupCoords[1], pickupCoords[0]]} icon={pickupIcon}>
                  <Popup className="custom-popup">
                    <div className="text-xs font-bold text-emerald-800">
                      🟢 Pickup: {pickupText || 'Pickup Location'}
                    </div>
                  </Popup>
                </Marker>
              )}

              {/* Dropoff Marker */}
              {dropoffCoords && (
                <Marker position={[dropoffCoords[1], dropoffCoords[0]]} icon={dropoffIcon}>
                  <Popup className="custom-popup">
                    <div className="text-xs font-bold text-cherry-700">
                      🔴 Dropoff: {dropoffText || 'Dropoff Location'}
                    </div>
                  </Popup>
                </Marker>
              )}

              {/* Real Road Navigation Polyline via Mapbox Directions */}
              {pickupCoords && dropoffCoords && displayPolyline.length > 0 && (
                <Polyline
                  positions={displayPolyline}
                  pathOptions={{
                    color: '#2B1D16',
                    weight: 5,
                    opacity: 0.85,
                  }}
                />
              )}

              {/* Real Live Nearby Vehicle Markers from API */}
              {filteredVehicles.map((v) => {
                const coords = v.location?.coordinates || v.currentLocation?.coordinates;
                if (!coords || coords.length < 2) return null;
                const [lng, lat] = coords;

                let icon = autoVehicleIcon;
                if (v.vehicleType === 'CAB' || v.vehicleType === 'TAXI') icon = cabVehicleIcon;
                if (v.vehicleType === 'BIKE') icon = bikeVehicleIcon;

                const isAssignedDriver =
                  (rideStatus === 'ACCEPTED' || rideStatus === 'ARRIVED' || rideStatus === 'IN_TRANSIT') &&
                  (v.vehicleId === selectedVehicle?.vehicleId ||
                    (rideResponse?.vehicleReg && v.registrationNumber === rideResponse.vehicleReg));

                return (
                  <Marker
                    key={v.vehicleId}
                    position={[lat, lng]}
                    icon={icon}
                    zIndexOffset={isAssignedDriver ? 600 : 0}
                    eventHandlers={{
                      click: () => setSelectedVehicle(v),
                    }}
                  >
                    <Popup className="custom-popup">
                      <div className="text-xs space-y-1">
                        {isAssignedDriver && (
                          <div className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold text-[10px] inline-block">
                            Your Driver · Live
                          </div>
                        )}
                        <div className="font-bold text-forest-900">{v.registrationNumber}</div>
                        <div className="text-warmbrown-500">{v.driverName || 'Driver'}</div>
                        <div className="text-emerald-700 font-semibold">{v.vehicleType} · On Duty</div>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>
          </div>

          {/* ─── STEP 3: NEARBY VEHICLES & DRIVER PROFILES ──────────────────────── */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-forest-900">
                Available Drivers in Corridor ({filteredVehicles.length})
              </h3>
              <button
                onClick={fetchVehicles}
                className="text-xs font-semibold text-warmbrown-500 hover:text-forest-900 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingVehicles ? 'animate-spin' : ''}`} />
                <span>Refresh Live</span>
              </button>
            </div>

            {/* If no vehicles available */}
            {filteredVehicles.length === 0 ? (
              <div className="p-8 rounded-2xl bg-cream-100/70 border border-warmbrown-500/20 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-cream-200 text-warmbrown-500 flex items-center justify-center mx-auto">
                  <Radio className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-serif text-lg font-bold text-forest-900">
                    No {selectedCategory !== 'ALL' ? selectedCategory.toLowerCase() : ''} vehicles currently active in corridor
                  </h4>
                  <p className="text-xs text-warmbrown-500 max-w-md mx-auto">
                    Drivers on duty will appear here as they connect to the live corridor network. You can broadcast a ride request to alert all nearby registered drivers.
                  </p>
                </div>

                <Button
                  variant="primary"
                  size="md"
                  className="px-6 py-2.5 text-xs font-bold"
                  onClick={() => handleRequestRide()}
                >
                  Broadcast Ride Request to Corridor Drivers
                </Button>
              </div>
            ) : (
              /* Vehicle Cards Grid (Free of fake pricing, shows standard meter & direct UPI) */
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredVehicles.map((vehicle) => {
                  const isSelected = selectedVehicle?.vehicleId === vehicle.vehicleId;

                  const emoji =
                    vehicle.vehicleType === 'BIKE'
                      ? '🏍️'
                      : vehicle.vehicleType === 'AUTO_RICKSHAW'
                      ? '🛺'
                      : '🚕';

                  return (
                    <div
                      key={vehicle.vehicleId}
                      className={`rounded-2xl border p-4 transition-all flex flex-col justify-between ${
                        isSelected
                          ? 'bg-forest-900 text-cream-100 border-forest-900 shadow-lg scale-[1.01]'
                          : 'bg-cream-50 border-warmbrown-500/20 hover:border-forest-900/40 hover:bg-cream-100/60 shadow-xs'
                      }`}
                    >
                      <div className="space-y-3">
                        {/* Driver & Vehicle Title */}
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-cream-200/40 text-2xl flex items-center justify-center shadow-xs">
                              {emoji}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <h4 className={`font-bold text-sm ${isSelected ? 'text-cream-100' : 'text-forest-900'}`}>
                                  {vehicle.driverName || 'Verified Driver'}
                                </h4>
                                <span className="flex items-center text-[10px] text-amber-500 font-bold">
                                  <Star className="w-3 h-3 fill-amber-400 text-amber-400 mr-0.5" />
                                  4.9
                                </span>
                              </div>
                              <span className={`text-xs font-mono font-bold ${isSelected ? 'text-sage-300' : 'text-warmbrown-500'}`}>
                                {vehicle.registrationNumber}
                              </span>
                            </div>
                          </div>

                          {/* Direct Meter Rate Badge (No fake prices) */}
                          <div className="text-right">
                            <span className={`inline-block px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider ${
                              isSelected ? 'bg-forest-800 text-cream-100' : 'bg-cream-200/80 text-forest-900'
                            }`}>
                              Direct Meter
                            </span>
                            <span className={`block text-[10px] font-medium mt-0.5 ${isSelected ? 'text-cream-200/70' : 'text-warmbrown-500'}`}>
                              Cash / UPI to Driver
                            </span>
                          </div>
                        </div>

                        {/* Details Row: Capacity, ETA, Corridor */}
                        <div className={`grid grid-cols-3 gap-2 text-center py-2 px-2.5 rounded-xl ${
                          isSelected ? 'bg-forest-800/80 text-cream-200' : 'bg-cream-100/80 text-forest-900'
                        } text-[11px]`}>
                          <div>
                            <span className="block text-[10px] opacity-75">Capacity</span>
                            <strong className="font-bold">{vehicle.capacity || 3} seats</strong>
                          </div>
                          <div>
                            <span className="block text-[10px] opacity-75">Status</span>
                            <strong className="font-bold text-emerald-600">On Duty</strong>
                          </div>
                          <div>
                            <span className="block text-[10px] opacity-75">Speed</span>
                            <strong className="font-bold">{Math.round(vehicle.speed || 24)} km/h</strong>
                          </div>
                        </div>

                        {vehicle.routeName && (
                          <div className="text-[11px] truncate text-warmbrown-500">
                            <span>Corridor: </span>
                            <span className={isSelected ? 'text-sage-200' : 'text-forest-900'}>
                              {vehicle.routeName}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Action Buttons */}
                      <div className="pt-3 mt-3 border-t border-warmbrown-500/15 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedVehicle(vehicle);
                            setIsChatOpen(true);
                          }}
                          className={`p-2 rounded-xl border flex items-center justify-center transition-colors ${
                            isSelected
                              ? 'border-cream-100/30 hover:bg-forest-800 text-cream-100'
                              : 'border-warmbrown-500/25 hover:bg-cream-200 text-forest-900'
                          }`}
                          title="Chat with driver"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          disabled={isRequestingRide}
                          onClick={() => {
                            setSelectedVehicle(vehicle);
                            handleRequestRide(vehicle);
                          }}
                          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 disabled:opacity-50 ${
                            isSelected
                              ? 'bg-sage-500 text-forest-900 hover:bg-sage-400 font-extrabold'
                              : 'bg-forest-900 text-cream-100 hover:bg-forest-800'
                          }`}
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{isRequestingRide && isSelected ? 'Requesting...' : 'Request This Ride'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ─── RIDE STATUS NOTIFICATION BANNER ─────────────────────────────────── */}
        {rideStatus !== 'IDLE' && (
          <div className={`p-5 rounded-3xl border shadow-xl space-y-4 animate-in fade-in slide-in-from-bottom-2 ${
            rideStatus === 'ACCEPTED' || rideStatus === 'ARRIVED' || rideStatus === 'IN_TRANSIT'
              ? 'bg-emerald-900 text-white border-emerald-700'
              : rideStatus === 'DECLINED' || rideStatus === 'CANCELLED'
              ? 'bg-red-900 text-white border-red-700'
              : 'bg-forest-900 text-cream-100 border-forest-800'
          }`}>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3.5 flex-1">
                {['ACCEPTED', 'ARRIVED', 'IN_TRANSIT', 'COMPLETED'].includes(rideStatus) ? (
                  rideResponse?.driverPhoto ? (
                    <img
                      src={rideResponse.driverPhoto}
                      alt={rideResponse.driverName || 'Driver'}
                      className="w-14 h-14 rounded-2xl object-cover border-2 border-white/40 flex-shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-2xl bg-white/15 border-2 border-white/30 flex items-center justify-center text-xl font-bold flex-shrink-0">
                      {(rideResponse?.driverName || selectedVehicle?.driverName || 'D').charAt(0).toUpperCase()}
                    </div>
                  )
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center text-2xl flex-shrink-0">
                    {rideStatus === 'DECLINED' || rideStatus === 'CANCELLED' ? '❌' : '⏳'}
                  </div>
                )}
                <div className="space-y-1">
                  <h4 className="font-serif text-base sm:text-lg font-bold">
                    {rideStatus === 'ACCEPTED' && 'Ride Accepted! Driver On The Way'}
                    {rideStatus === 'ARRIVED' && 'Driver Has Arrived at Pickup!'}
                    {rideStatus === 'IN_TRANSIT' && 'Trip In Progress'}
                    {rideStatus === 'COMPLETED' && 'Trip Completed!'}
                    {rideStatus === 'DECLINED' && 'Driver is currently busy with passenger.'}
                    {rideStatus === 'CANCELLED' && 'Ride Cancelled'}
                    {rideStatus === 'REQUESTED' && 'Ride Request Sent to Driver!'}
                  </h4>
                  {['ACCEPTED', 'ARRIVED', 'IN_TRANSIT', 'COMPLETED'].includes(rideStatus) ? (
                    <div className="text-xs opacity-95 space-y-0.5">
                      <div>
                        <strong>Driver:</strong> {rideResponse?.driverName || selectedVehicle?.driverName || 'Verified Driver'}
                        {rideResponse?.driverPhone ? ` · ${rideResponse.driverPhone}` : ''}
                      </div>
                      <div>
                        <strong>Vehicle:</strong> {rideResponse?.vehicleReg || selectedVehicle?.registrationNumber || 'Assigned'}
                        {(rideResponse?.vehicleType || selectedVehicle?.vehicleType)
                          ? ` (${(rideResponse?.vehicleType || selectedVehicle?.vehicleType || '').replace('_', ' ')})`
                          : ''}
                      </div>
                      {(rideResponse?.driverRoute || selectedVehicle?.routeName) && (
                        <div>
                          <strong>Driver Route:</strong> {rideResponse?.driverRoute || selectedVehicle?.routeName}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs opacity-85 mt-0.5">
                      {rideStatus === 'DECLINED' && 'You can request another available driver from the corridor list.'}
                      {rideStatus === 'CANCELLED' && 'Your ride request was cancelled.'}
                      {rideStatus === 'REQUESTED' && 'Waiting for driver to accept. You can send a message to the driver right now.'}
                    </p>
                  )}

                  {/* 4-Digit Ride Start OTP */}
                  {rideStartOtp && ['REQUESTED', 'ACCEPTED', 'ARRIVED'].includes(rideStatus) && (
                    <div className="inline-flex items-center gap-2 mt-1.5 px-3 py-1 rounded-xl bg-white/15 border border-white/25 text-xs font-bold">
                      <KeyRound className="w-3.5 h-3.5 text-amber-300" />
                      <span>Start OTP:</span>
                      <span className="font-mono tracking-widest text-sm text-amber-200">{rideStartOtp}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                {rideResponse?.driverPhone && ['ACCEPTED', 'ARRIVED', 'IN_TRANSIT'].includes(rideStatus) && (
                  <a
                    href={`tel:${rideResponse.driverPhone}`}
                    className="px-3 py-2 rounded-xl bg-white text-emerald-950 hover:bg-cream-100 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call</span>
                  </a>
                )}

                {['ACCEPTED', 'ARRIVED', 'IN_TRANSIT'].includes(rideStatus) && (
                  <>
                    <button
                      type="button"
                      onClick={handleShareTrip}
                      className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{shareCopied ? 'Copied!' : 'Share Trip'}</span>
                    </button>
                    <a
                      href="tel:112"
                      className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>SOS 112</span>
                    </a>
                  </>
                )}

                {['REQUESTED', 'ACCEPTED', 'ARRIVED'].includes(rideStatus) && (
                  <button
                    type="button"
                    onClick={() => setShowCancelBox((p) => !p)}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-red-600/80 text-white text-xs font-bold transition-colors"
                  >
                    Cancel Ride
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowReportBox((p) => !p)}
                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1 transition-colors"
                  title="Report issue"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Report</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsChatOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>{rideStatus === 'ACCEPTED' ? 'Message Driver' : 'Chat'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRideStatus('IDLE')}
                  className="p-2 rounded-xl hover:bg-white/10 text-white/80 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Cancel Ride Confirmation Box */}
            {showCancelBox && ['REQUESTED', 'ACCEPTED', 'ARRIVED'].includes(rideStatus) && (
              <div className="p-3.5 rounded-2xl bg-black/25 border border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <span className="font-bold">Reason:</span>
                  <select
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className="bg-white/15 border border-white/20 rounded-xl px-2.5 py-1.5 text-white focus:outline-none"
                  >
                    <option value="Changed plans" className="text-forest-900">Changed plans</option>
                    <option value="Driver taking too long" className="text-forest-900">Driver taking too long</option>
                    <option value="Found another vehicle" className="text-forest-900">Found another vehicle</option>
                    <option value="Wrong pickup location" className="text-forest-900">Wrong pickup location</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCancelBox(false)}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 font-semibold"
                  >
                    Keep Ride
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelRide}
                    className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 font-bold"
                  >
                    Confirm Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Report Driver Inline Form */}
            {showReportBox && (
              <form onSubmit={handleSubmitReport} className="p-3.5 rounded-2xl bg-black/25 border border-white/15 space-y-2.5 text-xs">
                {reportSubmitted ? (
                  <div className="text-emerald-200 font-semibold">
                    Report submitted. Our safety team will review this vehicle/driver.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">Report Reason:</span>
                      <select
                        value={reportReason}
                        onChange={(e) => setReportReason(e.target.value as any)}
                        className="bg-white/15 border border-white/20 rounded-xl px-2.5 py-1 text-white focus:outline-none"
                      >
                        <option value="SAFETY_CONCERN" className="text-forest-900">Safety Concern</option>
                        <option value="OVERCHARGING" className="text-forest-900">Overcharging</option>
                        <option value="RUDE_BEHAVIOUR" className="text-forest-900">Rude Behaviour</option>
                        <option value="FAKE_LOCATION" className="text-forest-900">Fake Location</option>
                        <option value="OTHER" className="text-forest-900">Other</option>
                      </select>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        minLength={5}
                        value={reportDescription}
                        onChange={(e) => setReportDescription(e.target.value)}
                        placeholder="Describe what happened (min 5 chars)..."
                        className="flex-1 bg-white/15 border border-white/20 rounded-xl px-3 py-1.5 text-white placeholder-white/60 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 font-bold"
                      >
                        Submit
                      </button>
                    </div>
                  </>
                )}
              </form>
            )}

            {/* Trip Completed: 1-5 Star Rating & Review */}
            {rideStatus === 'COMPLETED' && (
              <form onSubmit={handleSubmitRating} className="p-4 rounded-2xl bg-white/10 border border-white/20 space-y-3 text-xs">
                {ratingSubmitted ? (
                  <div className="text-emerald-200 font-bold flex items-center gap-1.5">
                    <Star className="w-4 h-4 fill-amber-300 text-amber-300" />
                    Thank you for rating your driver ({ratingValue}/5)!
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-sm">Rate your ride:</span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRatingValue(star)}
                            className="p-1 transition-transform hover:scale-110"
                          >
                            <Star
                              className={`w-5 h-5 ${
                                star <= ratingValue ? 'fill-amber-300 text-amber-300' : 'text-white/40'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={reviewText}
                        onChange={(e) => setReviewText(e.target.value)}
                        placeholder="Short review (optional)..."
                        className="flex-1 bg-white/15 border border-white/20 rounded-xl px-3 py-1.5 text-white placeholder-white/60 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-4 py-1.5 rounded-xl bg-sage-500 hover:bg-sage-400 text-forest-900 font-bold"
                      >
                        Submit Rating
                      </button>
                    </div>
                  </>
                )}
              </form>
            )}
          </div>
        )}
      </div>

      {/* ─── LIVE CHAT MODAL ─────────────────────────────────────────────────── */}
      <RideChatModal
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        rideId={currentRideId || 'corridor-ride-chat'}
        townId={selectedTown?.id}
        currentUserId={user?.id || 'passenger-guest'}
        currentUserName={user?.name || 'Passenger'}
        currentUserRole="PASSENGER"
        otherPartyName={selectedVehicle?.driverName || 'Auto Driver'}
        otherPartyRole="Driver"
        vehicleReg={selectedVehicle?.registrationNumber}
      />
    </div>
  );
};

export default RidePage;
