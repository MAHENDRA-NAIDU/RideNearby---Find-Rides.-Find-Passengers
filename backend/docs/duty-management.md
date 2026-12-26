# Duty Management

## Overview

Duty management controls when a driver is actively broadcasting their location and is discoverable by passengers.

When a driver is **ON_DUTY**, they are:
- Visible to passengers waiting in their selected town.
- Expected to begin sharing live GPS location (implemented in Milestone 5).
- Assigned to a specific route and direction.

When a driver is **OFF_DUTY**, they:
- Do not appear on the passenger map.
- Are not broadcasting location.

---

## Duty Lifecycle

```
Driver registers → PENDING (cannot start duty)
Admin verifies → VERIFIED (can start duty)

OFF_DUTY ──[start duty]──► ON_DUTY
ON_DUTY  ──[end duty]───► OFF_DUTY
```

---

## Preconditions for Starting Duty

All of the following must be true before `POST /api/v1/drivers/duty/start` succeeds:

| # | Condition                                | Error if not met                                   |
|---|------------------------------------------|----------------------------------------------------|
| 1 | Driver profile exists                    | `404` — Register as a driver first                 |
| 2 | `verificationStatus = VERIFIED`          | `403` — Pending admin approval                     |
| 3 | `dutyStatus = OFF_DUTY`                  | `409` — Already on duty                            |
| 4 | A route has been selected                | `403` — Please select a route                      |
| 5 | Selected route is still active           | `403` — Route is no longer active                  |
| 6 | Specified vehicle belongs to driver      | `403` — Vehicle does not belong to you             |
| 7 | Vehicle `verificationStatus = VERIFIED`  | `403` — Vehicle is not verified                    |
| 8 | Vehicle `isActive = true`                | `403` — Vehicle is inactive                        |

---

## Duty Endpoints

All duty endpoints require:
- `Authorization: Bearer <access_token>`
- Verified phone number

---

### `POST /api/v1/drivers/duty/start`

Start duty.

**Request Body**
```json
{
  "vehicleId": "64f9b5e3c2a1b2c3d4e5f6d0"
}
```

**Response**
```json
{
  "code": 200,
  "message": "Duty started successfully",
  "data": {
    "dutyState": {
      "driverId": "64f9b5e3c2a1b2c3d4e5f6c9",
      "dutyStatus": "ON_DUTY",
      "selectedRouteId": "64f9b5e3c2a1b2c3d4e5f6b8",
      "selectedDirection": "OUTBOUND",
      "activeVehicleId": "64f9b5e3c2a1b2c3d4e5f6d0",
      "dutyStartedAt": "2026-11-03T14:30:00.000Z"
    }
  }
}
```

---

### `POST /api/v1/drivers/duty/end`

End duty.

No request body required.

**Response**
```json
{
  "code": 200,
  "message": "Duty ended successfully",
  "data": {
    "dutyState": {
      "driverId": "64f9b5e3c2a1b2c3d4e5f6c9",
      "dutyStatus": "OFF_DUTY",
      "selectedRouteId": "64f9b5e3c2a1b2c3d4e5f6b8",
      "selectedDirection": "OUTBOUND",
      "activeVehicleId": null,
      "dutyStartedAt": null
    }
  }
}
```

---

### `GET /api/v1/drivers/duty/status`

Get the current duty status without making a state change.

---

## Route Selection

Route selection determines which route the driver will appear on during duty.

### `POST /api/v1/drivers/route/select`

**Request Body**
```json
{
  "routeId": "64f9b5e3c2a1b2c3d4e5f6b8",
  "direction": "OUTBOUND"
}
```

**Direction Values**

| Value      | Meaning                              |
|------------|--------------------------------------|
| `OUTBOUND` | Travelling away from the town center |
| `INBOUND`  | Returning towards the town center    |
| `ROUND`    | Circular route (both directions)     |

**Rules**
- Route must exist and be active.
- Direction must be listed in the route's `directions` array.
- Cannot change route while `dutyStatus = ON_DUTY`. End duty first.

---

### `GET /api/v1/drivers/route/current`

Returns the currently selected route ID and direction.

---

## State Transitions

```
          ┌─────────────────────────────────────────┐
          │                                         │
          ▼                                         │
     [OFF_DUTY]                                     │
          │                                         │
          │  POST /api/v1/drivers/duty/start        │
          │  (all preconditions pass)               │
          │                                         │
          ▼                                         │
      [ON_DUTY]                                     │
          │                                         │
          │  POST /api/v1/drivers/duty/end          │
          └─────────────────────────────────────────┘
```

**Invalid transitions that return errors:**
- `ON_DUTY → ON_DUTY` (start while already started) → `409 CONFLICT`
- `OFF_DUTY → OFF_DUTY` (end while already ended) → `409 CONFLICT`

---

## What Happens in Milestone 5

When duty starts in Milestone 5 (Real-Time Location):
- The driver's app will begin sending GPS pings via Socket.IO.
- VehicleLocation documents will be created/updated with the driver's live position.
- Passengers will see the vehicle moving on the map.

When duty ends:
- The driver's location becomes stale and is removed from the live map.
- The VehicleLocation record is marked as no longer live.

> The duty start/end API is designed to be the single source of truth for live-map eligibility. Milestone 5 will wire into this state.

---

## Security Notes

- The `vehicleId` in `duty/start` is always cross-checked against the authenticated driver's profile.
- A driver **cannot specify another driver's vehicle** to start duty.
- The `driverId` is always **derived from the authenticated JWT**, never from the request body.
- Admin cannot be tricked into starting/ending duty on behalf of a driver (admin has no duty endpoints).

