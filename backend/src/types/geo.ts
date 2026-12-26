export interface IGeoPoint {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
}

export interface IGeoLineString {
  type: 'LineString';
  coordinates: [number, number][]; // [[longitude, latitude], ...]
}

export interface IGeoPolygon {
  type: 'Polygon';
  coordinates: [number, number][][]; // [[[longitude, latitude], ...]]
}

export interface IGeoMultiPolygon {
  type: 'MultiPolygon';
  coordinates: [number, number][][][];
}

export type IGeoBoundary = IGeoPolygon | IGeoMultiPolygon;

/**
 * Validates longitude (-180 to 180) and latitude (-90 to 90).
 */
export function isValidPointCoordinates(coords: [number, number]): boolean {
  if (!Array.isArray(coords) || coords.length !== 2) return false;
  const [lng, lat] = coords;
  return (
    typeof lng === 'number' &&
    typeof lat === 'number' &&
    !isNaN(lng) &&
    !isNaN(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

/**
 * Normalizes phone numbers (removes spaces, hyphens, prefixes Indian standard if 10-digit).
 */
export function normalizePhoneNumber(rawPhone: string): string {
  if (!rawPhone) return '';
  const cleaned = rawPhone.replace(/[\s\-()]/g, '');
  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  return cleaned;
}

/**
 * Normalizes vehicle registration number (e.g. "ka 20 ab 1234" -> "KA20AB1234").
 */
export function normalizeRegistrationNumber(rawReg: string): string {
  if (!rawReg) return '';
  return rawReg.replace(/[\s\-]/g, '').toUpperCase();
}

/**
 * Ray-casting algorithm for testing whether a 2D point [lng, lat] is inside a polygon ring [[lng, lat], ...].
 */
export function isPointInPolygonRing(point: [number, number], ring: [number, number][]): boolean {
  if (!Array.isArray(ring) || ring.length < 3) return false;
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Checks if a given point [longitude, latitude] falls inside a town's GeoJSON boundary.
 * Returns true if no boundary is defined (unrestricted town area).
 */
export function isPointInBoundary(point: [number, number], boundary?: IGeoBoundary | null): boolean {
  if (!boundary || !boundary.coordinates) return true;

  if (boundary.type === 'Polygon') {
    const rings = boundary.coordinates as [number, number][][];
    if (!rings || rings.length === 0) return true;
    // Must be inside outer ring
    if (!isPointInPolygonRing(point, rings[0])) return false;
    // Must be outside all interior holes
    for (let h = 1; h < rings.length; h++) {
      if (isPointInPolygonRing(point, rings[h])) return false;
    }
    return true;
  } else if (boundary.type === 'MultiPolygon') {
    const polygons = boundary.coordinates as [number, number][][][];
    if (!polygons || polygons.length === 0) return true;
    for (const poly of polygons) {
      if (poly.length > 0 && isPointInPolygonRing(point, poly[0])) {
        let inHole = false;
        for (let h = 1; h < poly.length; h++) {
          if (isPointInPolygonRing(point, poly[h])) {
            inHole = true;
            break;
          }
        }
        if (!inHole) return true;
      }
    }
    return false;
  }

  return true;
}

/**
 * Great-circle distance between two [longitude, latitude] coordinates in meters (Haversine formula).
 */
export function calculateDistanceMeters(coord1: [number, number], coord2: [number, number]): number {
  const [lng1, lat1] = coord1;
  const [lng2, lat2] = coord2;
  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lng2 - lng1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}


