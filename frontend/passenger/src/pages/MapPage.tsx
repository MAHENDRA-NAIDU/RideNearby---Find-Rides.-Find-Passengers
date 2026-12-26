import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import {
  ArrowLeft,
  Radio,
  Wifi,
  AlertCircle,
  Locate,
  Loader2,
  X,
  MapPin,
  Clock,
  Search,
  Navigation2,
  Users,
  List,
  Map as MapIcon,
} from 'lucide-react';
import { Town, Route, WaitingPin } from '../types';
import { townService } from '../services/townService';
import { locationService, PublicVehicle } from '../services/locationService';
import { pinService, PublicWaitingPin } from '../services/pinService';
import { socketService, SocketConnectionState } from '../services/socketService';
import { mapService, GeocodedPlace } from '../services/mapService';
import { usePassengerLocation } from '../hooks/usePassengerLocation';
import { useAuth } from '../context/AuthContext';
import {
  createPassengerIcon,
  createVehicleIcon,
  createWaitingPinIcon,
} from '../components/map/icons';
import { VehicleDetailSheet } from '../components/map/VehicleDetailSheet';
import { WaitingPinSheet } from '../components/map/WaitingPinSheet';
import { TownSelector } from '../components/map/TownSelector';
import { RouteLines } from '../components/map/RouteLines';
import { MapController } from '../components/map/MapController';

// Standard OpenStreetMap tiles (Free, reliable, no API key watermark)
const TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL ||
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  import.meta.env.VITE_MAP_TILE_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const MapPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  // State
  const [towns, setTowns] = useState<Town[]>([]);
  const [selectedTown, setSelectedTown] = useState<Town | null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [vehicles, setVehicles] = useState<Map<string, PublicVehicle>>(new Map());
  const [selectedVehicle, setSelectedVehicle] = useState<PublicVehicle | null>(null);
  const [isLoadingTowns, setIsLoadingTowns] = useState(true);
  const [isLoadingVehicles, setIsLoadingVehicles] = useState(false);
  const [connectionState, setConnectionState] = useState<SocketConnectionState>('DISCONNECTED');
  const [mapCenter, setMapCenter] = useState<[number, number]>([20.5937, 78.9629]);
  const [mapZoom, setMapZoom] = useState<number>(5);
  const [mapFlyTrigger, setMapFlyTrigger] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');

  // Mobile View Toggle: 'AUTOS' or 'MAP'
  const [mobileView, setMobileView] = useState<'AUTOS' | 'MAP'>('MAP');
  const hasUserPickedTown = useRef(false);
  const hasSearchedArea = useRef(false);

  // Map Area Search (Mapbox Geocoding)
  const [areaSearchQuery, setAreaSearchQuery] = useState('');
  const [areaSearchResults, setAreaSearchResults] = useState<GeocodedPlace[]>([]);
  const [isSearchingArea, setIsSearchingArea] = useState(false);
  const [areaSearchOpen, setAreaSearchOpen] = useState(false);
  const [searchedLocation, setSearchedLocation] = useState<{ name: string; coords: [number, number] } | null>(null);
  const [userLocationLabel, setUserLocationLabel] = useState('');
  const [panelPlaceResults, setPanelPlaceResults] = useState<GeocodedPlace[]>([]);
  const [panelPlacesOpen, setPanelPlacesOpen] = useState(false);
  const areaSearchContainerRef = useRef<HTMLDivElement>(null);
  const panelSearchContainerRef = useRef<HTMLDivElement>(null);

  // Waiting Pin States
  const [activePin, setActivePin] = useState<WaitingPin | null>(null);
  const [nearbyPins, setNearbyPins] = useState<Map<string, PublicWaitingPin>>(new Map());
  const [isPinSheetOpen, setIsPinSheetOpen] = useState(false);

  // Geolocation
  const {
    location: passengerLocation,
    status: geoStatus,
    errorMessage: geoErrorMessage,
    requestLocation,
    dismissError: dismissGeoError,
  } = usePassengerLocation();

  // Icons memoized
  const passengerIcon = useMemo(() => createPassengerIcon(), []);
  const ownPinIcon = useMemo(() => createWaitingPinIcon(true), []);
  const nearbyPinIcon = useMemo(() => createWaitingPinIcon(false), []);

  // Request browser geolocation once on mount
  useEffect(() => {
    requestLocation();
  }, [requestLocation]);

  // When passenger location is obtained, center map ONLY when accuracy is reliable (<= 2 km)
  useEffect(() => {
    if (!passengerLocation) return;
    const isAccurateGps = !passengerLocation.accuracy || passengerLocation.accuracy <= 2000;
    if (!isAccurateGps) return;

    mapService
      .reverseGeocodeDetails([passengerLocation.lng, passengerLocation.lat])
      .then((details) => {
        if (details.cityOrArea && details.cityOrArea !== 'Current Location') {
          setUserLocationLabel(details.cityOrArea);
        }
      });
    if (!hasUserPickedTown.current && !hasSearchedArea.current) {
      setMapCenter([passengerLocation.lat, passengerLocation.lng]);
      setMapZoom(15);
      setMapFlyTrigger((prev) => prev + 1);
    }
  }, [passengerLocation]);

  // Outside click handler for area search dropdowns
  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (areaSearchContainerRef.current && !areaSearchContainerRef.current.contains(target)) {
        setAreaSearchOpen(false);
      }
      if (panelSearchContainerRef.current && !panelSearchContainerRef.current.contains(target)) {
        setPanelPlacesOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  // Debounced Mapbox location search for left panel search box
  useEffect(() => {
    if (!searchQuery || searchQuery.trim().length < 2) {
      setPanelPlaceResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      const proximity: [number, number] | undefined = passengerLocation
        ? [passengerLocation.lng, passengerLocation.lat]
        : selectedTown?.center?.coordinates;
      const places = await mapService.searchPlaces(searchQuery, proximity);
      setPanelPlaceResults(places);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, passengerLocation, selectedTown]);

  // Debounced Mapbox location search on Live Map
  useEffect(() => {
    if (!areaSearchQuery || areaSearchQuery.trim().length < 2) {
      setAreaSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearchingArea(true);
      const proximity: [number, number] | undefined = passengerLocation
        ? [passengerLocation.lng, passengerLocation.lat]
        : selectedTown?.center?.coordinates;
      const places = await mapService.searchPlaces(areaSearchQuery, proximity);
      setAreaSearchResults(places);
      setIsSearchingArea(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [areaSearchQuery, passengerLocation, selectedTown]);

  // Load towns from backend
  useEffect(() => {
    let isMounted = true;
    const fetchTowns = async () => {
      try {
        setIsLoadingTowns(true);
        const townList = await townService.getActiveTowns();
        if (!isMounted) return;
        setTowns(townList);
        if (townList.length > 0) {
          setSelectedTown(townList[0]);
          // Only fall back to town center if geolocation is denied/unavailable
          const geoFailed =
            geoStatus === 'DENIED' ||
            geoStatus === 'UNAVAILABLE' ||
            geoStatus === 'ERROR' ||
            geoStatus === 'TIMEOUT';
          if (!passengerLocation && geoFailed && !hasUserPickedTown.current && !hasSearchedArea.current) {
            const [lng, lat] = townList[0].center.coordinates;
            setMapCenter([lat, lng]);
            setMapZoom(14);
            setMapFlyTrigger((prev) => prev + 1);
          }
        }
      } catch (err) {
        console.error('Failed to load active towns:', err);
      } finally {
        if (isMounted) setIsLoadingTowns(false);
      }
    };
    fetchTowns();
    return () => {
      isMounted = false;
    };
  }, [passengerLocation, geoStatus]);

  // Load approved routes for selected town
  useEffect(() => {
    let isMounted = true;
    if (!selectedTown) {
      setRoutes([]);
      return;
    }
    const fetchRoutes = async () => {
      try {
        const routeList = await townService.getTownRoutes(selectedTown.id);
        if (isMounted) setRoutes(routeList);
      } catch (err) {
        console.error('Failed to load routes for town:', selectedTown.id, err);
        if (isMounted) setRoutes([]);
      }
    };
    fetchRoutes();
    return () => {
      isMounted = false;
    };
  }, [selectedTown]);

  // Fetch active vehicles via REST when town changes
  const fetchTownVehicles = useCallback(async (townId: string) => {
    try {
      setIsLoadingVehicles(true);
      const vehicleList = await locationService.getTownVehicles(townId);
      const vehicleMap = new Map<string, PublicVehicle>();
      vehicleList.forEach((v) => vehicleMap.set(v.vehicleId, v));
      setVehicles(vehicleMap);
    } catch (err) {
      console.error('Failed to fetch vehicles for town:', townId, err);
      setVehicles(new Map());
    } finally {
      setIsLoadingVehicles(false);
    }
  }, []);

  // Fetch active waiting pins via REST
  const fetchTownPins = useCallback(async (townId: string) => {
    try {
      const pinList = await pinService.getNearbyPins(townId);
      const pinMap = new Map<string, PublicWaitingPin>();
      pinList.forEach((p: PublicWaitingPin) => pinMap.set(p.id, p));
      setNearbyPins(pinMap);
    } catch (err) {
      console.error('Failed to fetch pins for town:', townId, err);
      setNearbyPins(new Map());
    }
  }, []);

  // Fetch own active waiting pin if authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      setActivePin(null);
      return;
    }
    let isMounted = true;
    const fetchActivePin = async () => {
      try {
        const pin = await pinService.getMyActivePin();
        if (isMounted) setActivePin(pin);
      } catch (err) {
        console.error('Failed to fetch active waiting pin:', err);
      }
    };
    fetchActivePin();
    return () => {
      isMounted = false;
    };
  }, [isAuthenticated]);

  // Real-time WebSocket connection & room subscription
  useEffect(() => {
    if (!selectedTown) return;

    socketService.connect();
    socketService.joinTown(selectedTown.id);

    fetchTownVehicles(selectedTown.id);
    fetchTownPins(selectedTown.id);

    const unsubState = socketService.onConnectionStateChange((state) => {
      setConnectionState(state);
    });

    const unsubLoc = socketService.onLocationUpdate((updatedVehicle) => {
      setVehicles((prev) => {
        const next = new Map(prev);
        next.set(updatedVehicle.vehicleId, updatedVehicle);
        return next;
      });
    });

    const unsubOffline = socketService.onVehicleOffline(({ vehicleId }) => {
      setVehicles((prev) => {
        const next = new Map(prev);
        next.delete(vehicleId);
        return next;
      });
      setSelectedVehicle((prev) => (prev?.vehicleId === vehicleId ? null : prev));
    });

    const unsubPinCreated = socketService.onPinCreated((newPin) => {
      setNearbyPins((prev) => {
        const next = new Map(prev);
        next.set(newPin.id, newPin);
        return next;
      });
    });

    const unsubPinCancelled = socketService.onPinCancelled(({ pinId }) => {
      setNearbyPins((prev) => {
        const next = new Map(prev);
        next.delete(pinId);
        return next;
      });
      setActivePin((prev) => (prev?.id === pinId ? null : prev));
    });

    const unsubPinExpired = socketService.onPinExpired(({ pinId }) => {
      setNearbyPins((prev) => {
        const next = new Map(prev);
        next.delete(pinId);
        return next;
      });
      setActivePin((prev) => (prev?.id === pinId ? null : prev));
    });

    return () => {
      socketService.leaveTown(selectedTown.id);
      unsubState();
      unsubLoc();
      unsubOffline();
      unsubPinCreated();
      unsubPinCancelled();
      unsubPinExpired();
    };
  }, [selectedTown, fetchTownVehicles, fetchTownPins]);

  const handleLocateMe = () => {
    hasSearchedArea.current = false;
    hasUserPickedTown.current = false;
    setSearchedLocation(null);
    if (passengerLocation) {
      setMapCenter([passengerLocation.lat, passengerLocation.lng]);
      setMapZoom(16);
      setMapFlyTrigger((prev) => prev + 1);
    } else {
      requestLocation();
    }
  };

  const handleSelectSearchedArea = (place: GeocodedPlace) => {
    hasSearchedArea.current = true;
    const coords: [number, number] = [place.coordinates[1], place.coordinates[0]];
    setSearchedLocation({ name: place.name, coords });
    setAreaSearchQuery(place.shortName || place.name);
    setUserLocationLabel(place.shortName || place.name);
    setAreaSearchOpen(false);
    setPanelPlacesOpen(false);
    setMobileView('MAP');
    setMapCenter(coords);
    setMapZoom(15);
    setMapFlyTrigger((prev) => prev + 1);
  };

  // Convert vehicles map to array
  const vehicleList = useMemo(() => Array.from(vehicles.values()), [vehicles]);

  // Filter vehicles by search query
  const filteredVehicles = useMemo(() => {
    if (!searchQuery.trim()) return vehicleList;
    const q = searchQuery.toLowerCase().trim();
    return vehicleList.filter(
      (v) =>
        v.registrationNumber.toLowerCase().includes(q) ||
        (v.routeName && v.routeName.toLowerCase().includes(q)) ||
        (v.driverName && v.driverName.toLowerCase().includes(q))
    );
  }, [vehicleList, searchQuery]);

  const nearbyPinList = useMemo(() => Array.from(nearbyPins.values()), [nearbyPins]);

  const getRelativeTime = (vehicle: PublicVehicle): string => {
    const recordedTime = vehicle.recordedAt || vehicle.updatedAt;
    if (!recordedTime) return 'Just now';
    const elapsed = Math.max(0, Math.floor((Date.now() - new Date(recordedTime).getTime()) / 1000));
    if (elapsed < 10) return 'Just now';
    if (elapsed < 60) return `${elapsed}s ago`;
    return `${Math.floor(elapsed / 60)}m ago`;
  };

  return (
    <div className="flex flex-col w-full bg-cream-100" style={{ height: 'calc(100vh - 64px)' }}>
      {/* ─── TOP CONTROL BAR ──────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-cream-50 border-b border-warmbrown-500/15 shadow-sm flex-shrink-0 z-10">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cream-200 hover:bg-cream-300 text-forest-900 text-xs font-bold transition-colors flex-shrink-0"
            aria-label="Back to Home"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Back</span>
          </button>

          <TownSelector
            towns={towns}
            selectedTown={selectedTown}
            onSelectTown={(town) => {
              hasUserPickedTown.current = true;
              setSelectedTown(town);
              const [lng, lat] = town.center.coordinates;
              setMapCenter([lat, lng]);
              setMapZoom(14);
              setMapFlyTrigger((prev) => prev + 1);
            }}
            isLoading={isLoadingTowns}
          />
        </div>

        {/* Mobile View Switcher Pill (Visible on small screens) */}
        <div className="flex lg:hidden items-center bg-cream-200/80 p-1 rounded-xl border border-warmbrown-500/20 text-xs font-bold">
          <button
            onClick={() => setMobileView('AUTOS')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all ${
              mobileView === 'AUTOS'
                ? 'bg-forest-900 text-cream-100 shadow-sm'
                : 'text-forest-900/70 hover:text-forest-900'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Autos ({vehicleList.length})</span>
          </button>
          <button
            onClick={() => setMobileView('MAP')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg transition-all ${
              mobileView === 'MAP'
                ? 'bg-forest-900 text-cream-100 shadow-sm'
                : 'text-forest-900/70 hover:text-forest-900'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span>Map</span>
          </button>
        </div>

        {/* Live status indicators */}
        <div className="hidden sm:flex items-center gap-2 ml-auto">
          {nearbyPinList.length > 0 && (
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cherry-500/10 border border-cherry-500/20 text-xs font-semibold text-cherry-600">
              <MapPin className="w-3 h-3" />
              <span>{nearbyPinList.length} Waiting</span>
            </div>
          )}
          <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-forest-900/10 text-xs font-bold text-forest-900">
            <Radio className="w-3 h-3 animate-pulse text-emerald-600" />
            <span>{vehicleList.length} Autos Active</span>
          </div>
          <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cream-200 text-xs font-semibold">
            {connectionState === 'CONNECTED' ? (
              <span className="flex items-center gap-1 text-olive-600 font-bold">
                <Wifi className="w-3 h-3" />
                <span>Live GPS</span>
              </span>
            ) : (
              <span className="flex items-center gap-1 text-amber-600">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Connecting</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ─── MAIN CONTENT BODY: SPLIT VIEW (LEFT: NEARBY AUTOS | RIGHT: LIVE MAP) ── */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">

        {/* ─── LEFT SIDE PANEL: NEARBY AUTOS LIST (Desktop 420px, Mobile toggled) ─── */}
        <div
          className={`flex-col bg-cream-50 border-r border-warmbrown-500/20 overflow-hidden w-full lg:w-[420px] xl:w-[460px] flex-shrink-0 z-10 transition-all ${
            mobileView === 'AUTOS' ? 'flex flex-1' : 'hidden lg:flex'
          }`}
        >
          {/* Panel Header + Search */}
          <div className="px-4 py-3 border-b border-warmbrown-500/15 bg-cream-100 flex-shrink-0 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-forest-900 uppercase tracking-wider font-serif">
                  Nearby Autos
                </h2>
                <span className="text-[11px] font-semibold text-warmbrown-500">
                  {isLoadingVehicles
                    ? 'Checking live network...'
                    : vehicleList.length === 0
                    ? '0 active autos in corridor'
                    : `${filteredVehicles.length} of ${vehicleList.length} autos available`}
                </span>
              </div>
              <span className="text-[11px] font-bold text-olive-700 bg-olive-50 px-2 py-0.5 rounded-md border border-olive-200 max-w-[160px] truncate">
                {userLocationLabel || selectedTown?.name || 'Live Area'}
              </span>
            </div>

            {/* Search Box: Searches Real Locations (Mapbox) + Local Vehicles */}
            <div ref={panelSearchContainerRef} className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-warmbrown-500 pointer-events-none" />
              <input
                type="text"
                placeholder="Search area, city, or plate..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPanelPlacesOpen(true);
                }}
                onFocus={() => setPanelPlacesOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && panelPlaceResults.length > 0) {
                    e.preventDefault();
                    handleSelectSearchedArea(panelPlaceResults[0]);
                  }
                }}
                className="w-full pl-9 pr-8 py-2 text-xs font-semibold bg-white border border-warmbrown-500/25 rounded-xl text-forest-900 placeholder-warmbrown-500/60 focus:outline-none focus:ring-2 focus:ring-forest-900/20 focus:border-forest-900"
              />
              {searchQuery && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setPanelPlaceResults([]);
                    setPanelPlacesOpen(false);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-warmbrown-500 hover:text-forest-900 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {panelPlacesOpen && panelPlaceResults.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-xl shadow-2xl border border-warmbrown-500/20 py-1.5 z-50 max-h-60 overflow-y-auto">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-warmbrown-500 border-b border-warmbrown-500/10">
                    Places &amp; Areas
                  </div>
                  {panelPlaceResults.map((place) => (
                    <button
                      key={place.id}
                      type="button"
                      onClick={() => {
                        setSearchQuery(place.shortName || place.name);
                        handleSelectSearchedArea(place);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-cream-100 text-xs font-semibold text-forest-900 flex items-start gap-2 transition-colors border-b border-warmbrown-500/5 last:border-b-0"
                    >
                      <MapPin className="w-3.5 h-3.5 text-olive-600 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold">{place.shortName}</div>
                        <div className="truncate text-[10px] text-warmbrown-500">{place.name}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Auto List / Genuine Empty State */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {isLoadingVehicles ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3 text-warmbrown-500">
                <Loader2 className="w-6 h-6 animate-spin text-olive-600" />
                <span className="text-xs font-bold">Scanning corridor for active drivers...</span>
              </div>
            ) : filteredVehicles.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 px-4 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-cream-200/80 flex items-center justify-center text-warmbrown-500 shadow-xs">
                  <Radio className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-forest-900 font-serif">
                    {searchQuery ? 'No autos match your query' : 'No drivers currently on duty'}
                  </p>
                  <p className="text-xs text-warmbrown-500 max-w-xs leading-relaxed">
                    {searchQuery
                      ? 'Select a suggested location above to view that area on the map, or try another search.'
                      : 'Verified local drivers will appear here in real time as soon as they go ON DUTY.'}
                  </p>
                </div>
                <button
                  onClick={() => setMobileView('MAP')}
                  className="mt-2 px-4 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-cream-100 text-xs font-bold transition-all shadow-sm active:scale-95 lg:hidden"
                >
                  View Live Map
                </button>
              </div>
            ) : (
              filteredVehicles.map((vehicle) => {
                const isSelected = selectedVehicle?.vehicleId === vehicle.vehicleId;
                const coords = vehicle.location?.coordinates || vehicle.currentLocation?.coordinates;
                const hasLocation = coords && coords.length >= 2;

                return (
                  <button
                    key={vehicle.vehicleId}
                    onClick={() => {
                      setIsPinSheetOpen(false);
                      setSelectedVehicle(isSelected ? null : vehicle);
                      if (!isSelected && hasLocation) {
                        const [lng, lat] = coords!;
                        setMapCenter([lat, lng]);
                        setMapZoom(16);
                        setMapFlyTrigger((prev) => prev + 1);
                        // On mobile, switch to map view to view vehicle on map
                        if (window.innerWidth < 1024) {
                          setMobileView('MAP');
                        }
                      }
                    }}
                    className={`w-full text-left rounded-2xl border p-3.5 transition-all active:scale-[0.98] ${
                      isSelected
                        ? 'bg-forest-900 border-forest-900 text-cream-100 shadow-md'
                        : 'bg-white border-warmbrown-500/20 hover:border-forest-900/40 hover:bg-cream-100/60 shadow-xs'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Auto Emoji/Icon */}
                      <div className={`w-11 h-11 rounded-xl flex-shrink-0 flex items-center justify-center text-2xl shadow-xs ${
                        isSelected ? 'bg-cream-100/15' : 'bg-cream-100'
                      }`}>
                        🛺
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className={`font-bold text-sm truncate ${isSelected ? 'text-cream-100' : 'text-forest-900'}`}>
                            {vehicle.registrationNumber}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            isSelected ? 'bg-forest-800 text-sage-300' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            Live
                          </span>
                        </div>

                        {vehicle.driverName && (
                          <div className={`text-xs font-semibold mt-0.5 truncate ${isSelected ? 'text-cream-200' : 'text-forest-900/80'}`}>
                            {vehicle.driverName}
                          </div>
                        )}

                        {vehicle.routeName && (
                          <div className={`flex items-center gap-1 text-[11px] mt-1 ${isSelected ? 'text-cream-200/80' : 'text-warmbrown-500'}`}>
                            <Navigation2 className="w-3 h-3 flex-shrink-0 text-olive-600" />
                            <span className="truncate">{vehicle.routeName}</span>
                            {vehicle.direction && (
                              <span className={`font-bold uppercase ml-0.5 ${isSelected ? 'text-sage-300' : 'text-olive-700'}`}>
                                · {vehicle.direction}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex items-center gap-3 mt-2 text-[11px]">
                          <span className={`flex items-center gap-1 ${isSelected ? 'text-cream-100/80' : 'text-warmbrown-500'}`}>
                            <Users className="w-3 h-3" />
                            {vehicle.capacity || 3} seats
                          </span>
                          <span className={`flex items-center gap-1 ${isSelected ? 'text-cream-100/80' : 'text-warmbrown-500'}`}>
                            <Clock className="w-3 h-3" />
                            {getRelativeTime(vehicle)}
                          </span>
                          {vehicle.speed !== undefined && vehicle.speed > 0 && (
                            <span className={`font-semibold ${isSelected ? 'text-sage-300' : 'text-forest-900'}`}>
                              {Math.round(vehicle.speed)} km/h
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* ─── RIGHT SIDE PANEL: LIVE TOWN MAP (Flex-1) ────────────────────────── */}
        <div
          className={`flex-1 h-full relative overflow-hidden bg-cream-200 ${
            mobileView === 'MAP' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Floating Area / Location Search Bar on Map */}
          <div
            ref={areaSearchContainerRef}
            className="absolute top-3 left-3 right-3 sm:right-auto sm:w-80 z-[1000]"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (areaSearchResults.length > 0) {
                  handleSelectSearchedArea(areaSearchResults[0]);
                }
              }}
              className="relative flex items-center bg-white/95 backdrop-blur-md border border-warmbrown-500/25 rounded-xl shadow-lg"
            >
              <Search className="w-4 h-4 text-warmbrown-500 ml-3 shrink-0" />
              <input
                type="text"
                value={areaSearchQuery}
                onChange={(e) => {
                  setAreaSearchQuery(e.target.value);
                  setAreaSearchOpen(true);
                }}
                onFocus={() => setAreaSearchOpen(true)}
                placeholder="Search any area or location..."
                className="w-full px-2.5 py-2.5 bg-transparent text-xs font-semibold text-forest-900 placeholder-warmbrown-500/60 focus:outline-none"
              />
              {isSearchingArea && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-olive-600 mr-2 shrink-0" />
              )}
              {areaSearchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setAreaSearchQuery('');
                    setAreaSearchResults([]);
                    setAreaSearchOpen(false);
                  }}
                  className="p-1.5 mr-1 text-warmbrown-500 hover:text-forest-900"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {areaSearchOpen && areaSearchResults.length > 0 && (
              <div className="mt-1.5 bg-white rounded-xl shadow-2xl border border-warmbrown-500/20 py-1.5 max-h-60 overflow-y-auto">
                {areaSearchResults.map((place) => (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => handleSelectSearchedArea(place)}
                    className="w-full text-left px-3 py-2 hover:bg-cream-100 text-xs font-semibold text-forest-900 flex items-start gap-2 transition-colors border-b border-warmbrown-500/5 last:border-b-0"
                  >
                    <MapPin className="w-3.5 h-3.5 text-olive-600 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold">{place.shortName}</div>
                      <div className="truncate text-[10px] text-warmbrown-500">{place.name}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Geo Error Banner */}
          {geoErrorMessage && (
            <div className="absolute top-16 sm:top-3 left-3 right-3 sm:left-auto sm:right-3 sm:max-w-sm z-[1001] bg-cream-50/95 backdrop-blur-md border border-amber-500/30 shadow-lg rounded-xl p-2.5 flex items-start gap-2 text-xs text-forest-900">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="flex-1 text-[11px] leading-relaxed text-warmbrown-500">{geoErrorMessage}</p>
              <button onClick={dismissGeoError} className="text-warmbrown-500 hover:text-forest-900 p-0.5">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Locate Me FAB Button */}
          <div className="absolute bottom-4 left-4 z-[999]">
            <button
              type="button"
              onClick={handleLocateMe}
              className="w-10 h-10 rounded-xl bg-white/95 backdrop-blur-md border border-warmbrown-500/25 shadow-lg flex items-center justify-center text-forest-900 hover:bg-cream-100 hover:scale-105 active:scale-95 transition-all cursor-pointer"
              aria-label="Locate My Position"
              title="Locate My Position"
            >
              {geoStatus === 'LOCATING' ? (
                <Loader2 className="w-4 h-4 text-forest-900 animate-spin" />
              ) : (
                <Locate className="w-4 h-4 text-forest-900" />
              )}
            </button>
          </div>

          {/* Drop Pin FAB Button */}
          <div className="absolute bottom-4 right-4 z-[999]">
            <button
              type="button"
              onClick={() => { setSelectedVehicle(null); setIsPinSheetOpen(true); }}
              className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl shadow-xl border border-cream-100/40 text-xs font-bold transition-all active:scale-95 cursor-pointer ${
                activePin
                  ? 'bg-cherry-500 text-cream-50 hover:bg-cherry-600'
                  : 'bg-cherry-500 text-cream-50 hover:bg-cherry-600'
              }`}
            >
              <MapPin className="w-4 h-4" />
              {activePin ? (
                <>
                  <span>Active Waiting Pin</span>
                  <span className="w-2 h-2 rounded-full bg-cream-100 animate-ping" />
                </>
              ) : (
                <span>Drop Pin</span>
              )}
            </button>
          </div>

          {/* Leaflet Map Container */}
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
            <RouteLines routes={routes} />

            {/* Passenger Location Marker */}
            {passengerLocation && (
              <Marker position={[passengerLocation.lat, passengerLocation.lng]} icon={passengerIcon}>
                <Popup className="custom-popup">
                  <div className="text-xs font-semibold text-forest-900">{t('map.yourLocation', 'Your Location')}</div>
                </Popup>
              </Marker>
            )}

            {/* Searched Area Marker */}
            {searchedLocation && (
              <Marker position={searchedLocation.coords} icon={ownPinIcon}>
                <Popup className="custom-popup">
                  <div className="text-xs font-semibold text-forest-900">
                    📍 {searchedLocation.name}
                  </div>
                </Popup>
              </Marker>
            )}

            {/* Live Vehicle Markers (Only real on-duty vehicles) */}
            {vehicleList.map((vehicle) => {
              const coords = vehicle.location?.coordinates || vehicle.currentLocation?.coordinates;
              if (!coords || coords.length < 2) return null;
              const [lng, lat] = coords;
              const isSelected = selectedVehicle?.vehicleId === vehicle.vehicleId;
              const icon = createVehicleIcon({
                vehicleType: vehicle.vehicleType,
                registrationNumber: vehicle.registrationNumber,
                heading: vehicle.heading,
                isSelected,
              });
              return (
                <Marker
                  key={vehicle.vehicleId}
                  position={[lat, lng]}
                  icon={icon}
                  eventHandlers={{
                    click: () => {
                      setIsPinSheetOpen(false);
                      setSelectedVehicle(vehicle);
                    },
                  }}
                />
              );
            })}

            {/* User's Active Waiting Pin */}
            {activePin?.location?.coordinates && (
              <Marker
                position={[activePin.location.coordinates[1], activePin.location.coordinates[0]]}
                icon={ownPinIcon}
                eventHandlers={{ click: () => { setSelectedVehicle(null); setIsPinSheetOpen(true); } }}
              >
                <Popup className="custom-popup">
                  <div className="text-xs space-y-1">
                    <div className="font-bold text-cherry-500 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>{t('pin.yourActivePin', 'Your Waiting Pin')}</span>
                    </div>
                    <div className="text-[11px] text-warmbrown-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>{t('pin.waitingForRide', 'Waiting for vehicle')}</span>
                    </div>
                  </div>
                </Popup>
              </Marker>
            )}

            {/* Nearby Waiting Pins */}
            {nearbyPinList.map((pin) => {
              if (activePin && activePin.id === pin.id) return null;
              if (!pin.location?.coordinates || pin.location.coordinates.length < 2) return null;
              const [pLng, pLat] = pin.location.coordinates;
              return (
                <Marker key={pin.id} position={[pLat, pLng]} icon={nearbyPinIcon}>
                  <Popup className="custom-popup">
                    <div className="text-xs space-y-0.5">
                      <div className="font-semibold text-cherry-500 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        <span>{t('pin.waitingPassenger', 'Waiting Passenger')}</span>
                      </div>
                      <p className="text-[10px] text-warmbrown-500">{t('pin.signalDemand', 'Active passenger corridor request')}</p>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>
      </div>

      {/* ─── Vehicle Detail Sheet ─────────────────────────────────────────────── */}
      <VehicleDetailSheet
        vehicle={selectedVehicle}
        onClose={() => setSelectedVehicle(null)}
      />

      {/* ─── Waiting Pin Sheet ────────────────────────────────────────────────── */}
      <WaitingPinSheet
        isOpen={isPinSheetOpen}
        onClose={() => setIsPinSheetOpen(false)}
        townId={selectedTown?.id}
        townName={selectedTown?.name}
        passengerLocation={passengerLocation}
        activePin={activePin}
        onRequestLocation={requestLocation}
        onPinCreated={(pin) => { setActivePin(pin); setIsPinSheetOpen(true); }}
        onPinCancelled={() => { setActivePin(null); setIsPinSheetOpen(false); }}
      />
    </div>
  );
};

export default MapPage;
