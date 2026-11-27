# Home Safe (Safe-Ride Dispatch)

Collect ride requests after a work party, batch riders into shuttle departures along fixed lines, allocate taxi vouchers within budget, pair walk-home buddies, and chase a "home safe" confirmation from everyone.

![Screenshot](apps/home-safe/docs/screenshot.png)


## This repository

```text
apps/home-safe/   the app: React + Vite frontend, Rayfin data model (rayfin/), tests, demo walkthrough
shared/         shared package (@x10/shared): data store, sign-in runtime, UI kit, charts
tools/          deploy, seed, SQL and secrets-check scripts
```

Quick start (no Fabric tenant needed, runs in demo mode with sample data):

```bash
npm install
npm run dev
```

## The problem & duty-of-care standard

After an event, a static shuttle sign-up sheet does not show who rides when, how many taxi vouchers the budget covers, or whether everyone actually arrived home. Home Safe enforces explicit transport rules:

- **Shuttle batching:** 20-minute batching window, fixed seat capacity, and a 45-minute maximum in-vehicle ride time.
- **Taxi vouchers:** hard budget cap with deterministic priority (after-midnight, travelling alone, accessibility notes) and visible dollar shortfall.
- **Walk-home buddy rule:** after 22:00, a walk-buddy rider without a same-zone partner within 15 minutes is flagged alone and offered a shuttle or voucher.
- **Safe-arrival escalation:** riders without confirmation within 30 minutes of ETA escalate to the dispatcher.
- **Designated driver rule:** drivers cannot hold a shuttle seat or voucher, and trip drivers cannot ride on another trip departing within 60 minutes.

## What it looks like

The home centrepiece is the **dispatch compass** — a polar night compass centred on the venue doorway with 15, 30, and 45 minute travel-time rings. Shuttle lines radiate as glowing lantern spokes with segmented departure capsules, while taxi vouchers branch off as amber arcs and overdue riders pulse amber at their station.

- **Lenses (1–5):** Waiting, Trip load, Vouchers, Safe arrival, Departure time.
- **Tools:** Timetable, Taxi rank, Dispatcher's board, Request a ride, Text me when home, About.
- **Fallbacks:** Full SVG renderer (works with `?nowebgl`), reduced-motion support, and an accessible List view toggle.

## Prerequisites

- Microsoft Fabric Apps workload enabled in a workspace on a capacity
- Edit permission in the target workspace
- Node.js 20+

## Run locally

```bash
# From repo root
npm install

# Demo mode (in-memory store with deterministic seed and persona switcher)
cd apps/home-safe
npm run dev

# Fabric local dev mode
npm run dev:fabric
```

## Deploy

```bash
cd apps/home-safe
npx rayfin up --workspace-id <your-workspace-id>
```

## Seed

```bash
cd apps/home-safe
npm run seed:fabric -- --admin-email you@org.com
```

The first persona (`Dispatcher`) is an admin in demo mode. In Fabric mode, assign the admin email during seeding.

## How it works

| Entity | Purpose | Row-level security |
| --- | --- | --- |
| `NightPlan` | Party end time, last shuttle, seat cap, voucher budget & cap | Read all authenticated; create/update/delete `claims.sub.eq(item.dispatcherSub)` |
| `Zone` | Stops along shuttle lines with travel minutes and grid coords | Read all authenticated; create/update/delete `claims.sub.eq(item.dispatcherSub)` |
| `Request` | Rider's mode, zone, departure time, status, and home-safe timestamp | Read all authenticated (UI/domain scoped for riders); create/update/delete `claims.sub.eq(item.riderSub)` |
| `Trip` | Scheduled and rolling shuttle departures | Read all authenticated; create/update/delete `claims.sub.eq(item.dispatcherSub)` |

Pure rules live in `src/domain/rules.ts` with thresholds in `src/domain/config.ts`. All data access goes through `src/domain/dispatch.ts`.

## Known limits

- Rayfin's row policy DSL does not support admin-role bypass on `Request` read/update; dispatcher assignment and rider-only read filtering are enforced in domain functions and UI views.
- SMS/push notifications are represented as the in-app "Text me when home" check-in workflow rather than an external SMS gateway.

## Later

- Optional webhook integration for automated SMS check-in reminders.
- Multi-venue night plans for regional events.

## Gallery

**Title:** 12 Days of Fabric Apps: Day 5.3 – Home Safe

**Blurb:** Built for AI at Work, Home Safe replaces frantic end-of-night spreadsheets with a live polar dispatch compass. Collect ride requests, batch shuttles within a forty-five-minute ride cap, allocate taxi vouchers by priority without blowing the budget, pair walk-home buddies after ten, and spot overdue arrivals pulsing amber at their stop. Switch from dispatcher to rider view for a calm one-tap "I'm home safe" check-in on any phone.

**Tags:** `Partner | 12 Days of Fabric Apps`

## License

MIT. See [LICENSE](LICENSE).
