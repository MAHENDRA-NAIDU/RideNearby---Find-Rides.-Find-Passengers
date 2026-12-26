# Driver & Passenger Relevance Matching

## Overview

RideNearby is designed to connect waiting passengers with nearby drivers without automatic dispatch, algorithmic ride assignment, or forced booking.

Instead, the **Relevance Matching Engine** evaluates active transport supply against waiting passenger signals to identify which drivers are relevant to which passengers.

---

## Relevance Matching Criteria

When evaluating whether a driver is relevant to a passenger's waiting pin:

```
[Waiting Pin] ─── (Proximity <= 3000m) ───► [Live Vehicle Location]
      │                                                │
      ▼                                                ▼
  Same Town?                                   Is Vehicle FRESH? (<= 2m)
      │                                                │
      ▼                                                ▼
Is Pin ACTIVE?                                 Is Driver ON_DUTY?
      │                                                │
      ▼                                                ▼
Is Pin NOT Expired?                            Is Driver VERIFIED?
                                                       │
                                                       ▼
                                               Is Vehicle VERIFIED?
```

### Matching Pipeline Rules:
1. **Town Alignment:** Driver and passenger pin must be operating in the exact same `townId`.
2. **Proximity Threshold:** Distance between vehicle and waiting pin must be within `MATCHING_MAX_DISTANCE_METERS` (default: 3,000 meters / 3 km).
3. **Driver Status:**
   - `verificationStatus === 'VERIFIED'`
   - `dutyStatus === 'ON_DUTY'`
   - `activeVehicleId === vehicleLocation.vehicleId`
4. **Vehicle Status:**
   - `verificationStatus === 'VERIFIED'`
   - `isActive === true`
5. **Location Freshness:**
   - Vehicle location must be **`FRESH`** (updated within `LOCATION_FRESHNESS_MINUTES`, default 2 mins).
   - `isOnline === true`.
   - Stale or offline vehicle locations are strictly excluded.
6. **No Algorithmic Lock-in:** Multiple relevant drivers may match a single waiting pin. No driver is reserved or assigned.

---

## Matching Endpoint

### `GET /api/v1/pins/:pinId/matches`

Finds all relevant on-duty drivers traveling within proximity to a waiting pin.

**Authorization:** Bearer token (Passenger or Driver).

**Response (200 OK):**
```json
{
  "code": 200,
  "message": "Relevant drivers retrieved",
  "data": {
    "matches": [
      {
        "driverId": "64f9b5e3c2a1b2c3d4e5f6b8",
        "vehicleId": "64f9b5e3c2a1b2c3d4e5f6a7",
        "vehicleType": "AUTO_RICKSHAW",
        "registrationNumber": "KA20AB7777",
        "capacity": 3,
        "routeName": "City Bus Stand to Tiger Circle",
        "routeId": "64f9b5e3c2a1b2c3d4e5f601",
        "direction": "OUTBOUND",
        "distanceMeters": 420,
        "location": {
          "type": "Point",
          "coordinates": [74.7430, 13.3415]
        },
        "lastUpdatedAt": "2026-11-03T14:30:15.000Z"
      }
    ],
    "total": 1
  }
}
```

*Results are sorted in ascending order of proximity (`distanceMeters`).*

---

## Privacy & Security Guarantees

- **No Personal Identifiers:** Passenger name and phone number are not shared with matching drivers.
- **No Driver Account Details:** Driver personal phone numbers or user IDs are never returned in match payloads.
- **Ephemeral State:** When a passenger cancels their pin or it reaches expiry, all matches cease to exist.

