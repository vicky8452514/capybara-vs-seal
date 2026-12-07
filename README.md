**English** | [繁體中文](./README.zh-TW.md)

# Capybara vs Harp Seal

[![Deploy to GitHub Pages](https://github.com/vicky8452514/capybara-vs-seal/actions/workflows/deploy.yml/badge.svg)](https://github.com/vicky8452514/capybara-vs-seal/actions/workflows/deploy.yml)

A sunny coastal turn-based parabolic artillery battle game where **P1 Capybara** (on the left wooden boardwalk, throwing Oranges) faces off against **P2 Harp Seal** (on the right sandy shore, throwing Small Fish) across a central sandcastle.

**[Play Online Now (GitHub Pages)](https://vicky8452514.github.io/capybara-vs-seal/)**

---

## Highlights

- **3 Play Modes**:
  - **Solo vs CPU**: Choose **P1 Capybara** or **P2 Harp Seal** (click again to deselect or switch). The CPU controls the opposite animal with wind- and obstacle-aware parabolic planning (~30% balanced hit accuracy) and tactical item usage.
  - **Local 2P**: Pass-and-play on the same device with zero network setup.
  - **Online P2P (Multi-Room Concurrent)**: Serverless cross-device play powered by PeerJS + WebRTC DataChannel. Every match uses an independent 6-character room code (`?room=XXXXXX`), allowing dozens of pairs to battle online at the same time. The host can freely choose either Capybara or Harp Seal (or deselect before creating the room), and the guest automatically takes the other side.
- **Anatomical Hit-Zone Damage & Full-Round Wind**: Fixed 50° launch angle with hold-to-charge power. Wind shifts once per full round (`-10` to `+10`) after both P1 and P2 finish their turns. Impact damage depends on where the projectile hits.
- **Tactical Items**: Each player starts every match with 1× **Double Shot**, 1× **Power Attack**, and 1× **Heal**.
- **Coastal Audio & Tactile Polish**: 7 lightweight Web Audio `.wav` sound effects with automatic first-gesture unlock and a persistent mute button, plus impact screen shake, hit/sand/heal particles, animated sky breeze streaks, and a 3-dot launch guide.
- **Deterministic Online Sync**: Fixed-timestep physics (`1/60s` simulation, `1/120s` anti-tunneling collision sub-steps) and a host-seeded Mulberry32 PRNG ensure trajectories, wind shifts, items, and HP stay 100% synchronized over minimal action messages.
- **Online P2P Reactions & Chat**: During Online P2P battles, use the bottom-right OpenMoji picker (20 bundled color SVG reactions) to pop animated emoji bubbles above your animal, or expand the collapsible chat drawer to message your opponent in real time without blocking canvas charging.
- **Bilingual UI & Responsive 16:9 Stage**: Instant runtime switching between Traditional Chinese (default) and English on a proportionally scaled `1280×720` logical canvas with 8-frame sprite-sheet animations and automatic geometric fallbacks.

---

## Gameplay Mechanics

### Characters & Arena

| Side | Character | Weapon | Starting Position | Max HP |
| :--- | :--- | :--- | :--- | :---: |
| **P1** | Capybara | Orange | Left wooden boardwalk (facing right) | 100 |
| **P2** | Harp Seal | Small Fish | Right sandy coast (facing left) | 100 |
| **Center** | Sandcastle | Obstacle | Central sandy beach (`x = 640`) | Blocks projectiles |

### Hit-Zone Damage

Both Capybara and Harp Seal share symmetric anatomical hit zones (evaluated with `Head > Body > Rear / Tail` priority):

| Hit Zone | Normal Hit | Power Attack (`1.6×`) |
| :--- | :---: | :---: |
| **Head (Critical)** | `-30 HP` | `-48 HP` |
| **Body (Direct Hit)** | `-20 HP` | `-32 HP` |
| **Rear / Tail (Glancing)** | `-15 HP` | `-24 HP` |

### Tactical Items (1 Use Each per Match)

| Item | Effect | Turn Behavior |
| :--- | :--- | :--- |
| **Double Shot** | Fires 2 consecutive projectiles (`0.25s` apart) with the same charge power | Activates as a buff before throwing (click again to cancel) |
| **Power Attack** | Multiplies hit-zone damage by `1.6×` (`48 / 32 / 24`) with energized aura | Activates as a buff before throwing (click again to cancel) |
| **Heal** | Restores `+30 HP` (capped at `100 HP`) with healing sparkles | Triggers immediately and ends the current turn |

---

## Controls & Online Quick Start

### Controls

- **Charge & Throw**: Press and hold anywhere on the canvas (mouse or touch) or hold `Space` on your turn; release to throw.
- **Use Items**: Click an available item button on your player card before charging.
- **Audio Mute**: Click the speaker button (`🔊` / `🔇`) in the top HUD bar; preference is saved in `localStorage`.
- **Language Toggle**: Click the language button in the top HUD bar to switch between Traditional Chinese and English immediately.
- **Switch Mode / Restart**: Click **Mode / Online** to change play modes at any time, or **Restart** to begin a fresh match.
- **Online Reactions & Chat (P2P Only)**: Click the OpenMoji icon button at the bottom-right to send a floating character reaction bubble, or click **Chat** to open the collapsible P2P chat drawer.

### Playing Online with a Friend

1. Open [the live game](https://vicky8452514.github.io/capybara-vs-seal/) and select **Online P2P** in the mode modal (or click **Mode / Online** in the HUD).
2. **Host**: Pick **P1 Capybara** or **P2 Harp Seal** and click **Create Room** to generate a 6-character code and shareable invite link (`?room=XXXXXX`).
3. **Guest**: Open the invite link directly, or switch to the **Join Room** tab and enter the 6-character code.
4. Once both peers connect over WebRTC, the match starts immediately with synchronized wind, turns, items, and HP.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Language & Build | TypeScript 5.8 (strict mode), Vite 6 (`--base=./`) |
| Rendering & Audio | HTML5 Canvas 2D (8-frame sprite sheets + vector fallback), Web Audio API |
| Online Networking | PeerJS (`peerjs`) + WebRTC DataChannel + Google public STUN |
| Testing | Node.js 22+ native test runner (`node --test tests/physics.test.ts`) |
| Hosting & CI/CD | GitHub Actions (`.github/workflows/deploy.yml`) → GitHub Pages |

---

## Project Structure

```text
capybara-vs-seal/
├── ARCHITECTURE_AND_RULES.md     # Architecture constraints, asset specs, and phased plan
├── .github/workflows/deploy.yml  # GitHub Actions build, test, and Pages deployment
├── README.md                     # English documentation (default)
├── README.zh-TW.md               # Traditional Chinese documentation
├── index.html                    # Application entry HTML
├── package.json                  # Scripts and dependencies
├── src/
│   ├── main.ts                   # Entry point, fixed-step loop, audio & network wiring
│   ├── config/
│   │   └── gameConfig.ts         # Centralized physics, hit zones, AI, sprites, audio, P2P & OpenMoji config
│   ├── core/
│   │   ├── physics.ts            # Pure analytical kinematics, wind acceleration & hit-zone collision
│   │   ├── gameState.ts          # Turn state machine, items, volley queue & AiTurnController
│   │   ├── network.ts            # Protocol validation, room codes, Mulberry32 PRNG & PeerJS sync
│   │   └── audio.ts              # Web Audio SFX preloader, unlock, mute storage & cue detector
│   ├── i18n/
│   │   ├── useLanguage.ts        # Reactive localization controller (useLanguage().target())
│   │   ├── zh-TW.ts              # Traditional Chinese locale (default)
│   │   └── en.ts                 # English locale (strict key parity)
│   ├── components/
│   │   ├── GameCanvas.ts/.css    # 16:9 Canvas renderer, sprite clips, emoji bubbles, particles & input locks
│   │   ├── GameHUD.ts/.css       # Player cards, wind banner, item buttons & utility bar
│   │   ├── LobbyModal.ts/.css    # 3-mode lobby, animal pickers, room pairing & disconnect modal
│   │   └── OnlineChat.ts/.css    # Online P2P OpenMoji reaction picker & collapsible chat drawer
│   └── assets/
│       ├── characters/           # 1024×512 (4×2, 256×256/frame) transparent PNG sprite sheets
│       ├── weapons/              # 256×128 (4×2, 64×64/frame) transparent PNG sprite sheets
│       ├── backgrounds/          # 1280×720 WebP arena background & 256×256 PNG sandcastle
│       ├── emojis/               # 20 curated OpenMoji color SVG reaction icons (CC BY-SA 4.0)
│       └── audio/                # 7 synthesized 16-bit PCM .wav sound effects
└── tests/
    └── physics.test.ts           # Pure-code tests (physics, hit zones, AI, i18n, assets, audio, sync)
```

---

## Local Development

### Prerequisites

- **Node.js 22+** and **npm**

### Setup & Commands

```bash
git clone https://github.com/vicky8452514/capybara-vs-seal.git
cd capybara-vs-seal
npm install

npm run dev        # Start local Vite dev server
npm run typecheck  # Run strict TypeScript check (tsc --noEmit)
npm test           # Run all 34 pure-code unit, asset, audio & P2P sync tests
npm run build      # Typecheck and build ./dist with relative asset paths (--base=./)
npm run preview    # Preview the production build locally
```

---

## Deployment (GitHub Pages)

Every push to `main` triggers [.github/workflows/deploy.yml](./.github/workflows/deploy.yml) to:

1. Install dependencies with `npm ci` on Node.js 22.
2. Run `npm run typecheck` and `npm test`.
3. Build `./dist` via `npm run build` (`vite build --base=./`, ensuring subpath asset compatibility).
4. Publish `./dist` to GitHub Pages.

To deploy from a fork, enable **Settings → Pages → Source → GitHub Actions** in your repository settings.

> **Note on NAT / Firewalls**: Free P2P WebRTC uses PeerJS public signaling (`0.peerjs.com`) and Google public STUN servers (`stun.l.google.com:19302`) without a paid TURN relay. Home Wi-Fi and most mobile networks connect directly; strict corporate firewalls or symmetric NAT networks may experience connection timeouts. Because `src/core/network.ts` decouples transport behind an abstract interface, a WebSocket relay (e.g., Cloudflare Workers) can be swapped in later without changing game logic.

---

## Changelog

Listed from newest to oldest:

### 2026-12-05
- **Online P2P OpenMoji Reactions & Collapsible Chat**: Added a 20-icon bundled OpenMoji reaction picker (with animated speech bubbles above Capybara/Seal) and a collapsible real-time P2P chat drawer featuring unread badges, collapsed toast previews, Spacebar input isolation, send throttling, and desktop/mobile responsive docking.

### 2026-12-02
- **Narrow-Screen HUD Layout Fix**: Moved the wind indicator panel below player item bars on narrow screens to keep controls uncluttered.

### 2026-12-01
- **Mobile & Narrow-Viewport Responsive Polish**: Improved portrait/landscape mobile layouts while preserving the fixed `16:9` arena aspect ratio.
- **Documentation Expansion**: Expanded bilingual READMEs with gameplay tables, live GitHub Pages link, and architecture overview.

### 2026-11-30
- **Phase 5 — Audio, Hit Zones & Tactile Polish**: Added 7 synthesized Web Audio `.wav` sound effects with persistent mute toggle, anatomical hit-zone damage (Head `-30` / Body `-20` / Rear-Tail `-15`), impact screen shake, hit/sand/heal particles, sky wind streaks, and 3-dot launch guide.
- **Solo vs CPU Mode & Flexible P2P Host Selection**: Added Solo vs CPU mode (~30% balanced hit accuracy and tactical item AI), flexible animal selection when hosting P2P rooms, and HUD refinements.
- **Phase 4 — Free Online P2P & GitHub Pages Deployment**: Implemented serverless WebRTC P2P multiplayer via PeerJS with 6-character room codes, `?room=` invite links, deterministic Mulberry32 wind sync, 3-mode lobby modal, bilingual READMEs, and automated GitHub Pages deployment.
- **Phase 3 — Coastal Art & 8-Frame Sprite Animations**: Integrated 8-frame sprite-sheet animations for Capybara, Harp Seal, Orange, and Small Fish, coastal arena background, central sandcastle obstacle, shadow/spacing polish, and geometric fallbacks.

### 2026-11-29
- **Phase 2 — Full 2P Turn Loop & Tactical Items**: Implemented P1/P2 turn switching, full-round wind refresh, Double Shot / Power Attack / Heal items, win/loss overlay, and bilingual HUD.
- **Phase 1 — MVP Core Physics & Canvas**: Established project skeleton, deterministic parabolic kinematics with wind and anti-tunneling collision detection, `1280×720` scaled canvas, and `zh-TW` / `en` localization controller.

---

## Attribution

- Emoji reaction graphics are provided by [OpenMoji](https://openmoji.org/) – the open-source emoji and icon project, licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
