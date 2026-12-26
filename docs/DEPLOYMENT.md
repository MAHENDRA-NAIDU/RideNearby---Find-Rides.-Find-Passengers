# RideNearby Production Deployment Guide

## 1. Recommended Hosting Topology

| Component | Root Directory | Recommended Host | Notes |
|---|---|---|---|
| **Backend API + Socket.IO** | `backend/` | Render / Railway / Docker VPS | Persistent Node process required for Socket.IO WebSockets |
| **Passenger & Driver PWA** | `frontend/passenger/` | Vercel / Netlify | Static Vite build with SPA rewrites in `vercel.json` |
| **Admin Portal** | `frontend/admin/` | Vercel / Netlify | Static Vite build with SPA rewrites in `vercel.json` |
| **Database** | — | MongoDB Atlas | M0+ cluster with `2dsphere` & unique indexes |
| **Socket.IO Scaling (Optional)** | — | Upstash / Redis | Set `REDIS_URL` to enable `@socket.io/redis-adapter` across multiple backend instances |

---

## 2. Production Security Invariants

`backend/src/server.ts` calls `config.validateProductionSecurity()` on startup. When `NODE_ENV=production`, the server **refuses to boot** if any of these fail:
- `MOCK_OTP` must be `false`
- `SMS_PROVIDER` must not be `mock`
- `JWT_SECRET` must be at least 32 characters
- `CORS_ORIGINS` must list exact HTTPS origins (wildcard `*` is blocked)

---

## 3. Deploy Backend (Render Blueprint or Docker)

### Option A: Render Blueprint
1. Push the repository to GitHub.
2. In Render, choose **New -> Blueprint** and select the repo (`render.yaml` is at the repo root).
3. Fill in the secret environment variables (`MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGINS`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `GOOGLE_CLIENT_ID`, `CLOUDINARY_*`).
4. Render will run `npm ci && npm run build`, start `npm start`, and poll `/health/ready`.

### Option B: Docker
```bash
docker build -t ridenearby-backend ./backend
docker run -d -p 3000:3000 --env-file ./backend/.env ridenearby-backend
```

---

## 4. Deploy Frontends (Vercel)

Deploy **two separate Vercel projects** from the same repo:

1. **Passenger & Driver App**
   - Root Directory: `frontend/passenger`
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Environment Variables:
     - `VITE_API_BASE_URL=https://<your-backend-domain>`
     - `VITE_SOCKET_URL=https://<your-backend-domain>`
     - `VITE_MAPBOX_ACCESS_TOKEN=<your-mapbox-public-token>`
     - `VITE_MAP_TILE_URL=<your-mapbox-tile-url>`
     - `VITE_MAP_TILE_ATTRIBUTION=<your-attribution>`
     - `VITE_GOOGLE_CLIENT_ID=<your-google-oauth-client-id>`

2. **Admin Portal**
   - Root Directory: `frontend/admin`
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Environment Variables:
     - `VITE_API_BASE_URL=https://<your-backend-domain>`

---

## 5. Post-Deploy Verification Checklist

1. **Health & DB Readiness**:
   - `GET https://<backend>/health` returns `{ "status": "ok", "uptimeSeconds": ... }`
   - `GET https://<backend>/health/ready` returns `200` with `{ "status": "ready", "database": "connected" }`
2. **CORS & Google OAuth**:
   - Add both Vercel production URLs to backend `CORS_ORIGINS` (comma-separated, no trailing slash).
   - Add the Passenger Vercel URL to **Google Cloud Console -> OAuth 2.0 Client -> Authorized JavaScript origins**.
3. **Structured Logs & Request Tracing**:
   - Every response includes `X-Request-Id`.
   - In `NODE_ENV=production`, `app.ts` emits JSON access logs (`level`, `requestId`, `method`, `path`, `statusCode`, `durationMs`, `timestamp`).
4. **CI/CD**:
   - `.github/workflows/ci.yml` automatically runs backend typecheck, build, and Jest tests plus both frontend builds on pushes/PRs to `main`/`master`.
