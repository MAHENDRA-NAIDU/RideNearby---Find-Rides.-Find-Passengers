# RideNearby — Database Schema Specification

This document details the complete MongoDB database architecture for **RideNearby** (Part 1, Milestone 2).

RideNearby is a town-based vehicle and passenger discovery platform. The database is designed for fast geospatial lookups, bounded live-tracking, and simple state management without the overhead of ride-hailing booking locks.

---

## 1. Entity Overview & Relationships

```mermaid
erDiagram
    USER ||--o| DRIVER : "has (1 to 0..1)"
    USER ||--o{ WAITING_PIN : "creates"
    USER ||--o{ REPORT : "submits"
    DRIVER ||--o{ VEHICLE : "owns"
    DRIVER }o--o| ROUTE : "selects"
    TOWN ||--o{ ROUTE : "contains"
    TOWN ||--o{ WAITING_PIN : "contains"
    TOWN ||--o{ VEHICLE_LOCATION : "tracks"
    VEHICLE ||--|| VEHICLE_LOCATION : "updates (1 to 1 current)"
    REPORT }o--o| USER : "reported user"
    REPORT }o--o| VEHICLE : "related vehicle"
    REPORT }o--o| WAITING_PIN : "related pin"
```

### Relationship Summary:
1. **User ↔ Driver (1 to 0..1):** A user account can register at most one Driver profile (`userId` is unique).
2. **Driver ↔ Vehicle (1 to many):** A driver can register multiple vehicles (e.g. an auto-rickshaw or taxi), with one active at a time.
3. **Town ↔ Route (1 to many):** Each route belongs strictly to a single town and follows a defined GeoJSON LineString.
4. **Town ↔ WaitingPin (1 to many):** Passengers place waiting pins tied to a specific town for driver discovery.
5. **User ↔ WaitingPin (1 to 0..1 ACTIVE):** A passenger can have at most **one** ACTIVE waiting pin at any given time.
6. **Vehicle ↔ VehicleLocation (1 to 1 current):** Each vehicle maintains exactly **one** live location record, avoiding runaway collection growth.
7. **User ↔ Report (1 to many):** Users can submit feedback or incident reports on drivers, vehicles, or pins.

---

## 2. Models & Schema Definitions

### 2.1 User (`users`)
Represents all system actors (Passengers, Drivers, Administrators).

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Yes | Unique user identifier |
| `name` | String | Yes | Full name (2-100 characters, trimmed) |
| `phoneNumber` | String | Yes | Unique phone number normalized to standard format (e.g. `+919845012345`) |
| `role` | String | Yes | `PASSENGER`, `DRIVER`, or `ADMIN` (default: `PASSENGER`) |
| `isPhoneVerified` | Boolean | Yes | Phone OTP verification flag (default: `false`) |
| `isActive` | Boolean | Yes | Account active status (default: `true`) |
| `createdAt` | Date | Auto | Creation timestamp |
| `updatedAt` | Date | Auto | Last update timestamp |

**Example Document:**
```json
{
  "_id": "64f1a2b3c4d5e6f7a8b9c0d1",
  "name": "Ramesh Kumar",
  "phoneNumber": "+919845012345",
  "role": "PASSENGER",
  "isPhoneVerified": true,
  "isActive": true,
  "createdAt": "2026-11-02T10:00:00.000Z",
  "updatedAt": "2026-11-02T10:00:00.000Z"
}
```

---

### 2.2 Driver (`drivers`)
Represents the driver profile associated with a User account.

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Yes | Unique driver profile ID |
| `userId` | ObjectId | Yes | Reference to `User` (Unique: 1 profile per user) |
| `verificationStatus` | String | Yes | `PENDING`, `VERIFIED`, `REJECTED` (default: `PENDING`) |
| `dutyStatus` | String | Yes | `OFF_DUTY`, `ON_DUTY` (default: `OFF_DUTY`) |
| `selectedRouteId` | ObjectId | No | Optional reference to current `Route` driver is plying |
| `selectedDirection` | String | No | `OUTBOUND`, `INBOUND`, `ROUND`, or `NONE` |
| `createdAt` | Date | Auto | Creation timestamp |
| `updatedAt` | Date | Auto | Last update timestamp |

**Example Document:**
```json
{
  "_id": "64f1a2b3c4d5e6f7a8b9c0d2",
  "userId": "64f1a2b3c4d5e6f7a8b9c0d1",
  "verificationStatus": "VERIFIED",
  "dutyStatus": "ON_DUTY",
  "selectedRouteId": "64f1a2b3c4d5e6f7a8b9c0d5",
  "selectedDirection": "OUTBOUND",
  "createdAt": "2026-11-02T10:05:00.000Z"
}
```

---

### 2.3 Vehicle (`vehicles`)
Represents a transport vehicle (auto-rickshaw, taxi, etc.) registered by a driver.

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Yes | Unique vehicle ID |
| `driverId` | ObjectId | Yes | Reference to `Driver` |
| `vehicleType` | String | Yes | `AUTO_RICKSHAW`, `TAXI`, `MINIBUS`, `OTHER` |
| `registrationNumber` | String | Yes | Normalized uppercase license plate (e.g. `KA20AB1234`) |
| `capacity` | Number | No | Passenger seating capacity (default: 3 for auto) |
| `verificationStatus` | String | Yes | `PENDING`, `VERIFIED`, `REJECTED` |
| `isActive` | Boolean | Yes | Vehicle active status |

**Example Document:**
```json
{
  "_id": "64f1a2b3c4d5e6f7a8b9c0d3",
  "driverId": "64f1a2b3c4d5e6f7a8b9c0d2",
  "vehicleType": "AUTO_RICKSHAW",
  "registrationNumber": "KA20AB1234",
  "capacity": 3,
  "verificationStatus": "VERIFIED",
  "isActive": true
}
```

---

### 2.4 Town (`towns`)
Defines the local operating town with its geographic center and boundary.

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Yes | Unique town identifier |
| `name` | String | Yes | Town name (e.g. `Udupi`) |
| `state` | String | Yes | State name (e.g. `Karnataka`) |
| `country` | String | Yes | Country name (default: `India`) |
| `center` | GeoJSON Point | Yes | Geographic center `[longitude, latitude]` |
| `boundary` | GeoJSON Polygon | No | Optional boundary polygon (may be empty initially) |
| `isActive` | Boolean | Yes | Active status flag |

**Example Document:**
```json
{
  "_id": "64f1a2b3c4d5e6f7a8b9c0d4",
  "name": "Udupi",
  "state": "Karnataka",
  "country": "India",
  "center": {
    "type": "Point",
    "coordinates": [74.7421, 13.3409]
  },
  "isActive": true
}
```

---

### 2.5 Route (`routes`)
Represents an active transit route within a town.

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Yes | Unique route ID |
| `townId` | ObjectId | Yes | Reference to `Town` |
| `name` | String | Yes | Descriptive route corridor (e.g. `City Bus Stand to Manipal`) |
| `geometry` | GeoJSON LineString | Yes | Ordered series of `[lng, lat]` coordinates |
| `directions` | Array of Strings | Yes | Direction labels, e.g. `["OUTBOUND", "INBOUND"]` |
| `isActive` | Boolean | Yes | Route availability flag |

**Example Document:**
```json
{
  "_id": "64f1a2b3c4d5e6f7a8b9c0d5",
  "townId": "64f1a2b3c4d5e6f7a8b9c0d4",
  "name": "City Bus Stand to Manipal Tiger Circle",
  "geometry": {
    "type": "LineString",
    "coordinates": [
      [74.7421, 13.3409],
      [74.7550, 13.3450],
      [74.7700, 13.3510],
      [74.7873, 13.3525]
    ]
  },
  "directions": ["OUTBOUND", "INBOUND"],
  "isActive": true
}
```

---

### 2.6 WaitingPin (`waitingpins`)
A temporary location marker placed by a passenger waiting for a ride.

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Yes | Unique pin ID |
| `passengerId` | ObjectId | Yes | Reference to `User` |
| `townId` | ObjectId | Yes | Reference to `Town` |
| `location` | GeoJSON Point | Yes | Passenger waiting location `[lng, lat]` |
| `status` | String | Yes | `ACTIVE`, `CANCELLED`, `EXPIRED` |
| `expiresAt` | Date | Yes | Expiration timestamp (default: current time + 15 mins) |

**Example Document:**
```json
{
  "_id": "64f1a2b3c4d5e6f7a8b9c0d6",
  "passengerId": "64f1a2b3c4d5e6f7a8b9c0d1",
  "townId": "64f1a2b3c4d5e6f7a8b9c0d4",
  "location": {
    "type": "Point",
    "coordinates": [74.7435, 13.3412]
  },
  "status": "ACTIVE",
  "expiresAt": "2026-11-02T10:15:00.000Z"
}
```

---

### 2.7 VehicleLocation (`vehiclelocations`)
Live GPS tracking record for participating vehicles on duty.

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Yes | Location record ID |
| `vehicleId` | ObjectId | Yes | Reference to `Vehicle` (Unique: 1 document per vehicle) |
| `driverId` | ObjectId | Yes | Reference to `Driver` |
| `townId` | ObjectId | Yes | Reference to `Town` |
| `location` | GeoJSON Point | Yes | Current vehicle location `[lng, lat]` |
| `heading` | Number | Yes | Compass direction (0 - 360 degrees) |
| `speed` | Number | Yes | Current speed (km/h) |
| `recordedAt` | Date | Yes | Timestamp of GPS ping |
| `recentBreadcrumbs` | Array | Yes | Capped buffer of up to 10 recent pings for trajectory display |

**Example Document:**
```json
{
  "_id": "64f1a2b3c4d5e6f7a8b9c0d7",
  "vehicleId": "64f1a2b3c4d5e6f7a8b9c0d3",
  "driverId": "64f1a2b3c4d5e6f7a8b9c0d2",
  "townId": "64f1a2b3c4d5e6f7a8b9c0d4",
  "location": {
    "type": "Point",
    "coordinates": [74.7450, 13.3420]
  },
  "heading": 85,
  "speed": 32,
  "recordedAt": "2026-11-02T10:04:30.000Z",
  "recentBreadcrumbs": [
    {
      "location": { "type": "Point", "coordinates": [74.7421, 13.3409] },
      "recordedAt": "2026-11-02T10:03:00.000Z"
    },
    {
      "location": { "type": "Point", "coordinates": [74.7450, 13.3420] },
      "recordedAt": "2026-11-02T10:04:30.000Z"
    }
  ]
}
```

---

### 2.8 Report (`reports`)
Stores user submissions regarding violations, vehicle condition, safety, or application misuse.

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Yes | Unique report ID |
| `reporterId` | ObjectId | Yes | Reference to reporting `User` |
| `reportedUserId` | ObjectId | No | Optional reference to reported `User` |
| `relatedVehicleId`| ObjectId | No | Optional reference to related `Vehicle` |
| `relatedPinId` | ObjectId | No | Optional reference to related `WaitingPin` |
| `reason` | String | Yes | `RUDE_BEHAVIOUR`, `OVERCHARGING`, `SAFETY_CONCERN`, `FAKE_LOCATION`, etc. |
| `description` | String | Yes | Detailed description of the incident |
| `status` | String | Yes | `OPEN`, `REVIEWING`, `RESOLVED`, `DISMISSED` |
| `adminNotes` | String | No | Administrator investigation notes |

---

