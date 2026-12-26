# Town & Route APIs

## Overview

Towns and routes form the geographic backbone of RideNearby.

- A **Town** represents a locality where RideNearby operates (e.g. Mysuru, Karnataka).
- A **Route** is a named path inside a town with an ordered list of coordinates and supported travel directions.

---

## Town Endpoints

### Public Endpoints

#### `GET /api/v1/towns`

List all active towns. No authentication required.

**Query Parameters**

| Parameter | Type   | Description                   |
|-----------|--------|-------------------------------|
| `q`       | string | Search by town name (partial) |
| `state`   | string | Filter by exact state name    |

**Response**
```json
{
  "code": 200,
  "message": "Towns retrieved successfully",
  "data": {
    "towns": [
      {
        "id": "64f9b5e3c2a1b2c3d4e5f6a7",
        "name": "Mysuru",
        "state": "Karnataka",
        "country": "India",
        "center": { "type": "Point", "coordinates": [76.6394, 12.2958] },
        "boundary": null,
        "isActive": true,
        "createdAt": "2026-11-01T10:00:00.000Z",
        "updatedAt": "2026-11-01T10:00:00.000Z"
      }
    ],
    "total": 1
  }
}
```

---

#### `GET /api/v1/towns/:townId`

Get a single active town by its ID.

**Response** — Same shape as single town object above. Returns `404` if not found or inactive.

---

#### `GET /api/v1/towns/:townId/routes`

Get all active routes for a specific town.

**Response**
```json
{
  "code": 200,
  "message": "Routes retrieved successfully",
  "data": {
    "routes": [
      {
        "id": "64f9b5e3c2a1b2c3d4e5f6b8",
        "townId": "64f9b5e3c2a1b2c3d4e5f6a7",
        "name": "Bus Stand to Lalitha Mahal",
        "geometry": {
          "type": "LineString",
          "coordinates": [[76.6394, 12.2958], [76.65, 12.31]]
        },
        "directions": ["OUTBOUND", "INBOUND"],
        "isActive": true
      }
    ],
    "total": 1
  }
}
```

---

### Admin Endpoints

All admin endpoints require a valid JWT with `ADMIN` role.

**Authorization header:** `Authorization: Bearer <access_token>`

---

#### `POST /api/v1/towns/admin`

Create a new town.

**Request Body**
```json
{
  "name": "Mysuru",
  "state": "Karnataka",
  "country": "India",
  "center": [76.6394, 12.2958],
  "boundary": {
    "type": "Polygon",
    "coordinates": [[[76.5, 12.1], [76.8, 12.1], [76.8, 12.5], [76.5, 12.5], [76.5, 12.1]]]
  }
}
```

> `boundary` is optional. `center` is required as `[longitude, latitude]`.

**Validation Rules**
- `name` — 2–100 characters, required.
- `state` — 2–100 characters, required.
- `center` — `[longitude, latitude]`. Longitude must be −180 to 180. Latitude must be −90 to 90.
- `boundary` — Optional GeoJSON Polygon or MultiPolygon.
- Name + state combination must be unique.

**Errors**

| Code | Meaning                                   |
|------|-------------------------------------------|
| 400  | Invalid or missing fields                 |
| 401  | Not authenticated                         |
| 403  | Not an ADMIN                              |
| 409  | Town with same name+state already exists  |

---

#### `PATCH /api/v1/towns/admin/:townId`

Update an existing town. All fields are optional.

**Request Body** — Same fields as `POST`, all optional.

---

#### `DELETE /api/v1/towns/admin/:townId`

Soft-delete (deactivate) a town.

> This also deactivates all routes belonging to the town. Drivers with that route selected will be unable to start new duty sessions. No data is permanently deleted.

---

## Route Endpoints

### Public Endpoints

#### `GET /api/v1/routes/:routeId`

Get a single route by ID.

---

### Admin Endpoints

#### `POST /api/v1/admin/routes`

Create a new route in a town.

**Request Body**
```json
{
  "townId": "64f9b5e3c2a1b2c3d4e5f6a7",
  "name": "Bus Stand to Lalitha Mahal",
  "coordinates": [
    [76.6394, 12.2958],
    [76.65,   12.31],
    [76.66,   12.32]
  ],
  "directions": ["OUTBOUND", "INBOUND"]
}
```

**Validation Rules**
- `townId` — Must be a valid 24-character MongoDB ObjectId. Town must be active.
- `name` — 2–150 characters. Must be unique within the town.
- `coordinates` — Array of `[longitude, latitude]` pairs. Minimum 2 points.
- `directions` — Array of `OUTBOUND`, `INBOUND`, `ROUND`. Default is `["OUTBOUND", "INBOUND"]`.

---

#### `PATCH /api/v1/admin/routes/:routeId`

Update a route's name, coordinates, directions, or active status.

> Setting `isActive: false` deactivates the route. Drivers who have this route selected cannot start a new duty session until they select a different route.

---

#### `DELETE /api/v1/admin/routes/:routeId`

Soft-delete (deactivate) a route.

---

## Business Rules

1. **Towns are never hard-deleted.** Deactivation preserves historical references from driver records.
2. **Routes belong to one town.** A route's town cannot be changed after creation.
3. **Inactive towns auto-deactivate all their routes** when a `DELETE /api/v1/towns/admin/:id` is called.
4. **Route name uniqueness is per-town.** Two towns can have routes with the same name.
5. **Duplicate town = same name + same state.** Two towns named "Mysuru" in different states are allowed.

---

## Error Codes

| HTTP Code | `errorCode`        | Meaning                      |
|-----------|--------------------|------------------------------|
| 400       | `VALIDATION_ERROR` | Missing or invalid field     |
| 401       | `UNAUTHORIZED`     | Missing or invalid JWT       |
| 403       | `FORBIDDEN`        | Wrong role                   |
| 404       | `NOT_FOUND`        | Town or route not found      |
| 409       | `CONFLICT`         | Duplicate name violation     |
| 500       | `INTERNAL_ERROR`   | Unexpected server error      |

