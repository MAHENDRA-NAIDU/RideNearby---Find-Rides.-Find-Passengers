# RideNearby — Production Deployment & Security Hardening Guide

This document defines the configuration, security policies, external credentials, and deployment procedures required to deploy the RideNearby backend in a real-world production environment.

---

## 1. Hosting Architecture & Requirements

RideNearby requires a **persistent Node.js application server** that supports persistent HTTP connections and long-lived full-duplex WebSockets (Socket.IO).

> [!WARNING]
> **Serverless Hosting Incompatibility:**
> Serverless environments like Vercel or standard AWS Lambda functions terminate executions after a few seconds and do not support persistent stateful Socket.IO connections or in-memory room management. Do not deploy the RideNearby backend as standard serverless functions.

### Recommended Hosting Providers:
1. **Render** (Web Service with Docker or Node runtime, persistent WebSocket support).
2. **Railway** (App Service with TCP/WebSocket edge proxy).
3. **AWS ECS / EC2** (Fargate container task behind Application Load Balancer with WebSocket support enabled).
4. **Fly.io** (Anycast global edge with persistent app instances).
5. **DigitalOcean App Platform** (Web Service with HTTP/WebSocket proxy).

---

## 2. Environment Variables Checklist

All production variables must be configured through your hosting provider's secure secret manager:

| Variable | Required | Description | Example / Recommendations |
|---|---|---|---|
| `NODE_ENV` | **Yes** | Execution mode | Must be `production` |
| `PORT` | **Yes** | HTTP/WebSocket listening port | `3000` or dynamically assigned |
| `MONGODB_URI` | **Yes** | MongoDB connection string | `mongodb+srv://user:pass@cluster.mongodb.net/ridenearby?retryWrites=true&w=majority` |
| `JWT_SECRET` | **Yes** | HMAC SHA-256 signing secret | **Minimum 32 characters** cryptographically secure random string |
| `JWT_EXPIRES_IN` | No | Access token lifespan | `1h` (default: 1 hour) |
| `REFRESH_TOKEN_EXPIRES_IN` | No | Refresh token lifespan | `7d` (default: 7 days) |
| `REFRESH_TOKEN_EXPIRY_DAYS` | No | Refresh token expiration in days | `7` |
| `CORS_ORIGINS` | **Yes** | Explicit allowed origins | `https://ridenearby.com,https://app.ridenearby.com` (Wildcard `*` is strictly forbidden in production) |
| `SMS_PROVIDER` | **Yes** | Production SMS gateway | `fast2sms` (or `twilio`) |
| `FAST2SMS_API_KEY` | If Fast2SMS | Fast2SMS production API authorization key | `AbCdEf123456789...` |
| `FAST2SMS_SENDER_ID` | If DLT | Registered 6-letter DLT Header | `RIDENB` |
| `FAST2SMS_MESSAGE_TEMPLATE_ID` | If DLT | TRAI approved DLT Template ID | `1207161829...` |
| `TWILIO_ACCOUNT_SID` | If Twilio | Twilio Account SID | `AC...` |
| `TWILIO_AUTH_TOKEN` | If Twilio | Twilio Auth Token | `...` |
| `TWILIO_FROM_NUMBER` | If Twilio | Registered Sender phone number | `+1...` |
| `REDIS_URL` | Optional | Redis connection URI for clustering | `rediss://default:pass@redis-host:6379` |
| `WAITING_PIN_TTL_MINUTES` | No | Duration of a passenger waiting pin | `15` (default: 15 minutes) |
| `LOCATION_FRESHNESS_MINUTES` | No | Max GPS age for vehicle visibility | `2` (default: 2 minutes) |
| `STALE_LOCATION_MINUTES` | No | Threshold before marking vehicle offline | `10` (default: 10 minutes) |
| `LOCATION_UPDATE_MAX_AGE_MINUTES` | No | Max timestamp skew for incoming GPS pings | `5` |
| `MATCHING_MAX_DISTANCE_METERS` | No | Matching radius between driver and pin | `3000` (default: 3000m / 3km) |
| `MOCK_OTP` | **Must be false** | Development mock OTP bypass | **Must be `false`** (Boot fails if set to true in production) |

---

## 3. Indian DLT Registration Guide (TRAI Compliance)

Commercial SMS delivery in India mandates Telecom Commercial Communications Customer Preference Regulations (TCCCPR / TRAI DLT).

### Step 1: Principal Entity (PE) Registration
Register your business on an approved telecom operator portal (e.g., Jio, Airtel, Vodafone Idea, or BSNL DLT portal). Obtain your **PE ID (Principal Entity ID)**.

### Step 2: Header (Sender ID) Registration
Register a 6-character alphabetic header representing RideNearby (e.g., `RIDENB` or `RDNRBY`).

### Step 3: Content Template Registration
Submit the transactional OTP template for approval:
```text
Your RideNearby verification code is {#var#}. Valid for 5 minutes. Please do not share this OTP with anyone.
```
Upon approval, copy the 19-digit **Content Template ID** and assign it to `FAST2SMS_MESSAGE_TEMPLATE_ID`.

### Step 4: Fast2SMS API Key
Create an account on [Fast2SMS](https://www.fast2sms.com/), verify your business DLT documents, and obtain your `FAST2SMS_API_KEY`.

---

## 4. Multi-Instance Scaling & Redis Architecture

When deploying multiple backend container instances behind a load balancer:
1. **Socket.IO Room Synchronization:**
   Provide `REDIS_URL`. The backend automatically attaches `@socket.io/redis-adapter`. Sockets connected to Container A receive broadcasts (`location:updated`, `pin:created`) emitted on Container B.
2. **Cluster-Wide Alert Deduplication:**
   When `REDIS_URL` is set, `RealtimeBroadcaster` uses atomic Redis commands (`SET key 1 EX 900 NX`) to ensure drivers connected across multiple container nodes do not receive duplicate notifications for the same waiting pin.
3. **Single-Instance Fallback:**
   If `REDIS_URL` is omitted, the server operates safely in single-instance mode with in-memory room routing and a local deduplication map.

---

## 5. Database Setup & Indexing

Connect to a dedicated MongoDB replica set (MongoDB 7.0+ or MongoDB Atlas M10+).

### Index Verification
On application boot, `syncDatabaseIndexes()` automatically verifies all indexes:
- `WaitingPin`: 2dsphere on `location`, TTL on `expiresAt` (`expireAfterSeconds: 0`), and partial unique on `{ passengerId: 1 }` (`status: 'ACTIVE'`).
- `VehicleLocation`: 2dsphere on `currentLocation`, compound query index on `{ townId: 1, isOnline: 1, updatedAt: -1 }`.
- `Route`: 2dsphere on `path.coordinates`, unique on `{ townId: 1, name: 1 }`.
- `User`: Unique on `phoneNumber`.
- `Vehicle`: Unique on `registrationNumber`.
- `RefreshToken`: TTL index on `expiresAt` (`expireAfterSeconds: 0`).

### Backup & Disaster Recovery
- **Automated Daily Snapshots:** Enable Atlas Continuous Cloud Backups (or point-in-time recovery).
- **Manual Backups:**
  ```bash
  mongodump --uri="mongodb+srv://<user>:<password>@cluster.mongodb.net/ridenearby" --out=/backup/$(date +%F)
  ```

---

## 6. Health & Readiness Probes

Configure load balancer and container orchestrator health checks:

- **Liveness Probe (HTTP GET):**
  - Path: `/health`
  - Expected Status: `200 OK`
  - Interval: 15s
- **Readiness Probe (HTTP GET):**
  - Path: `/health/ready`
  - Verifies that MongoDB is actively connected (`readyState === 1`).
  - Expected Status: `200 OK` (returns `530 Service Unavailable` if database disconnected).
  - Interval: 10s

---

## 7. Graceful Shutdown

The backend listens for `SIGTERM` and `SIGINT`:
1. Clears periodic background sweepers (expired pin cleaner).
2. Closes Socket.IO adapter and stops accepting new WebSocket connections.
3. Closes HTTP listener to finish in-flight requests.
4. Closes MongoDB connection pool safely.
5. Exits cleanly with code `0` within a 10-second safety window.

