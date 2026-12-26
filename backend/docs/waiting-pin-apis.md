# Passenger Waiting Pin APIs

## Overview

A **Waiting Pin** is a temporary, non-booking location signal placed by a passenger on the map.

- It informs participating drivers travelling along nearby routes that a passenger is waiting.
- It is **NOT** a ride booking or guaranteed pickup request.
- It automatically expires after a configurable lifetime (default: 15 minutes).
- A passenger may have at most **ONE active waiting pin** at any time.

---

## Waiting Pin Lifecycle

```
[Passenger Placed Pin] ──► STATUS: ACTIVE (expiresAt: now + 15 min)
         │
         ├──► [Passenger Cancels Pin] ──► STATUS: CANCELLED
         │
         └──► [Time Exceeds 15 min]  ──► STATUS: EXPIRED (excluded from matching)
```

---

## API Endpoints

All waiting pin endpoints require an authenticated user with a verified phone number (`Authorization: Bearer <token>`).

---

### 1. Place a Waiting Pin

#### `POST /api/v1/pins`

Places a new waiting pin for the calling passenger.

**Preconditions:**
1. Passenger must not already have an active pin (returns `409 CONFLICT` if active pin exists).
2. Town must exist and be active.
3. Coordinates must fall within the town's operating boundary.

**Request Body:**
```json
{
  "townId": "64f9b5e3c2a1b2c3d4e5f6a7",
  "coordinates": [74.7421, 13.3409]
}
```

**Response (201 Created):**
```json
{
  "code": 201,
  "message": "Waiting pin placed successfully",
  "data": {
    "pin": {
      "id": "67278500fae1b2c3d4e5f888",
      "passengerId": "64f9b5e3c2a1b2c3d4e5f6b8",
      "townId": "64f9b5e3c2a1b2c3d4e5f6a7",
      "location": {
        "type": "Point",
        "coordinates": [74.7421, 13.3409]
      },
      "status": "ACTIVE",
      "expiresAt": "2026-11-03T14:45:00.000Z",
      "remainingSeconds": 900,
      "createdAt": "2026-11-03T14:30:00.000Z"
    }
  }
}
```

---

### 2. View Own Active Pin

#### `GET /api/v1/pins/me`

Retrieves the calling passenger's current active waiting pin, including live remaining seconds.

**Response (200 OK):**
```json
{
  "code": 200,
  "message": "Active waiting pin retrieved",
  "data": {
    "pin": {
      "id": "67278500fae1b2c3d4e5f888",
      "townId": "64f9b5e3c2a1b2c3d4e5f6a7",
      "location": {
        "type": "Point",
        "coordinates": [74.7421, 13.3409]
      },
      "status": "ACTIVE",
      "expiresAt": "2026-11-03T14:45:00.000Z",
      "remainingSeconds": 640
    }
  }
}
```

*Returns `404 NOT_FOUND` if the passenger does not have an active waiting pin.*

---

### 3. Cancel a Waiting Pin

#### `DELETE /api/v1/pins/:pinId`

Cancels an active waiting pin.

**Ownership Guarantee:**
- A passenger can cancel **only their own** pin.
- Attempting to cancel another passenger's pin returns `403 FORBIDDEN`.

**Response (200 OK):**
```json
{
  "code": 200,
  "message": "Waiting pin cancelled successfully",
  "data": {
    "pin": {
      "id": "67278500fae1b2c3d4e5f888",
      "status": "CANCELLED"
    }
  }
}
```

---

### 4. Discover Waiting Demand (For Drivers)

#### `GET /api/v1/pins/nearby`

Allows drivers to discover active waiting pins along their route corridor.

**Query Parameters:**
- `townId` (required): 24-character Town ObjectId.
- `lng` (optional): Longitude for proximity radius search.
- `lat` (optional): Latitude for proximity radius search.
- `radius` (optional): Search radius in meters (default: 3,000m, max: 10,000m).

**Response (200 OK):**
```json
{
  "code": 200,
  "message": "Waiting pins retrieved successfully",
  "data": {
    "pins": [
      {
        "id": "67278500fae1b2c3d4e5f888",
        "townId": "64f9b5e3c2a1b2c3d4e5f6a7",
        "location": {
          "type": "Point",
          "coordinates": [74.7421, 13.3409]
        },
        "status": "ACTIVE",
        "expiresAt": "2026-11-03T14:45:00.000Z",
        "remainingSeconds": 640,
        "createdAt": "2026-11-03T14:30:00.000Z"
      }
    ],
    "total": 1
  }
}
```

*Privacy Note: The passenger's ID, phone number, and name are NEVER exposed in this endpoint.*

---

## Error Codes

| HTTP Status | Error Message Pattern | Cause |
|---|---|---|
| `400` | `VALIDATION_ERROR: Pin coordinates fall outside the operating boundary...` | Coordinate is outside town geofence Polygon |
| `401` | `UNAUTHORIZED: Authentication required` | Missing or invalid Bearer JWT |
| `403` | `FORBIDDEN: You can only cancel your own waiting pin` | Caller is not the pin owner |
| `404` | `NOT_FOUND: Waiting pin not found` | Invalid pin ID |
| `409` | `CONFLICT: You already have an active waiting pin...` | Passenger attempted to place a 2nd active pin |
| `429` | `Too many waiting pin requests...` | Rate limit exceeded (>10 pin requests per 10 mins) |

