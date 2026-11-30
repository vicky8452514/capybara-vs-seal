**English** | [繁體中文](./README.zh-TW.md)

# Capybara vs Harp Seal

A 2-player turn-based parabolic artillery battle game set on a sunny coastal boardwalk, featuring a Capybara throwing Oranges against a Harp Seal throwing Small Fish across a central sandcastle. Play locally on one device or challenge a friend online via zero-cost WebRTC P2P room codes.

## Features

- **Parabolic Physics & Full-Round Wind**: Hold pointer or `Space` to charge throw power at a fixed 50° launch angle. Wind shifts once per full round (after both P1 and P2 act), rewarding trajectory calculation.
- **Tactical Items (1 use each per match)**:
  - **Double Shot**: Fires 2 sequential projectiles in one turn.
  - **Power Attack**: Deals 1.6x damage on direct hit with an enhanced projectile aura.
  - **Heal**: Restores +30 HP (up to max HP) and ends the turn immediately.
- **Free Cross-Device Online Play (WebRTC P2P)**:
  - Host (**P1 Capybara**) creates a room to receive a **6-character pairing code** and one-click `?room=...` invite link via PeerJS public signaling (`0.peerjs.com`) and WebRTC DataChannel.
  - Guest (**P2 Harp Seal**) enters the code or opens the invite link to connect directly.
  - Deterministic fixed-timestep physics (`1/60s`) paired with a host-authoritative PRNG seed keeps trajectories, wind, items, and HP synchronized across both browsers.
- **Bilingual UI**: Instant runtime switching between Traditional Chinese (default) and English.
- **Responsive 16:9 Stage**: Fixed `1280x720` logical canvas scaled proportionally to fit desktop and mobile screens, with 8-frame sprite-sheet animations and geometric fallbacks.

## Controls

- **Charge & Throw**: Press and hold anywhere on the canvas (mouse/touch) or hold `Space`, then release to throw.
- **Use Items**: Click any available item button on the active player's card before charging.
- **Mode Switching**: Open **Mode / Online** in the top HUD at any time to switch between Local 2P, Create Room, or Join Room.

## Local Development

### Prerequisites

- Node.js 22+ and npm

### Commands

```bash
npm install
npm run dev        # Start local Vite dev server
npm run typecheck  # Run strict TypeScript check (tsc --noEmit)
npm test           # Run Node pure-code unit & sync tests
npm run build      # Typecheck and build ./dist with relative asset paths (--base=./)
npm run preview    # Preview the production build locally
```

## Architecture

- `src/config/gameConfig.ts` — Centralized physics, character, sprite-sheet, item, and network constants.
- `src/core/physics.ts` — DOM-free analytical projectile kinematics, wind acceleration, and anti-tunneling collision detection.
- `src/core/gameState.ts` — Turn-based state machine, item inventory, volley scheduling, and win/loss resolution.
- `src/core/network.ts` — Transport-agnostic protocol validation, room code utilities, Mulberry32 seeded PRNG, `OnlineMatchSync`, and `PeerJS` WebRTC implementation.
- `src/components/GameCanvas.ts` — Canvas 2D sprite-sheet renderer, fallback vector rendering, and input locks.
- `src/components/GameHUD.ts` & `src/components/LobbyModal.ts` — Bilingual HUD, matchmaking modal, and disconnect handling.
- `src/i18n/` — Localization controller (`useLanguage().target()`) with strict key parity between `zh-TW.ts` and `en.ts`.

## Deployment (GitHub Pages)

Pushing to `main` triggers [.github/workflows/deploy.yml](./.github/workflows/deploy.yml) to run `typecheck`, `test`, and `build` (`vite build --base=./`), then publish `./dist` to GitHub Pages automatically. Make sure **Settings → Pages → Source** is set to **GitHub Actions** in your repository.

> **Note on NAT / Firewalls**: Free P2P WebRTC uses public STUN servers (`stun.l.google.com:19302`) with no paid TURN relay. Home Wi-Fi and most mobile networks connect directly; strict corporate/symmetric NAT firewalls may time out.
