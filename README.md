**English** | [繁體中文](./README.zh-TW.md)

# Capybara vs Harp Seal

A parabolic artillery battle game set on a sunny coastal boardwalk, featuring a Capybara throwing Oranges against a Harp Seal throwing Small Fish across a central sandcastle. Play **Solo vs CPU**, **Local 2P**, or **Online P2P** with friends across devices using zero-cost WebRTC room codes.

## Features

- **3 Play Modes**:
  - **Solo vs CPU**: Choose either **P1 Capybara** or **P2 Harp Seal** (click again to deselect/switch), and the CPU controls the opposite side with wind-aware ballistic aiming and tactical item usage.
  - **Local 2P**: Pass-and-play on the same device with zero network setup.
  - **Online P2P (Multi-Room Concurrent)**: Each match runs on its own PeerJS/WebRTC room with a unique 6-character code, allowing dozens of pairs to battle online simultaneously. The room host can pick **either** Capybara (P1) or Harp Seal (P2) when creating a room (or deselect before starting), and the joining guest automatically takes the other animal.
- **Parabolic Physics, Hit Zones & Full-Round Wind**: Hold pointer or `Space` to charge throw power at a fixed 50° launch angle. Wind shifts once per full round (after both P1 and P2 act). Impact damage varies by anatomical hit zone: **Head = 30 HP** (48 with Power Attack), **Body = 20 HP** (32 with Power Attack), and **Rear / Tail = 15 HP** (24 with Power Attack).
- **Tactical Items (1 use each per match)**:
  - **Double Shot**: Fires 2 sequential projectiles in one turn.
  - **Power Attack**: Deals 1.6x zone damage (`48 / 32 / 24`) on direct hit with an enhanced projectile aura.
  - **Heal**: Restores +30 HP (up to max HP) and ends the turn immediately.
- **Coastal Sound Effects & Tactile Polish**: Lightweight Web Audio SFX (`throw`, `hit`, `power_hit`, `blocked`, `heal`, `wind`, `victory`) with a persistent HUD mute button, impact screen shake, hit/sand/heal particles, and animated sky breeze streaks.
- **Deterministic Online Sync**: Fixed-timestep physics (`1/60s`) paired with a host-authoritative Mulberry32 PRNG seed keeps trajectories, wind, items, and HP synchronized across both browsers via PeerJS (`0.peerjs.com`) + WebRTC DataChannel.
- **Bilingual UI**: Instant runtime switching between Traditional Chinese (default) and English.
- **Responsive 16:9 Stage**: Fixed `1280x720` logical canvas scaled proportionally to fit desktop and mobile screens, with 8-frame sprite-sheet animations and geometric fallbacks.

## Controls

- **Charge & Throw**: Press and hold anywhere on the canvas (mouse/touch) or hold `Space`, then release to throw on your turn.
- **Use Items**: Click any available item button on your player card before charging.
- **Mode Switching**: Open **Mode / Online** in the top HUD at any time to switch between Solo vs CPU, Local 2P, Create Room, or Join Room.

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

- `src/config/gameConfig.ts` — Centralized physics, AI, character, sprite-sheet, item, and network constants.
- `src/core/physics.ts` — DOM-free analytical projectile kinematics, wind acceleration, and anti-tunneling collision detection.
- `src/core/gameState.ts` — Turn-based state machine, item inventory, volley scheduling, win/loss resolution, and `AiTurnController`.
- `src/core/network.ts` — Transport-agnostic protocol validation, room code utilities, Mulberry32 seeded PRNG, `OnlineMatchSync`, and `PeerJS` WebRTC implementation.
- `src/core/audio.ts` — Web Audio SFX preloader, autoplay unlock, mute persistence, and state-transition cue detector (`src/assets/audio/`).
- `src/components/GameCanvas.ts` — Canvas 2D sprite-sheet renderer, fallback vector rendering, and input locks.
- `src/components/GameHUD.ts` & `src/components/LobbyModal.ts` — Bilingual HUD, 3-mode lobby with animal pickers, and disconnect handling.
- `src/i18n/` — Localization controller (`useLanguage().target()`) with strict key parity between `zh-TW.ts` and `en.ts`.

## Deployment (GitHub Pages)

Pushing to `main` triggers [.github/workflows/deploy.yml](./.github/workflows/deploy.yml) to run `typecheck`, `test`, and `build` (`vite build --base=./`), then publish `./dist` to GitHub Pages automatically. Make sure **Settings → Pages → Source** is set to **GitHub Actions** in your repository.

> **Note on NAT / Firewalls**: Free P2P WebRTC uses public STUN servers (`stun.l.google.com:19302`) with no paid TURN relay. Home Wi-Fi and most mobile networks connect directly; strict corporate/symmetric NAT firewalls may time out.
