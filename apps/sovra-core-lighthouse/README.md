# XORAS: Project Infrastructure

A development environment for the Vanguard Engine and related project assets.

## Tech Stack
- **Frontend:** Next.js 15 (Static Export)
- **Database:** SQLite (via better-sqlite3)
- **Styling:** Tailwind CSS / Vanilla CSS
- **Scripts:** TypeScript (Node v24+)

## Vanguard Components
- `/src/app`: Project dashboard and management interface.
- `/src/scripts`: Data management and synchronization scripts.
- `vanguard-demo.html`: Vanguard Engine 3D demo.

## Setup & Execution
1. **Install Dependencies:** `npm install`
2. **Local Development:** `npm run dev`
3. **Build Static Site:** `npm run build`
4. **Deploy Preview:** `npm run deploy` (Surge)

## Data Synchronization
Run `npm run sync:treasury` to update the static `treasury.json` from the local SQLite database (`xoras_sovereign.db`).
