# RideNearby — Location Storage & Freshness Design

This document describes the architectural strategy used in RideNearby for storing real-time vehicle locations and managing waiting-pin lifecycles without database bloat.

---

## 1. The Real-Time Problem

In a town-based transport discovery platform:
- Drivers transmit their GPS location every 3 to 10 seconds while on duty.
- If 500 active auto-rickshaws update every 5 seconds, an append-only database would ingest **6,000 documents per minute** (360,000 documents per hour).
- Storing every ping in an unbounded historical collection leads to:
  1. Exponential database growth on MongoDB Atlas storage tiers.
  2. Degraded query performance for passengers looking for nearby vehicles.
  3. Excessive index re-indexing overhead on 2dsphere indexes.

---

## 2. Current-Location Storage Strategy

RideNearby implements a **Single-Document Upsert Strategy** for live tracking:

```
[Driver App GPS Ping]
        │
        ▼
   POST /api/v1/locations/update
        │
        ▼
   findOneAndUpdate(
     { vehicleId: "..." },
     { 
       $set: { location, heading, speed, recordedAt },
       $push: { recentBreadcrumbs: { $each: [newPoint], $slice: -10 } }
     },
     { upsert: true }
   )
```

### Key Advantages:
1. **Bounded Storage Size:** Exactly 1 document exists per vehicle regardless of how long the vehicle has been driving. 500 vehicles = exactly 500 documents in `vehiclelocations`.
2. **Sub-10ms Lookups:** Finding a vehicle or querying all live vehicles in a town reads only active documents without scanning gigabytes of past history.
3. **Bounded Historical Breadcrumbs:** The `$slice: -10` operator maintains a rolling ring buffer of the vehicle's last 10 GPS coordinates directly inside the document. The passenger map uses this trail to render smooth vehicle movement animations and direction indicators without extra API calls.

---

## 3. Freshness Rules for Live Vehicles

A vehicle can lose cellular signal, enter an underground parking lot, or have its battery die. Without an explicit freshness rule, a vehicle that stopped broadcasting 3 hours ago might permanently appear "parked" on the passenger's town map.

### Application Freshness Logic:
- Every location update records `recordedAt = new Date()`.
- When passengers query vehicles via `VehicleLocationRepository.findActiveInTown(townId)` or `findNearbyActiveVehicles(...)`, an automatic time cutoff is applied:
  $$\text{cutoff} = \text{Date.now}() - (\text{config.locationFreshnessMinutes} \times 60 \times 1000)$$
- **Default Freshness Window:** **2 minutes** (configurable via `LOCATION_FRESHNESS_MINUTES`).
- Vehicles with `recordedAt < cutoff` are automatically omitted from map responses.

---

## 4. Waiting-Pin Lifecycle & Expiry Architecture

Waiting pins represent a passenger's active request to be noticed by passing drivers.

### Expiry Mechanics:
1. **Configurable Default TTL:** Configured via `WAITING_PIN_TTL_MINUTES` (pilot default: **15 minutes**).
2. **Dual-Layer Expiration:**
   - **Layer 1 (Application Query Guard):** The repository query always checks:
     `{ status: 'ACTIVE', expiresAt: { $gt: new Date() } }`
     This guarantees that even if MongoDB's background TTL thread (which runs once every 60 seconds) has not yet evicted the document, expired pins will **never** be served to drivers.
   - **Layer 2 (Database TTL Engine):** An index `{ expiresAt: 1 }, { expireAfterSeconds: 0 }` instructs MongoDB to physically delete the expired document in the background, freeing storage space.

### Single Active Pin Guarantee:
- A partial unique index `{ passengerId: 1 }` with `{ partialFilterExpression: { status: 'ACTIVE' } }` ensures the database strictly prevents a passenger from creating multiple simultaneous active waiting pins.
- In addition, `WaitingPinRepository.create()` proactively marks previous active pins as `CANCELLED` before saving a new pin, ensuring an intuitive passenger experience.
- When a ride is caught or the passenger changes their mind, `WaitingPinRepository.cancelPin(pinId, passengerId)` verifies ownership and transitions the status to `CANCELLED`.

