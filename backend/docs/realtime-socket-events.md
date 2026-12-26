# Real-Time Socket.IO Integration & Event Specification

## Overview

RideNearby uses Socket.IO atop its Express HTTP server to deliver real-time bi-directional events between:
1. **On-duty drivers** transmitting live GPS coordinates.
2. **Passengers** browsing live vehicles in their town and placing temporary waiting pins.
3. **The Relevance Engine** alerting matching drivers along relevant routes in real-time.

All real-time events are backed by actual MongoDB operations. A WebSocket event is only broadcast after the database update succeeds.

---

## 1. Socket Connection & Authentication

### Connection URL
`ws://<backend_host>:<port>` or `http://<backend_host>:<port>` (with WebSocket transport fallback).

### Handshake Authentication
Every WebSocket connection must provide a valid JWT access token in the handshake:

```javascript
// Client initialization (JavaScript / React / React Native)
import { io } from 'socket.io-client';

const socket = io('https://api.ridenearby.com', {
  auth: {
    token: accessToken // JWT Bearer token
  },
  transports: ['websocket'],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
});
```

*Alternatively, the token may be sent in the `Authorization: Bearer <token>` handshake header.*

### Handshake Authorization Rules
The server executes `io.use()` middleware on every connection:
1. Verifies JWT signature and expiry using `config.jwtSecret`.
2. Verifies user exists in MongoDB and `isActive === true`.
3. Rejects invalid, expired, revoked, or deactivated tokens with a connection error.
4. Attaches authenticated user identity (`id`, `name`, `phoneNumber`, `role`, `isPhoneVerified`).
5. If the user has an associated `Driver` profile, automatically joins the socket to their private alert room: `driver:<driverId>`.

---

## 2. Authorized Room Architecture

To prevent broadcast flooding and isolate towns, connections are partitioned into two room categories:

| Room Name | Scope | Description | Access Rules |
|---|---|---|---|
| **`town:<townId>`** | Public per town | Receives live vehicle movements (`location:updated`), pin creations (`pin:created`), cancellations (`pin:cancelled`), and vehicle offline notices (`vehicle:offline`). | Any authenticated user. Joining requires emitting `town:join` with an active, existing `townId`. |
| **`driver:<driverId>`** | Private per driver | Receives route-aware waiting passenger alerts (`driver:alert`). | **Strictly private.** Automatically joined only by the authenticated owner of the driver profile. Client cannot join arbitrary driver rooms. |

---

## 3. Client-to-Server (Inbound) Events

### `town:join`
Subscribes the socket to a town room to receive map updates.

- **Payload:** `{ townId: string }`
- **Acknowledgement Callback:**
  ```javascript
  socket.emit('town:join', { townId: '64f9b5e3c2a1b2c3d4e5f6a7' }, (response) => {
    if (response.success) {
      console.log('Joined town:', response.townId);
    } else {
      console.error('Failed to join town:', response.error);
    }
  });
  ```

### `town:leave`
Unsubscribes from a town room.

- **Payload:** `{ townId: string }`

### `location:update`
Emitted by an on-duty driver to transmit live GPS coordinates.

- **Permissions:** Authenticated driver, `dutyStatus = ON_DUTY`, assigned vehicle.
- **Payload:**
  ```json
  {
    "vehicleId": "64f9b5e3c2a1b2c3d4e5f6a7",
    "coordinates": [74.7421, 13.3409],
    "heading": 90,
    "speed": 25,
    "recordedAt": "2026-11-03T15:00:00.000Z"
  }
  ```
- **Server Action:**
  1. Validates schema and GPS ranges.
  2. Verifies driver is ON_DUTY and owns the vehicle.
  3. Verifies geofence inside town boundary.
  4. Saves to MongoDB via `LocationService.updateLocation()`.
  5. Broadcasts `location:updated` to `town:<townId>`.
  6. Acknowledges sender with `{ success: true, location }`.

### `pin:create`
Emitted by a passenger to place a temporary waiting pin.

- **Permissions:** Authenticated user with verified phone. Max 1 active pin.
- **Payload:**
  ```json
  {
    "townId": "64f9b5e3c2a1b2c3d4e5f6a7",
    "coordinates": [74.7421, 13.3409]
  }
  ```
- **Server Action:**
  1. Checks passenger has no existing active pin.
  2. Saves pin with 15-minute TTL via `PinService.createPin()`.
  3. Broadcasts `pin:created` to `town:<townId>`.
  4. Identifies eligible drivers and emits `driver:alert` to `driver:<driverId>`.
  5. Acknowledges sender with `{ success: true, pin }`.

### `pin:cancel`
Emitted by a passenger to cancel their active waiting pin.

- **Payload:** `{ pinId: "67278500fae1b2c3d4e5f888" }`
- **Server Action:**
  1. Verifies caller is the owner of the pin.
  2. Updates status to `CANCELLED` in MongoDB.
  3. Broadcasts `pin:cancelled` to `town:<townId>`.
  4. Acknowledges sender with `{ success: true, pin }`.

---

## 4. Server-to-Client (Outbound Broadcast) Events

### `location:updated`
Broadcast to `town:<townId>` whenever an on-duty driver transmits a fresh location.

- **Payload:**
  ```json
  {
    "vehicleId": "64f9b5e3c2a1b2c3d4e5f6a7",
    "vehicleType": "AUTO_RICKSHAW",
    "registrationNumber": "KA20RT1111",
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
    "recordedAt": "2026-11-03T15:00:00.000Z",
    "locationStatus": "FRESH"
  }
  ```
- **Privacy:** Contains zero personal driver information. Phone numbers and user IDs are excluded.

### `vehicle:offline`
Broadcast to `town:<townId>` when a driver ends duty or disconnects.

- **Payload:**
  ```json
  {
    "townId": "64f9b5e3c2a1b2c3d4e5f6a7",
    "vehicleId": "64f9b5e3c2a1b2c3d4e5f6a7"
  }
  ```

### `pin:created`
Broadcast to `town:<townId>` when a passenger places a waiting pin.

- **Payload:**
  ```json
  {
    "id": "67278500fae1b2c3d4e5f888",
    "townId": "64f9b5e3c2a1b2c3d4e5f6a7",
    "location": {
      "type": "Point",
      "coordinates": [74.7421, 13.3409]
    },
    "status": "ACTIVE",
    "expiresAt": "2026-11-03T15:15:00.000Z",
    "remainingSeconds": 900
  }
  ```
- **Privacy:** Contains zero passenger personal information (no phone number, no name).

### `pin:cancelled`
Broadcast to `town:<townId>` when a passenger cancels their pin.

- **Payload:**
  ```json
  {
    "pinId": "67278500fae1b2c3d4e5f888",
    "townId": "64f9b5e3c2a1b2c3d4e5f6a7"
  }
  ```

### `driver:alert`
Emitted **only** to matching drivers' private rooms (`driver:<driverId>`).

- **Targeting Criteria:**
  - Driver must be `ON_DUTY` and `VERIFIED`.
  - Vehicle must be `VERIFIED` and active.
  - Driver must be in the same town.
  - Driver's live GPS location must be `FRESH` (<= 2 minutes).
  - Distance to waiting pin must be within threshold (<= 3,000 meters).
  - Deduplication prevents repeating the same alert to the same driver.
- **Payload:**
  ```json
  {
    "pinId": "67278500fae1b2c3d4e5f888",
    "townId": "64f9b5e3c2a1b2c3d4e5f6a7",
    "location": {
      "type": "Point",
      "coordinates": [74.7421, 13.3409]
    },
    "distanceMeters": 420,
    "expiresAt": "2026-11-03T15:15:00.000Z",
    "remainingSeconds": 900
  }
  ```

---

## 5. Client Disconnect, Reconnection & State Recovery

Real-world wireless connections will drop intermittently. The recovery protocol ensures zero state drift:

```
[Network Drop]
      │
      ▼
Socket.IO auto-reconnects with exponential backoff (1s - 5s)
      │
      ▼
Handshake re-authenticates JWT token (rejects if expired/deactivated)
      │
      ▼
Client re-emits `town:join` to rejoin current town room
      │
      ▼
Client fetches authoritative state from REST APIs:
  • GET /api/v1/locations/town/:townId  (Active live vehicles)
  • GET /api/v1/pins/nearby             (Active waiting pins)
  • GET /api/v1/pins/me                 (Passenger's own pin, if any)
```

**Rule:** Sockets provide live delta notifications; REST APIs provide the authoritative baseline snapshot upon startup or recovery.

