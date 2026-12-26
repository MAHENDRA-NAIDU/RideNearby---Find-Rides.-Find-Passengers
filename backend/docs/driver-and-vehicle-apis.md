# Driver & Vehicle APIs

## Overview

This document covers driver registration, vehicle registration and admin verification workflows.

---

## Role Model

RideNearby uses a careful, two-step role promotion system:

```
User registers → role = PASSENGER (always)
User applies as driver → Driver profile created, verificationStatus = PENDING
Admin reviews → verificationStatus = VERIFIED → User.role promoted to DRIVER
Admin rejects → verificationStatus = REJECTED → User.role stays PASSENGER
```

**Why this matters:** A driver cannot self-verify. The `DRIVER` role is only assigned by an admin. This prevents unverified drivers from appearing as active on the map.

---

## Driver Endpoints

All driver endpoints require:
- A valid JWT (`Authorization: Bearer <token>`)
- A verified phone number (`isPhoneVerified = true`)

---

### `POST /api/v1/drivers/register`

Register a driver profile for the authenticated user.

No request body needed. The profile is created from the authenticated user's identity.

**Response**
```json
{
  "code": 201,
  "message": "Driver profile created. Pending admin verification before you can start duty.",
  "data": {
    "driver": {
      "id": "64f9b5e3c2a1b2c3d4e5f6c9",
      "userId": "64f9b5e3c2a1b2c3d4e5f6a1",
      "verificationStatus": "PENDING",
      "dutyStatus": "OFF_DUTY",
      "selectedRouteId": null,
      "selectedDirection": "NONE"
    }
  }
}
```

**Errors**

| Code | Meaning                              |
|------|--------------------------------------|
| 401  | Not authenticated                    |
| 403  | Phone not verified                   |
| 409  | Driver profile already exists        |

---

### `GET /api/v1/drivers/me`

Get the authenticated user's driver profile.

---

### `POST /api/v1/drivers/route/select`

Select a route and direction for upcoming duty.

**Request Body**
```json
{
  "routeId": "64f9b5e3c2a1b2c3d4e5f6b8",
  "direction": "OUTBOUND"
}
```

**Validation Rules**
- `routeId` — Valid 24-character ObjectId. Route must exist and be active.
- `direction` — One of `OUTBOUND`, `INBOUND`, `ROUND`. Must be supported by the selected route.
- Cannot change route while `dutyStatus = ON_DUTY`.

---

### `GET /api/v1/drivers/route/current`

Get the currently selected route and direction.

---

## Admin Driver Endpoints

All admin endpoints require `ADMIN` role.

---

### `GET /api/v1/admin/drivers`

List all driver profiles with pagination and status filter.

**Query Parameters**

| Parameter | Values                       | Default |
|-----------|------------------------------|---------|
| `status`  | `PENDING`, `VERIFIED`, `REJECTED` | all     |
| `page`    | integer                      | 1       |
| `limit`   | integer (max 100)            | 20      |

**Response** includes a `user` object with the driver's name, phone, and role.

---

### `GET /api/v1/admin/drivers/:driverId`

Get a single driver profile by ID, including associated user info.

---

### `POST /api/v1/admin/drivers/:driverId/verify`

Verify a driver application.

- Sets `verificationStatus = VERIFIED`.
- Promotes `User.role` to `DRIVER`.
- Driver can now start duty (after vehicle is also verified).

**Request Body** (optional)
```json
{ "notes": "Documents verified in person." }
```

---

### `POST /api/v1/admin/drivers/:driverId/reject`

Reject a driver application.

- Sets `verificationStatus = REJECTED`.
- User role stays `PASSENGER`.

**Request Body** (required)
```json
{ "reason": "Vehicle registration certificate is expired." }
```

> A reason is mandatory for rejection. Minimum 5 characters.

---

## Vehicle Endpoints

All vehicle endpoints require authentication and a verified phone. A driver profile must exist before registering a vehicle.

---

### `POST /api/v1/vehicles/register`

Register a vehicle for the authenticated driver.

**Request Body**
```json
{
  "vehicleType": "AUTO_RICKSHAW",
  "registrationNumber": "KA 20 AB 1234",
  "capacity": 3
}
```

**Supported Vehicle Types**

| Value           | Description     |
|-----------------|-----------------|
| `AUTO_RICKSHAW` | Local auto (default) |
| `TAXI`          | 4-wheel taxi    |
| `MINIBUS`       | Shared minibus  |
| `OTHER`         | Other vehicles  |

**Registration Number Rules**
- 5–15 characters after normalization.
- Normalized: spaces and hyphens removed, all uppercase.
- `"ka 20 ab 1234"` becomes `"KA20AB1234"`.
- Must be globally unique across all registered vehicles.

**Response**
```json
{
  "code": 201,
  "message": "Vehicle registered successfully. Pending admin verification.",
  "data": {
    "vehicle": {
      "id": "64f9b5e3c2a1b2c3d4e5f6d0",
      "driverId": "64f9b5e3c2a1b2c3d4e5f6c9",
      "vehicleType": "AUTO_RICKSHAW",
      "registrationNumber": "KA20AB1234",
      "capacity": 3,
      "verificationStatus": "PENDING",
      "isActive": true
    }
  }
}
```

---

### `GET /api/v1/vehicles/me`

List all vehicles registered by the authenticated driver.

---

### `PATCH /api/v1/vehicles/:vehicleId`

Update a vehicle's type, capacity or active status.

**What cannot be changed:**
- `registrationNumber` — Immutable after creation. Contact admin for corrections.
- `verificationStatus` — Only admin can change this.
- `driverId` — Ownership cannot be transferred.

---

## Admin Vehicle Endpoints

### `GET /api/v1/admin/vehicles`

List all vehicles with optional `?status=` filter and pagination.

### `GET /api/v1/admin/vehicles/:vehicleId`

Get a single vehicle by ID.

### `POST /api/v1/admin/vehicles/:vehicleId/verify`

Verify a vehicle.

**Request Body** (optional)
```json
{ "notes": "RC book checked and valid." }
```

### `POST /api/v1/admin/vehicles/:vehicleId/reject`

Reject a vehicle.

**Request Body** (required)
```json
{ "reason": "Registration plate is not visible in the photo." }
```

---

## Business Rules

1. A user can have only **one driver profile**.
2. A driver can have **multiple vehicles** (e.g. two autos).
3. **Registration numbers are globally unique.** No two drivers can register the same plate.
4. Drivers **cannot self-verify** their driver profile or vehicles.
5. **Rejecting an already verified driver** is blocked to prevent accidental demotion. Deactivate the user account instead.
6. **Rejecting an already verified vehicle** is blocked. Deactivate the vehicle (`isActive: false`) instead.
7. A driver's `User.role` is set to `DRIVER` **only by admin verification**. Registering a driver profile alone does not change the role.

---

## Error Codes

| HTTP Code | `errorCode`        | Meaning                                     |
|-----------|--------------------|---------------------------------------------|
| 400       | `VALIDATION_ERROR` | Missing or invalid input                    |
| 401       | `UNAUTHORIZED`     | Missing or invalid JWT                      |
| 403       | `FORBIDDEN`        | Wrong role, unverified phone, or ownership  |
| 404       | `NOT_FOUND`        | Driver or vehicle not found                 |
| 409       | `CONFLICT`         | Duplicate profile or duplicate registration |
| 500       | `INTERNAL_ERROR`   | Unexpected server error                     |

