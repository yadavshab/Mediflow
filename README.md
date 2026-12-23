# MediFlow

MediFlow is a full-stack emergency response, hospital coordination, and patient triage web application built with Next.js, React 19, Tailwind CSS, Drizzle ORM, and Cloudflare Workers (`vinext`).

## Features

- **Patient & Emergency Triage Wizard:** Guided request intake with phone verification (OTP) and offline fallback (`public/offline.html` + `public/sw.js`).
- **Nearby Facility Directory & Map:** Searchable directory of nearby medical facilities and live routing.
- **Staff & Facility Operations Portal:** Role-based access (`admin`, `hospital:*`) for managing cases, facility capacity, backups, and analytics.
- **Security Controls:**
  - AES-GCM (`256-bit`, HKDF-SHA256 per-record keys) encryption for sensitive authentication and OTP state (`app/server/crypto.ts`).
  - PBKDF2-SHA256 (`100,000` iterations) password hashing with per-credential salts and constant-time comparison (`app/server/security.ts`).
  - HMAC-signed short-lived session tokens (15-minute expiry), atomic attempt-locked rate limiting (3 attempts → 15-minute lockout), and TOTP 2FA with replay protection (`app/server/totp.ts`).
  - Strict CSRF/origin validation (`validWrite`) and HTTP security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`) applied at the Worker entrypoint (`worker/index.ts`).

## Prerequisites

- Node.js `>=22.13.0`
- `npm`

## Local Development

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/` in your browser.

## Build & Verification

```bash
npx tsc --noEmit
npm run lint
npm run build
npm start
```

## Environment Variables (Optional / Production)

- `MEDIFLOW_PII_KEY` — Base64-encoded 32-byte (256-bit) key for AES-GCM record encryption.
- `MEDIFLOW_INTEROP_KEY` — Secret key (`X-MediFlow-Interop-Key`, min 24 chars) for hospital HIS/EMR machine-to-machine sync via `/api/fhir` and `/api/hl7`.
- `MEDIFLOW_WA_PHONE_ID`, `MEDIFLOW_WA_TOKEN`, `MEDIFLOW_WA_APP_SECRET`, `MEDIFLOW_WA_VERIFY_TOKEN` — Meta WhatsApp Cloud API credentials for `/api/whatsapp` (supports `BEDS` / `HOSPITALS` live capacity queries and `TRACK` / `PASS`).
- `MEDIFLOW_PUBLIC_URL` — Public portal base URL included in WhatsApp replies.
- `MEDIFLOW_TWILIO_SID`, `MEDIFLOW_TWILIO_VERIFY_SID`, `MEDIFLOW_TWILIO_TOKEN` — Twilio Verify credentials for SMS OTP (`/api/otp`).
- `MEDIFLOW_GOOGLE_PLACES_KEY` — Optional Google Places API key for `/api/nearby` (falls back to OpenStreetMap Overpass & Delhi directory).
