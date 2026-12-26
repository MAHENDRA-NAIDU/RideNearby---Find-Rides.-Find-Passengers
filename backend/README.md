# RideNearby — Backend Platform

> **Tagline:** Find Rides. Find Passengers.

RideNearby is a town-based vehicle and passenger discovery platform designed for local transportation (especially auto-rickshaws, service vehicles, and shared town transport).

---

## Getting Started

### Prerequisites
- Node.js (v20+ recommended)
- MongoDB (Local instance or MongoDB Atlas cluster)

### Installation
```bash
cd backend
npm install
```

### Environment Configuration
Copy the example environment file:
```bash
cp .env.example .env
```
Ensure `PORT`, `JWT_SECRET`, and `MONGODB_URI` are configured.

### Database Seeding
To seed sample town (Udupi) and route transit corridors:
```bash
npm run seed
```
*Note: The seed script is completely idempotent and safe to rerun multiple times without creating duplicates.*

### Running the Server
```bash
# Development (with auto-restart)
npm run dev

# Production build and run
npm run build
npm start
```

### Running Automated Tests
```bash
npm test
```

---

## API & Architecture Documentation
- [Database Schema Specification](docs/database-schema.md)
- [Database Indexes & Performance](docs/database-indexes.md)
- [Location Storage & Freshness Design](docs/location-storage.md)
- [Authentication & OTP Security](docs/authentication.md)
- [Town & Route APIs](docs/town-and-route-apis.md)
- [Driver & Vehicle APIs](docs/driver-and-vehicle-apis.md)
- [Duty Lifecycle Management](docs/duty-management.md)
- [Live Location APIs](docs/live-location-apis.md)
- [Waiting Pin APIs](docs/waiting-pin-apis.md)
- [Driver-Passenger Relevance Matching](docs/driver-passenger-matching.md)
- [Real-Time Socket.IO Events & Architecture](docs/realtime-socket-events.md)

---

## API Summary (Milestone 1–6)

### Real-Time Socket.IO Events (Milestone 6)
- **Handshake Authentication:** Bearer JWT required (`auth: { token }` or `Authorization` header)
- **Inbound Events:**
  - `town:join` — Subscribe to live town map room (`town:<townId>`)
  - `town:leave` — Unsubscribe from town map room
  - `location:update` — On-duty driver transmits live GPS coordinates
  - `pin:create` — Passenger places temporary waiting pin
  - `pin:cancel` — Passenger cancels active waiting pin
- **Outbound Broadcast Events:**
  - `location:updated` — Broadcasts fresh vehicle movement to `town:<townId>`
  - `vehicle:offline` — Broadcasts duty end / vehicle offline to `town:<townId>`
  - `pin:created` — Broadcasts new waiting pin to `town:<townId>`
  - `pin:cancelled` — Broadcasts pin cancellation to `town:<townId>`
  - `pin:expired` — Broadcasts pin expiration to `town:<townId>`
  - `driver:alert` — Targeted route-aware notification to private room `driver:<driverId>`

### Authentication
- `POST /api/v1/auth/otp/request` — Request 6-digit OTP
- `POST /api/v1/auth/otp/verify` — Verify OTP & issue access/refresh tokens
- `POST /api/v1/auth/token/refresh` — Rotate refresh token
- `POST /api/v1/auth/logout` — Revoke active refresh token
- `POST /api/v1/auth/logout-all` — Revoke all sessions
- `GET /api/v1/me` — Current user profile

### Towns
- `GET /api/v1/towns` — List active towns (supports `?q=`, `?state=`)
- `GET /api/v1/towns/:townId` — Get single active town
- `GET /api/v1/towns/:townId/routes` — Get active routes for town
- `POST /api/v1/towns/admin` — [ADMIN] Create town
- `PATCH /api/v1/towns/admin/:townId` — [ADMIN] Update town
- `DELETE /api/v1/towns/admin/:townId` — [ADMIN] Soft-delete town

### Routes
- `GET /api/v1/routes/:routeId` — Get route details
- `POST /api/v1/routes/admin` — [ADMIN] Create route
- `PATCH /api/v1/routes/admin/:routeId` — [ADMIN] Update route
- `DELETE /api/v1/routes/admin/:routeId` — [ADMIN] Soft-delete route

### Drivers
- `POST /api/v1/drivers/register` — Register driver profile (PENDING status)
- `GET /api/v1/drivers/me` — View own driver profile
- `POST /api/v1/drivers/route/select` — Select route & direction for duty
- `GET /api/v1/drivers/route/current` — View selected route & direction
- `POST /api/v1/drivers/duty/start` — Start duty (validates verified driver, verified vehicle, active route)
- `POST /api/v1/drivers/duty/end` — End duty
- `GET /api/v1/drivers/duty/status` — View current duty status

### Vehicles
- `POST /api/v1/vehicles/register` — Register vehicle under driver
- `GET /api/v1/vehicles/me` — List own vehicles
- `PATCH /api/v1/vehicles/:vehicleId` — Update vehicle details

### Production Health & Readiness (Milestone 7)
- `GET /health` — Liveness probe (HTTP service status & environment)
- `GET /health/ready` — Readiness probe (active database connectivity)

---

## Production Security & Deployment (Milestone 7)

For full deployment instructions, TRAI DLT compliance guides, and Redis configuration:
- See [`docs/deployment-guide.md`](docs/deployment-guide.md)
- Production environment template: [`.env.production.example`](.env.production.example)


### Live Vehicle Locations (Milestone 5)
- `POST /api/v1/locations/update` — Driver transmits GPS ping while on duty
- `GET /api/v1/locations/town/:townId` — View all fresh, on-duty vehicles in a town
- `GET /api/v1/locations/nearby` — Discover nearby vehicles around coordinates
- `GET /api/v1/locations/vehicle/:vehicleId` — View vehicle tracked location & freshness state

### Passenger Waiting Pins (Milestone 5)
- `POST /api/v1/pins` — Passenger places temporary waiting pin (max 1 active pin)
- `GET /api/v1/pins/me` — Passenger views own active pin & remaining lifetime
- `GET /api/v1/pins/nearby` — Drivers view waiting demand in town or radius
- `DELETE /api/v1/pins/:pinId` — Passenger cancels own waiting pin
- `GET /api/v1/pins/:pinId/matches` — Match relevant, active nearby drivers for a pin
- `GET /api/v1/drivers/route/current` — View selected route & direction
- `POST /api/v1/drivers/duty/start` — Start duty (validates verified driver, verified vehicle, active route)
- `POST /api/v1/drivers/duty/end` — End duty
- `GET /api/v1/drivers/duty/status` — View current duty status

### Vehicles
- `POST /api/v1/vehicles/register` — Register vehicle under driver
- `GET /api/v1/vehicles/me` — List own vehicles
- `PATCH /api/v1/vehicles/:vehicleId` — Update vehicle details

### Production Health & Readiness (Milestone 7)
- `GET /health` — Liveness probe (HTTP service status & environment)
- `GET /health/ready` — Readiness probe (active database connectivity)

---

## Production Security & Deployment (Milestone 7)

For full deployment instructions, TRAI DLT compliance guides, and Redis configuration:
- See [`docs/deployment-guide.md`](docs/deployment-guide.md)
- Production environment template: [`.env.production.example`](.env.production.example)



