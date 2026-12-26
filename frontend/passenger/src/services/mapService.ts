/**
 * MapService — Production Geocoding, Places Autocomplete & Driving Directions via Mapbox API.
 * Preserves 100% compatibility with Leaflet coordinates and divIcons.
 */

export interface GeocodedPlace {
  id: string;
  name: string;
  shortName: string;
  coordinates: [number, number]; // [lng, lat]
  placeType?: string;
}

export interface ReverseGeocodeResult {
  formattedAddress: string;
  shortAddress: string;
  cityOrArea: string;
}

export interface RouteDirections {
  // Leaflet expects [lat, lng] for Polyline positions
  polylinePoints: [number, number][];
  distanceKm: number;
  durationMinutes: number;
}

const MAPBOX_TOKEN = (import.meta.env.VITE_MAPBOX_TOKEN as string | undefined)?.trim() || '';

function ensureMapboxToken(): string | null {
  if (!MAPBOX_TOKEN) {
    console.warn('Mapbox token is not configured. Set VITE_MAPBOX_TOKEN in frontend/passenger/.env.');
    return null;
  }
  return MAPBOX_TOKEN;
}

export const mapService = {
  isConfigured(): boolean {
    return Boolean(MAPBOX_TOKEN);
  },

  /**
   * Live Search / Autocomplete for places, landmarks, streets in India.
   * Biases results towards proximity if provided (e.g. town center).
   */
  async searchPlaces(
    query: string,
    proximity?: [number, number]
  ): Promise<GeocodedPlace[]> {
    if (!query || query.trim().length < 2) return [];
    const token = ensureMapboxToken();
    if (!token) return [];

    try {
      const proximityParam =
        proximity && proximity.length === 2
          ? `&proximity=${proximity[0]},${proximity[1]}`
          : '';

      const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
        query.trim()
      )}.json?country=IN&autocomplete=true&types=poi,address,neighborhood,locality,place,district${proximityParam}&limit=8&access_token=${encodeURIComponent(token)}`;

      const res = await fetch(url);
      if (!res.ok) {
        console.warn('Mapbox geocoding HTTP error:', res.status);
        return [];
      }

      const data = await res.json();
      if (!data.features || !Array.isArray(data.features)) return [];

      return data.features.map((feature: any) => ({
        id: feature.id,
        name: feature.place_name,
        shortName: feature.text,
        coordinates: feature.center as [number, number], // [lng, lat]
        placeType: feature.place_type?.[0],
      }));
    } catch (err) {
      console.error('Failed to query Mapbox autocomplete:', err);
      return [];
    }
  },

  /**
   * Reverse Geocode: Convert GPS coordinates [lng, lat] into readable street/place address.
   */
  async reverseGeocode(coordinates: [number, number]): Promise<string> {
    const [lng, lat] = coordinates;
    const token = ensureMapboxToken();
    if (!token) return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    try {
      const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?types=address,poi,neighborhood,locality,place&limit=1&access_token=${encodeURIComponent(token)}`;

      const res = await fetch(url);
      if (!res.ok) return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;

      const data = await res.json();
      if (data.features && data.features.length > 0) {
        return data.features[0].place_name;
      }
      return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    } catch (err) {
      console.error('Failed reverse geocoding:', err);
      return `${coordinates[1].toFixed(4)}, ${coordinates[0].toFixed(4)}`;
    }
  },

  /**
   * Reverse Geocode with parsed city / locality details.
   */
  async reverseGeocodeDetails(coordinates: [number, number]): Promise<ReverseGeocodeResult> {
    const [lng, lat] = coordinates;
    const token = ensureMapboxToken();
    if (!token) {
      return {
        formattedAddress: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        shortAddress: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        cityOrArea: 'Current Location',
      };
    }
    try {
      const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?types=poi,address,neighborhood,locality,place,district,region&limit=1&access_token=${encodeURIComponent(token)}`;
      const res = await fetch(url);
      if (!res.ok) {
        return {
          formattedAddress: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          shortAddress: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          cityOrArea: 'Current Location',
        };
      }
      const data = await res.json();
      if (data.features && data.features.length > 0) {
        const feature = data.features[0];
        const formattedAddress: string = feature.place_name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        const shortAddress: string = feature.text || formattedAddress.split(',')[0];

        // Find city or locality or district from context or feature
        const placeCtx = feature.context?.find(
          (c: any) =>
            c.id.startsWith('place') ||
            c.id.startsWith('locality') ||
            c.id.startsWith('district')
        );
        const regionCtx = feature.context?.find((c: any) => c.id.startsWith('region'));
        const city = placeCtx?.text || (feature.place_type?.includes('place') ? feature.text : '');
        const region = regionCtx?.text || '';
        const cityOrArea = city && region ? `${city}, ${region}` : (city || region || shortAddress || 'Current Location');

        return { formattedAddress, shortAddress, cityOrArea };
      }
      return {
        formattedAddress: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        shortAddress: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        cityOrArea: 'Current Location',
      };
    } catch (err) {
      console.error('Failed reverse geocoding details:', err);
      return {
        formattedAddress: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        shortAddress: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        cityOrArea: 'Current Location',
      };
    }
  },

  /**
   * Turn-by-Turn Driving Directions & Road Navigation Polyline.
   * Returns exact road geometry for Leaflet Polyline plus driving distance & time.
   */
  async getDrivingDirections(
    start: [number, number], // [lng, lat]
    end: [number, number] // [lng, lat]
  ): Promise<RouteDirections | null> {
    const token = ensureMapboxToken();
    if (!token) return null;
    try {
      const coordinatesString = `${start[0]},${start[1]};${end[0]},${end[1]}`;
      const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${coordinatesString}?geometries=geojson&overview=full&steps=false&access_token=${encodeURIComponent(token)}`;

      const res = await fetch(url);
      if (!res.ok) {
        console.warn('Mapbox directions HTTP error:', res.status);
        return null;
      }

      const data = await res.json();
      if (!data.routes || data.routes.length === 0) return null;

      const primaryRoute = data.routes[0];
      const distanceMeters = primaryRoute.distance || 0;
      const durationSeconds = primaryRoute.duration || 0;

      // Mapbox GeoJSON coordinates are [lng, lat]. Leaflet Polyline requires [lat, lng].
      const polylinePoints: [number, number][] = primaryRoute.geometry.coordinates.map(
        (c: [number, number]) => [c[1], c[0]]
      );

      return {
        polylinePoints,
        distanceKm: Number((distanceMeters / 1000).toFixed(1)),
        durationMinutes: Math.max(2, Math.round(durationSeconds / 60)),
      };
    } catch (err) {
      console.error('Failed to get Mapbox driving directions:', err);
      return null;
    }
  },
};
