# GLOBAL LIGHTNING LIVE

A full-stack real-time lightning detection and meteorological surveillance platform built with **React, TypeScript, Vite, Tailwind CSS, MapLibre GL JS, Node.js, Express, and WebSocket**, powered by the **Vaisala Xweather Lightning API (GLD360)**.

Every detected lightning strike is rendered as an **individual custom SVG electric gold lightning bolt (`⚡`)** at its exact geographic coordinates — never circular markers, generic dots, or single oversized storm icons.

---

## Key Features

- **Custom Electric Gold SVG Lightning Bolts (WebGL Symbol Layer):** Transparent-background jagged lightning bolt silhouettes with warm golden glow (`#FFBE0B` / `#FFD43B` / `#FDE68A`), independent per-strike fresh flash animation, intensity scaling (only when reported), and age-based fading.
- **Real-Time Xweather Lightning API Integration (`GLD360`):**
  - Automatic startup entitlement detection (`Standard /closest` vs `Enterprise /within`).
  - **36-Zone Indonesia Archipelago Continuous Auto-Sweep (Sabang–Merauke):** Rolls through 36 strategically spaced 100 km zones covering Sumatra, Java, Bali, Kalimantan, Sulawesi, Nusa Tenggara, Maluku, and Papua every ~60 seconds while respecting Xweather's `100 req/min` rate limit and auto-pausing when no browsers are connected.
  - **On-Demand `Full Scan Indonesia` & `Scan Area Ini`:** Scan all 36 Indonesian zones or any 9-point viewport grid worldwide.
- **My Location (`Lokasi Saya`) Nearby Lightning Safety Monitor:**
  - Browser Geolocation API detection with reverse-geocoded city/region name.
  - 3 concentric safety range rings (**10 km Bahaya**, **25 km Siaga**, **50–100 km Waspada**) and GPS crosshair beacon.
  - Real-time safety status (`AMAN` / `WASPADA` / `SIAGA` / `BAHAYA`), nearest strike distance (Haversine), compass bearing, and flash-to-bang thunder arrival delay (`distance / 0.343 s`).
- **Interactive Global Map & Meteorological HUD:**
  - 100% API-keyless basemaps: **Dark Radar** (Esri World Dark Gray Canvas + Reference), **Satellite** (Esri World Imagery + Boundaries), and **Standard** (OpenStreetMap).
  - Layer switcher: **Lightning Bolts (Default)**, **Density Heatmap**, or **Bolts + Density**.
  - Interactive bottom **Timeline** (`LIVE`, `5m`, `15m`, `30m`, `1h`, `3h`, `24h` + Play / Pause / Replay / Scrubber).
  - **Global Location & Coordinate Search** (`Ctrl+K`), **Strike Detail Panel** (bottom sheet on mobile) with OpenStreetMap Nominatim reverse geocoding, and **Settings / Xweather API Diagnostics** modal (including an explicitly labeled `UI Test Demo Mode` when credentials are absent).

---

## Security & Secret Management

- All Xweather credentials (`XWEATHER_CLIENT_ID`, `XWEATHER_CLIENT_SECRET`) live strictly in `server/.env` (excluded via `.gitignore`).
- Credentials are **never** exposed in frontend source code, browser network requests, or Git history.
- Server logs automatically redact secrets.

---

## Local Setup

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Backend Credentials
Copy `server/.env.example` to `server/.env` and enter your Xweather API credentials:
```env
XWEATHER_CLIENT_ID=your_client_id
XWEATHER_CLIENT_SECRET=your_client_secret
PORT=3000
```

### 3. Verify Xweather Account Entitlement
```bash
npm run test:xweather
```

### 4. Build & Run
```bash
npm run build
npm run start
```
Open `http://localhost:3000`.

For development with hot reload:
```bash
# Terminal 1 (Backend API + WebSocket on :3000)
npm run dev:server

# Terminal 2 (Frontend Vite on :5173)
npm run dev:client
```

---

## Cloud Deployment (Render / Railway / VPS)

Because this application runs a **Node.js + Express + WebSocket** backend to keep `XWEATHER_CLIENT_SECRET` secure, deploy it on a Node-capable platform rather than static-only GitHub Pages.

A ready-to-use [`render.yaml`](render.yaml) is included for one-click deployment on **Render** — just set `XWEATHER_CLIENT_ID` and `XWEATHER_CLIENT_SECRET` in the Render service's Environment Variables.

Optional PostgreSQL + PostGIS archive schema is available in [`docs/postgis-schema.sql`](docs/postgis-schema.sql).
