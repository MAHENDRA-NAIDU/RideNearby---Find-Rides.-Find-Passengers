# RideNearby — Frontend API Integration Contract

> **Platform Tagline:** Find Rides. Find Passengers.  
> **Document Purpose:** Complete, unambiguous contract specifying every backend endpoint, request shape, response schema, error format, and real-time Socket.IO event utilized by the RideNearby passenger website and admin dashboard.

---

## 1. Backend Server & Network Configuration

- **Default Backend Base URL:** `http://localhost:3000` (configurable via `VITE_API_BASE_URL` in `.env`)
- **API Version Prefix:** `/api/v1`
- **Socket.IO Endpoint:** `http://localhost:3000` (configurable via `VITE_SOCKET_URL` in `.env`)
- **CORS Allowlist:** In development, `http://localhost:5173` and `http://localhost:3000` are permitted. In production, exact domains must match `CORS_ORIGINS`.
- **Health Check Probe:** `GET /health` (Liveness) & `GET /health/ready` (Readiness with database status)

---

## 2. Authentication & Session Management

All authenticated endpoints accept a short-lived Bearer access token in the HTTP Authorization header:
```http
Authorization: Bearer <accessToken>
```

### 2.1 Request OTP
- **Endpoint:** `POST /api/v1/auth/otp/request`
- **Auth:** None (Public)
- **Rate Limit:** 10 requests / 10 minutes per IP
- **Request Body:**
```json
{
  "phoneNumber": "+919876543210"
}
```
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "OTP has been sent to your phone number."
}
```
- **Error Responses:**
  - `400 Bad Request`: `{ "success": false, "error": "Phone number must have at least 10 digits" }`
  - `429 Too Many Requests`: `{ "success": false, "error": "Too many OTP requests from this IP. Please try again later." }`

### 2.2 Verify OTP (Login / Register)
- **Endpoint:** `POST /api/v1/auth/otp/verify`
- **Auth:** None (Public)
- **Rate Limit:** 15 attempts / 5 minutes per IP
- **Request Body:**
```json
{
  "phoneNumber": "+919876543210",
  "otp": "123456",
  "name": "Suresh Kumar"
}
```
*(Note: `name` is optional for existing users and used upon initial registration).*
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Authentication successful",
  "data": {
    "user": {
      "id": "6724fa2b4f1b2c3d4e5f6a70",
      "name": "Suresh Kumar",
      "phoneNumber": "+919876543210",
      "role": "PASSENGER",
      "isPhoneVerified": true
    },
    "tokens": {
      "accessToken": "eyJhbGciOiJIUzI1NiIsIn...",
      "refreshToken": "4a7f8b9c0d1e2f3a...",
      "expiresIn": "1h"
    }
  }
}
```
- **Error Responses:**
  - `400 Bad Request`: `{ "success": false, "error": "Invalid OTP code" }`
  - `403 Forbidden`: `{ "success": false, "error": "User account is suspended or deactivated." }`

### 2.3 Rotate Refresh Token
- **Endpoint:** `POST /api/v1/auth/token/refresh`
- **Auth:** None
- **Rate Limit:** 30 requests / 15 minutes per IP
- **Request Body:**
```json
{
  "refreshToken": "4a7f8b9c0d1e2f3a..."
}
```
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsIn...",
    "refreshToken": "8b9c0d1e2f3a4a7f...",
    "expiresIn": "1h"
  }
}
```
- **Error Responses:**
  - `401 Unauthorized`: Expired or invalid token.
  - `403 Forbidden`: Token reuse detected (family revocation).

### 2.4 Logout
- **Endpoint:** `POST /api/v1/auth/logout`
- **Request Body:** `{ "refreshToken": "..." }`
- **Success Response (`200 OK`):** `{ "success": true, "message": "Successfully logged out." }`

### 2.5 Current Profile
- **Endpoint:** `GET /api/v1/me`
- **Auth:** Bearer Access Token
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "6724fa2b4f1b2c3d4e5f6a70",
      "name": "Suresh Kumar",
      "phoneNumber": "+919876543210",
      "role": "PASSENGER",
      "isPhoneVerified": true,
      "isActive": true
    }
  }
}
```

### 2.6 Update Current Profile
- **Endpoint:** `PATCH /api/v1/me`
- **Auth:** Bearer Access Token
- **Request Body:**
```json
{
  "name": "Suresh K. Rao"
}
```
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Profile updated successfully",
  "data": {
    "user": {
      "id": "6724fa2b4f1b2c3d4e5f6a70",
      "name": "Suresh K. Rao",
      "phoneNumber": "+919876543210",
      "role": "PASSENGER",
      "isPhoneVerified": true,
      "isActive": true
    }
  }
}
```
- **Error Responses:**
  - `400 Bad Request`: `{ "success": false, "error": "Name must be at least 2 characters" }`
  - `401 Unauthorized`: Missing or invalid token.

---

## 3. Towns & Transit Routes (Public)

Standard domain responses use `{ code, message, data }` format.

### 3.1 List Active Towns
- **Endpoint:** `GET /api/v1/towns`
- **Query Params:**
  - `q` (optional string): Search name query
  - `state` (optional string): Filter state (e.g. `Karnataka`)
  - `limit` (optional number, max 100, default 50)
- **Success Response (`200 OK`):**
```json
{
  "code": 200,
  "message": "Towns retrieved successfully",
  "data": {
    "towns": [
      {
        "id": "6ae9f76a61cb22b569b80103",
        "name": "Udupi",
        "state": "Karnataka",
        "country": "India",
        "center": {
          "type": "Point",
          "coordinates": [74.7421, 13.3409]
        },
        "hasBoundary": false,
        "isActive": true
      }
    ],
    "total": 1
  }
}
```

### 3.2 Get Town Details
- **Endpoint:** `GET /api/v1/towns/:townId`
- **Success Response (`200 OK`):**
```json
{
  "code": 200,
  "message": "Town details retrieved",
  "data": {
    "town": {
      "id": "6ae9f76a61cb22b569b80103",
      "name": "Udupi",
      "state": "Karnataka",
      "country": "India",
      "center": {
        "type": "Point",
        "coordinates": [74.7421, 13.3409]
      },
      "isActive": true
    }
  }
}
```

### 3.3 List Routes for a Town
- **Endpoint:** `GET /api/v1/towns/:townId/routes`
- **Success Response (`200 OK`):**
```json
{
  "code": 200,
  "message": "Town routes retrieved successfully",
  "data": {
    "routes": [
      {
        "id": "6ae9f76a61cb22b569b80104",
        "townId": "6ae9f76a61cb22b569b80103",
        "name": "City Bus Stand to Manipal Tiger Circle",
        "geometry": {
          "type": "LineString",
          "coordinates": [
            [74.7421, 13.3409],
            [74.7865, 13.3525]
          ]
        },
        "directions": ["OUTBOUND", "INBOUND"],
        "isActive": true
      }
    ]
  }
}
```

---

## 4. Live Vehicle Locations (Passenger Discovery)

### 4.1 Browse Vehicles in a Town
- **Endpoint:** `GET /api/v1/locations/town/:townId`
- **Query Params:** `limit` (optional number, default 50)
- **Success Response (`200 OK`):**
```json
{
  "code": 200,
  "message": "Active vehicles retrieved successfully",
  "data": {
    "vehicles": [
      {
        "vehicleId": "6724a1b2c3d4e5f6a7b8c9d0",
        "driverId": "6724a1b2c3d4e5f6a7b8c9d1",
        "vehicleType": "AUTO_RICKSHAW",
        "registrationNumber": "KA-20-EQ-4421",
        "currentLocation": {
          "type": "Point",
          "coordinates": [74.7455, 13.3425]
        },
        "heading": 90,
        "speed": 22.5,
        "isOnline": true,
        "updatedAt": "2026-11-06T15:30:00.000Z",
        "isFresh": true,
        "routeId": "6ae9f76a61cb22b569b80104",
        "direction": "OUTBOUND"
      }
    ],
    "total": 1
  }
}
```

### 4.2 Find Nearby Vehicles by Coordinate
- **Endpoint:** `GET /api/v1/locations/nearby`
- **Query Params:** `lng` (number), `lat` (number), `radius` (number in meters, max 20000, default 3000), `limit` (number, default 50)

---

## 5. Passenger Waiting Pins

All pin operations require `Authorization: Bearer <accessToken>`.

### 5.1 Place a Waiting Pin
- **Endpoint:** `POST /api/v1/pins`
- **Rate Limit:** 10 pins / 10 minutes per IP
- **Request Body:**
```json
{
  "townId": "6ae9f76a61cb22b569b80103",
  "coordinates": [74.7435, 13.3415]
}
```
- **Success Response (`201 Created`):**
```json
{
  "code": 201,
  "message": "Waiting pin placed successfully",
  "data": {
    "pin": {
      "id": "6724c9d0e1f2a3b4c5d6e7f8",
      "passengerId": "6724fa2b4f1b2c3d4e5f6a70",
      "townId": "6ae9f76a61cb22b569b80103",
      "location": {
        "type": "Point",
        "coordinates": [74.7435, 13.3415]
      },
      "status": "ACTIVE",
      "expiresAt": "2026-11-06T15:45:00.000Z",
      "remainingSeconds": 900,
      "createdAt": "2026-11-06T15:30:00.000Z"
    }
  }
}
```
- **Error Responses:**
  - `409 Conflict`: If passenger already has an active pin (`CONFLICT: You already have an active waiting pin...`).

### 5.2 Get Passenger's Active Pin
- **Endpoint:** `GET /api/v1/pins/me`
- **Success Response (`200 OK`):** Returns active pin DTO if present.
- **Error Response (`404 Not Found`):** When passenger has no active pin.

### 5.3 Cancel Waiting Pin
- **Endpoint:** `DELETE /api/v1/pins/:pinId`
- **Success Response (`200 OK`):**
```json
{
  "code": 200,
  "message": "Waiting pin cancelled successfully",
  "data": {
    "pin": {
      "id": "6724c9d0e1f2a3b4c5d6e7f8",
      "status": "CANCELLED"
    }
  }
}
```

### 5.4 Nearby Waiting Pins (Demand Discovery)
- **Endpoint:** `GET /api/v1/pins/nearby`
- **Query Params:** `townId` (string, required), `lng` (number, optional), `lat` (number, optional), `radius` (meters, optional)

---

## 6. Admin Endpoints

All admin endpoints require `Authorization: Bearer <accessToken>` with `role: "ADMIN"`.

### 6.1 Driver Approvals
- `GET /api/v1/admin/drivers?status=PENDING&page=1&limit=20`: List drivers
- `GET /api/v1/admin/drivers/:driverId`: View driver details & user information
- `POST /api/v1/admin/drivers/:driverId/verify`: Verify driver (promotes user role to DRIVER)
- `POST /api/v1/admin/drivers/:driverId/reject`: Reject driver profile `{ "reason": "..." }`

### 6.2 Vehicle Approvals
- `GET /api/v1/admin/vehicles?status=PENDING&page=1&limit=20`: List vehicles
- `GET /api/v1/admin/vehicles/:vehicleId`: View vehicle details
- `POST /api/v1/admin/vehicles/:vehicleId/verify`: Verify vehicle
- `POST /api/v1/admin/vehicles/:vehicleId/reject`: Reject vehicle `{ "reason": "..." }`

### 6.3 Town & Route Management
- `POST /api/v1/towns/admin`: Create new town `{ "name": "...", "state": "...", "country": "India", "center": { "coordinates": [lng, lat] } }`
- `PATCH /api/v1/towns/admin/:townId`: Update town
- `DELETE /api/v1/towns/admin/:townId`: Soft delete town
- `POST /api/v1/routes/admin`: Create route `{ "townId": "...", "name": "...", "geometry": { "coordinates": [...] }, "directions": [...] }`
- `PATCH /api/v1/routes/admin/:routeId`: Update route
- `DELETE /api/v1/routes/admin/:routeId`: Deactivate route

---

## 7. Socket.IO Real-Time Event Catalog

### 7.1 Connection Handshake
```javascript
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000', {
  auth: {
    token: accessToken // Bearer JWT token
  },
  transports: ['websocket', 'polling']
});
```

### 7.2 Inbound Client Commands
- `socket.emit('town:join', { townId: '...' }, callback)`: Join town-isolated room
- `socket.emit('town:leave', { townId: '...' }, callback)`: Leave town room
- `socket.emit('pin:create', { townId: '...', coordinates: [lng, lat] }, callback)`
- `socket.emit('pin:cancel', { pinId: '...' }, callback)`

### 7.3 Outbound Server Broadcasts (Room: `town:<townId>`)
- `location:updated`: Vehicle GPS telemetry update
```json
{
  "vehicleId": "6724a1b2c3d4e5f6a7b8c9d0",
  "driverId": "6724a1b2c3d4e5f6a7b8c9d1",
  "vehicleType": "AUTO_RICKSHAW",
  "registrationNumber": "KA-20-EQ-4421",
  "currentLocation": { "type": "Point", "coordinates": [74.7455, 13.3425] },
  "heading": 90,
  "speed": 22.5,
  "isOnline": true,
  "updatedAt": "2026-11-06T15:30:00.000Z",
  "isFresh": true,
  "routeId": "6ae9f76a61cb22b569b80104",
  "direction": "OUTBOUND"
}
```
- `vehicle:offline`: Broadcast when driver ends duty or goes stale
```json
{
  "townId": "6ae9f76a61cb22b569b80103",
  "vehicleId": "6724a1b2c3d4e5f6a7b8c9d0"
}
```
- `pin:created`: Passenger places waiting pin
- `pin:cancelled`: Passenger cancels waiting pin `{ "pinId": "...", "townId": "..." }`
- `pin:expired`: Waiting pin reaches expiry `{ "pinId": "...", "townId": "..." }`
