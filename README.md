# CocinaPOS

Offline-first Point of Sale (POS), Waiter, Kitchen Display System (KDS), and Delivery Board built with Expo and React Native.

## Overview

- **Local-first storage:** All core operational data (sales, shifts, cash movements, staff PINs, customers, open orders, tables, catalog, and printer configuration) is stored on-device in SQLite (`expo-sqlite`).
- **Private LAN multi-device sync:** Synchronize POS, Waiter, KDS, and Delivery stations over the business's local Wi-Fi network using the local native module (`modules/cocina-lan-native`) on Android/iOS builds or the Node sync hub (`scripts/lan-sync-hub.mjs`) during development.
- **Thermal printing:** Supports ESC/POS and StarPRNT thermal printers over TCP/LAN (direct from native builds or via LAN hub bridge) and Bluetooth.
- **Optional Online Menu:** Business owners can optionally publish a public web menu snapshot (store info, hours, contact links, categories, products, modifiers, and menu images) to Cloudflare Workers + R2 (`cloudflare/menu-worker` and `cloudflare/menu-web`).

## Project Structure

```text
.
├── src/
│   ├── app/                   # Expo Router screens (pos, waiter, kds, delivery, items, receipts, reports, shift, admin)
│   ├── domain/                # Pure TypeScript domain logic & unit tests (pricing, combos, kitchen, printing, sync, online-menu, shifts, reports, etc.)
│   ├── data/                  # SQLite repository, LAN sync client, thermal print service, online-menu client, native bridge & seed data
│   ├── features/              # Feature UI modules (POS, Waiter, KDS, Admin, Printing, Sync, Shift, Reports, Onboarding, etc.)
│   └── store/                 # Zustand application state (usePosStore.ts)
├── db/
│   └── schema.sql             # SQLite schema definition
├── modules/
│   └── cocina-lan-native/     # Local Expo native module (Android/iOS) for LAN sync and direct TCP/Bluetooth printing
├── scripts/
│   └── lan-sync-hub.mjs       # Local LAN WebSocket/HTTP sync hub for development and Expo Go / Web
└── cloudflare/
    ├── menu-worker/           # Cloudflare Worker API + R2/KV backend for the optional online menu
    └── menu-web/              # Public digital menu web app & license admin page
```

## Getting Started

### Prerequisites

- Node.js 18+
- npm
- Expo development build (recommended for native LAN sync and Bluetooth/TCP printing)

### Install Dependencies

```bash
npm install
```

### Environment Variables

Copy `.env.example` to `.env.local` if you want to point the app to your own Online Menu Cloudflare Worker instance (do not commit secrets):

```bash
cp .env.example .env.local
```

Variables documented in `.env.example`:
- `EXPO_PUBLIC_ONLINE_MENU_BASE_URL` — Public base URL serving the digital web menu.
- `EXPO_PUBLIC_ONLINE_MENU_API_URL` — API base URL for publishing menu snapshots.

## Commands

### App (`package.json`)

```bash
npm start            # Start the Expo dev server
npm run typecheck    # Run TypeScript check (tsc --noEmit)
npm run lint         # Run Expo ESLint checks (expo lint)
npm run test         # Run unit tests once (vitest run)
npm run lan-hub      # Start the local LAN sync hub (node ./scripts/lan-sync-hub.mjs)
```

Additional platform shortcuts: `npm run android`, `npm run ios`, `npm run web`, `npm run test:watch`.

### Online Menu Worker (`cloudflare/menu-worker`)

From `cloudflare/menu-worker/`:

```bash
npm install
npm run dev          # Run local Cloudflare Worker via Wrangler (wrangler dev)
npm run typecheck    # Run TypeScript check (tsc --noEmit)
npm run deploy       # Deploy Worker to Cloudflare (wrangler deploy)
```

See [cloudflare/menu-worker/README.md](cloudflare/menu-worker/README.md) for R2 bucket, KV namespace, and `ADMIN_SECRET` deployment setup.

## Privacy

See [PRIVACY.md](PRIVACY.md) for the privacy policy and Google Play Console Data Safety summary.
