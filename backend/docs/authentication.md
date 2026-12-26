# RideNearby — Authentication & Authorization Specification

This document details the security architecture, token lifecycles, role permissions, and integration guidelines for **RideNearby Authentication & Authorization** (Part 1, Milestone 3).

---

## 1. Authentication Overview

RideNearby is designed for local town mobility where simplicity, privacy, and speed are critical.
Users authenticate primarily using **Mobile Phone Number OTP (One-Time Password)**.

```mermaid
sequenceDiagram
    autonumber
    actor User as Passenger / Driver
    participant App as Mobile App / Web
    participant Server as RideNearby Backend
    participant SMS as SMS Gateway (Provider)
    participant DB as MongoDB Atlas

    Note over User,DB: Phase 1: Request OTP
    User->>App: Enter Phone Number
    App->>Server: POST /api/v1/auth/otp/request { phoneNumber }
    Server->>Server: Rate limit check & Generate 6-digit random OTP
    Server->>DB: Save hashed OTP (HMAC-SHA256) with 5-minute TTL
    Server->>SMS: Dispatch SMS with OTP
    Server-->>App: HTTP 200 {"success": true, "message": "OTP sent"}

    Note over User,DB: Phase 2: Verify OTP & Issue Tokens
    User->>App: Enter 6-digit OTP
    App->>Server: POST /api/v1/auth/otp/verify { phoneNumber, otp, name? }
    Server->>DB: Fetch unexpired OTP & compare using timingSafeEqual
    Server->>DB: Mark OTP as used (prevent replay)
    Server->>DB: Find or create User (default role: PASSENGER)
    Server->>Server: Sign Access Token (JWT, 1h)
    Server->>DB: Save Refresh Token Hash (Family ID, 7d)
    Server-->>App: HTTP 200 { user, tokens: { accessToken, refreshToken } }
```

---

## 2. OTP Security Architecture

1. **Cryptographically Secure Random Generation:**
   - OTPs are generated using Node.js `crypto.randomInt(100000, 1000000)`.
2. **Never Stored in Plaintext:**
   - OTP values are hashed immediately using `HMAC-SHA256` with a server-side secret key and the recipient's phone number before persisting in `OtpRecord`.
3. **Timing-Safe Comparison:**
   - Verification uses `crypto.timingSafeEqual` to eliminate timing side-channel attacks.
4. **Attempt Limiting:**
   - Max 3 verification attempts per OTP. If exceeded, the OTP is burned immediately (`isUsed: true`).
5. **No Replay / Single Use:**
   - Upon successful verification or max attempts, the record is flagged `isUsed: true` and cannot be re-verified.
6. **Automatic Invalidation:**
   - Requesting a new OTP for a phone number automatically invalidates any existing unused OTPs for that phone number.
7. **Anti-Enumeration Protection:**
   - The `/otp/request` endpoint returns identical generic success responses, preventing attackers from checking whether a phone number is registered.
8. **Short Time-To-Live:**
   - OTPs expire after 5 minutes (configurable via `OTP_EXPIRY_MINUTES`) and are purged by MongoDB's TTL index.

---

## 3. JWT Access Token Structure

Access tokens are short-lived JSON Web Tokens signed with `HS256`.

### Payload Structure:
```json
{
  "sub": "64f1a2b3c4d5e6f7a8b9c0d1",
  "role": "PASSENGER",
  "isPhoneVerified": true,
  "iat": 1793638000,
  "exp": 1793641600
}
```

### Verification & Active Account Guard:
In `src/middleware/auth.ts`:
- Signature and expiration are verified.
- The user is looked up in MongoDB to verify that `isActive === true`.
- If a user has been deactivated or suspended by an admin, all active access tokens are immediately rejected with HTTP 403.

---

## 4. Refresh Token Lifecycle, Rotation & Reuse Detection

RideNearby uses **Opaque Refresh Tokens** with **Automatic Rotation** and **Family-Based Reuse Detection**.

```mermaid
stateDiagram-v2
    [*] --> Active: Login / Initial Issue
    Active --> Rotated: POST /auth/token/refresh (Valid Token)
    Rotated --> Active: New Token Issued in Family
    Rotated --> BreachDetected: Stolen / Replayed Token Used!
    BreachDetected --> Revoked: Entire Session Family Revoked
    Active --> Revoked: POST /auth/logout
    Active --> Revoked: POST /auth/logout-all
```

### Rotation Mechanics:
1. When a client requests `/api/v1/auth/token/refresh`, the presented token is verified and marked `isRevoked: true, replacedByTokenHash: newHash`.
2. A new cryptographically secure random token is issued within the same `familyId`.
3. The raw token is returned to the client; only its SHA-256 hash is saved in MongoDB.

### Reuse Detection (Breach Defense):
- If an already rotated or revoked refresh token is presented again (e.g. an attacker intercepted an old token), the system detects a breach.
- **Action:** The server immediately invalidates **all refresh tokens belonging to that `familyId`**, locking out the attacker and forcing the legitimate user to re-authenticate.

---

## 5. User Roles & Permission Matrix

| Role | Description | Self-Registration Allowed? |
| :--- | :--- | :--- |
| `PASSENGER` | Ordinary passenger waiting for rides and viewing active vehicles | **Yes** (Default role for all new accounts) |
| `DRIVER` | Operator of auto-rickshaw or local transit vehicle | Requires Driver Profile submission & admin verification |
| `ADMIN` | Platform operator and city transit administrator | **No** (Must be granted directly in database or internal console) |

> **Security Rule:** Any `role` parameter supplied during public OTP verification is ignored. Public users can **never** register as `ADMIN`.

---

## 6. SMS Provider Integration

RideNearby abstracts SMS delivery behind the `ISmsProvider` interface:

```typescript
export interface ISmsProvider {
  readonly name: string;
  sendOtp(phoneNumber: string, otp: string): Promise<SendOtpResult>;
}
```

### Available Providers:
1. `MockSmsProvider`: Used in automated tests and local development. In-memory store allows retrieving OTP in test harnesses (`MockSmsProvider.getLastOtp(phone)`).
   - **Protection:** Blocked by runtime assertions in `production`.
2. `ConsoleSmsProvider`: Prints formatted OTP banners to stdout for local debugging.

### Production Setup (e.g. Twilio or Fast2SMS):
To configure a real provider in production:
1. Set `SMS_PROVIDER=twilio` or `SMS_PROVIDER=fast2sms`.
2. Supply account credentials in `.env`:
   - `TWILIO_ACCOUNT_SID=...`
   - `TWILIO_AUTH_TOKEN=...`
   - `TWILIO_PHONE_NUMBER=...`

---

## 7. Environment Variables Reference

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `JWT_SECRET` | *Required* | Secret key for signing access tokens and OTP HMACs |
| `JWT_EXPIRES_IN` | `1h` | Access token lifespan |
| `REFRESH_TOKEN_EXPIRES_IN` | `7d` | Refresh token lifespan string |
| `REFRESH_TOKEN_EXPIRY_DAYS` | `7` | Refresh token database TTL days |
| `MOCK_OTP` | `false` | Enables test mock OTP (*must be false in production*) |
| `OTP_EXPIRY_MINUTES` | `5` | Lifespan of an unverified OTP |
| `OTP_MAX_ATTEMPTS` | `3` | Maximum failed verification attempts before invalidation |
| `OTP_RATE_LIMIT_MINUTES` | `10` | Sliding window for OTP request rate limits |
| `OTP_RATE_LIMIT_MAX_REQUESTS` | `5` | Maximum OTP requests per phone number within window |
| `SMS_PROVIDER` | `mock` / `console` | Selected SMS dispatch engine |

---

## 8. API Endpoint Reference

### 8.1 Request OTP
```http
POST /api/v1/auth/otp/request
Content-Type: application/json

{
  "phoneNumber": "9845012345"
}
```
**Response (HTTP 200):**
```json
{
  "success": true,
  "message": "If the phone number is valid, an OTP has been dispatched."
}
```

---

### 8.2 Verify OTP & Authenticate
```http
POST /api/v1/auth/otp/verify
Content-Type: application/json

{
  "phoneNumber": "9845012345",
  "otp": "481920",
  "name": "Ramesh Kumar"
}
```
**Response (HTTP 200):**
```json
{
  "success": true,
  "message": "Authentication successful",
  "data": {
    "user": {
      "id": "64f1a2b3c4d5e6f7a8b9c0d1",
      "name": "Ramesh Kumar",
      "phoneNumber": "+919845012345",
      "role": "PASSENGER",
      "isPhoneVerified": true
    },
    "tokens": {
      "accessToken": "eyJhbGciOi...",
      "refreshToken": "4a7f012b...",
      "expiresIn": "1h"
    }
  }
}
```

---

### 8.3 Refresh Access Token
```http
POST /api/v1/auth/token/refresh
Content-Type: application/json

{
  "refreshToken": "4a7f012b..."
}
```
**Response (HTTP 200):**
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOi...",
    "refreshToken": "8b9e441c...",
    "expiresIn": "1h"
  }
}
```

---

### 8.4 Logout Current Session
```http
POST /api/v1/auth/logout
Content-Type: application/json

{
  "refreshToken": "8b9e441c..."
}
```
**Response (HTTP 200):**
```json
{
  "success": true,
  "message": "Successfully logged out."
}
```

---

### 8.5 Logout All Sessions
```http
POST /api/v1/auth/logout-all
Authorization: Bearer <accessToken>
```
**Response (HTTP 200):**
```json
{
  "success": true,
  "message": "All sessions successfully revoked (3 sessions ended)."
}
```

---

### 8.6 Get Current User Profile
```http
GET /api/v1/me
Authorization: Bearer <accessToken>
```
**Response (HTTP 200):**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "64f1a2b3c4d5e6f7a8b9c0d1",
      "name": "Ramesh Kumar",
      "phoneNumber": "+919845012345",
      "role": "PASSENGER",
      "isPhoneVerified": true,
      "isActive": true
    }
  }
}
```

