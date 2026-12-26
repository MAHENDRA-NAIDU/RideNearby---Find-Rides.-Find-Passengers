# Live Vehicle Location Tracking APIs

## Overview

RideNearby provides real-time GPS location tracking for local transit vehicles (primarily auto-rickshaws, taxis, and minibuses).

Drivers transmit GPS updates periodically while on duty, and passengers can discover nearby or town-wide active vehicles on a live map without sharing their own location.

---

## GPS Update Strategy & Mobile Integration

### Recommended Mobile Behavior (Driver Android / React Native)
- **Transmission Interval:** Every 5–8 seconds while `dutyStatus = ON_DUTY`.
- **Throttling:** Max 1 request per second per driver (enforced by backend rate limiting).
- **Offline / Network Drops:**
  - Store recent pings in a local memory buffer (up to 5 pings).
  - When reconnected, discard pings older than `locationUpdateMaxAgeMinutes` (5 minutes) to avoid sending stale historical data.
  - Do not hammer the server with bursts of old pings upon reconnection.
- **Battery Optimization:**
  - If the device enters background or battery saver mode, GPS accuracy may decrease.
  - The backend tolerates jitter, minor clock skew (±60 seconds), and dropped packets.

---

## Location Freshness Classification

Every vehicle's location is classified dynamically into one of three states:

| Status | Definition | Visibility to Passengers |
|---|---|---|
| **`FRESH`** | `isOnline === true` and GPS update was received within `LOCATION_FRESHNESS_MINUTES` (default: 2 minutes). | **Visible** on live map and discovery APIs. |
| **`STALE`** | `isOnline === true` and last GPS ping is older than 2 minutes but within `STALE_LOCATION_MINUTES` (default: 10 minutes). | **Hidden** from live map. Never displayed as live. |
| **`OFFLINE`** | Driver ended duty (`OFF_DUTY`), or last GPS ping is older than 10 minutes. | **Excluded** completely from public discovery. |

---

## API Endpoints

### 1. Driver Location Update

#### `POST /api/v1/locations/update`

Transmits the driver's current GPS location while on duty.

**Authorization:** Bearer token (`DRIVER` role, verified phone).

**Preconditions:**
1. Driver must be `VERIFIED` by an admin.
2. Driver must be `ON_DUTY`.
3. `vehicleId` must match the vehicle assigned to the active duty session.
4. Coordinates must fall within the town operating boundary (if geofence is defined).
5. Timestamp must not be in the future (allowing ±60s clock skew) or older than 5 minutes.

**Request Body:**
```json
{
  "vehicleId": "64f9b5e3c2a1b2c3d4e5f6a7",
  "coordinates": [74.7421, 13.3409],
  "heading": 90,
  "speed": 25,
  "recordedAt": "2026-11-03T14:30:00.000Z"
}
```

*Note: `coordinates` is strictly `[longitude, latitude]`. `heading` (0–360), `speed` (km/h), and `recordedAt` are optional.*

**Response (200 OK):**
```json
{
  "code": 200,
  "message": "Location updated successfully",
  "data": {
    "location": {
      "id": "672782910fae1b2c3d4e5f99",
      "vehicleId": "64f9b5e3c2a1b2c3d4e5f6a7",
      "driverId": "64f9b5e3c2a1b2c3d4e5f6b8",
      "townId": "64f9b5e3c2a1b2c3d4e5f6c9",
      "location": {
        "type": "Point",
        "coordinates": [74.7421, 13.3409]
      },
      "heading": 90,
      "speed": 25,
      "recordedAt": "2026-11-03T14:30:00.000Z",
      "isOnline": true,
      "isFresh": true,
      "locationStatus": "FRESH"
    }
  }
}
```

---

### 2. Town-Wide Vehicle Discovery

#### `GET /api/v1/locations/town/:townId`

Returns all active, fresh vehicles currently on duty in a town.

**Authorization:** None (Public).

Allows passengers to browse town vehicle activity without granting device GPS permissions.

**Query Parameters:**
- `limit` (optional): Maximum number of vehicles to return (default: 50, max: 100).

**Response (200 OK):**
```json
{
  "code": 200,
  "message": "Active vehicles retrieved successfully",
  "data": {
    "vehicles": [
      {
        "vehicleId": "64f9b5e3c2a1b2c3d4e5f6a7",
        "vehicleType": "AUTO_RICKSHAW",
        "registrationNumber": "KA20AB1111",
        "capacity": 3,
        "routeName": "Service Bus Stand to Malpe",
        "routeId": "64f9b5e3c2a1b2c3d4e5f601",
        "direction": "OUTBOUND",
        "location": {
          "type": "Point",
          "coordinates": [74.7421, 13.3409]
        },
        "heading": 90,
        "speed": 25,
        "recordedAt": "2026-11-03T14:30:00.000Z",
        "locationStatus": "FRESH"
      }
    ],
    "total": 1
  }
}
```

*Privacy Guarantee: Driver names, phone numbers, and user IDs are strictly excluded from public responses.*

---

### 3. Nearby Vehicle Discovery

#### `GET /api/v1/locations/nearby`

Finds active, fresh vehicles within a specified radius from the passenger's current coordinates.

**Authorization:** None (Public).

**Query Parameters:**
- `townId` (required): 24-character Town ObjectId.
- `lng` (required): Longitude (-180 to 180).
- `lat` (required): Latitude (-90 to 90).
- `radius` (optional): Search radius in meters (min: 100m, max: 25,000m, default: 5,000m).
- `limit` (optional): Max results (default: 50).

**Response (200 OK):** Same shape as town-wide discovery above.

---

### 4. Single Vehicle Location Status

#### `GET /api/v1/locations/vehicle/:vehicleId`

Checks the tracked location and freshness state of a specific vehicle.

**Response (200 OK):**
```json
{
  "code": 200,
  "message": "Vehicle location retrieved",
  "data": {
    "location": {
      "vehicleId": "64f9b5e3c2a1b2c3d4e5f6a7",
      "location": { "type": "Point", "coordinates": [74.7421, 13.3409] },
      "heading": 90,
      "speed": 25,
      "recordedAt": "2026-11-03T14:30:00.000Z",
      "isOnline": true,
      "isFresh": true,
      "locationStatus": "FRESH"
    }
  }
}
```

---

## Error Codes

| HTTP Status | Error Message Pattern | Cause |
|---|---|---|
| `400` | `VALIDATION_ERROR: GPS coordinates fall outside the operating boundary...` | Coordinate is outside town geofence Polygon |
| `400` | `VALIDATION_ERROR: GPS timestamp cannot be in the future` | Client clock is ahead by >60 seconds |
| `400` | `VALIDATION_ERROR: GPS update is outdated...` | Client attempted to submit GPS ping older than 5 minutes |
| `401` | `UNAUTHORIZED: Authentication required` | Missing or invalid Bearer JWT |
| `403` | `FORBIDDEN: You must be ON_DUTY to update live location` | Driver duty status is `OFF_DUTY` |
| `403` | `FORBIDDEN: Vehicle is not the vehicle assigned to your active duty session` | Mismatched vehicle ID |
| `429` | `Too many location updates. Please throttle GPS updates.` | Client exceeds rate limit (>60 updates/minute) |

