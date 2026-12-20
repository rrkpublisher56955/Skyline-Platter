<div align="center">

<br />

# 🍽️ SKYLINE PLATTER

### *50+ Levels • High-Wire Culinary Stunts • Adaptive Rooftop Jazz*

[![Play Live](https://img.shields.io/badge/▶%20PLAY%20LIVE-GitHub%20Pages-ff7b29?style=for-the-badge)](https://rrkpublisher56955.github.io/Skyline-Platter/)
[![YouTube Playables](https://img.shields.io/badge/YouTube%20Playables-SDK%20v1-ff0000?style=for-the-badge&logo=youtube&logoColor=white)](https://developers.google.com/youtube/gaming/playables)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-0.186.1-111111?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)

<p>
  Balance a towering stack of porcelain plates across skyscraper tightropes.<br />
  Vault swinging lanterns, chain one-footed aerial tricks, brave stormy crosswinds, and ride a unicycle across neon rooftops.
</p>

[🎮 **Play on GitHub Pages**](https://rrkpublisher56955.github.io/Skyline-Platter/) •
[✨ **Features**](#-features) •
[🕹️ **Controls**](#-controls) •
[📺 **YouTube Playables SDK**](#-youtube-playables-sdk-v1) •
[🛠️ **Build & Run**](#-build--local-development)

</div>

---

## ✨ Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🏙️ 50+ Skyline Levels &amp; Dynamic Weather</h3>
      <ul>
        <li>Progress across themed high-wire districts from <strong>Golden Sunset</strong> to <strong>Crosswind Avenue</strong>, <strong>Slippery Rain</strong>, <strong>Stormy Gale</strong>, and <strong>Unicycle Acrobatics</strong>.</li>
        <li>Toggle <strong>Sunset / Neon Night</strong>, <strong>Stormy Weather</strong> (lightning bolts, squall reversals, super gales), and <strong>Unicycle Mode</strong> straight from the title screen.</li>
        <li>Rest on rooftop café checkpoints to bank your score and stabilize your dish stack.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🤸 Aerial Stunts, Rings &amp; Combos</h3>
      <ul>
        <li>Chain <strong>360° Flips</strong>, <strong>360° / 720° Spins</strong>, <strong>One-Footed Balance</strong>, and <strong>Lantern / Bird Vaults</strong> into high-multiplier trick combos.</li>
        <li>Thread through aerial <strong>Trick Gates</strong> to boost multipliers and unlock custom plate patterns.</li>
        <li>Cinematic slow-motion camera sweeps trigger automatically on clutch saves and multi-trick combos.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>👥 Modes, Ghosts &amp; Customization</h3>
      <ul>
        <li><strong>2P Co-op Platter:</strong> Split-screen local co-op where two chefs share one giant balancing platter.</li>
        <li><strong>Daily Challenge:</strong> Seeded daily modifier gauntlets with a dedicated daily leaderboard.</li>
        <li><strong>Ghost Race:</strong> Race against <em>Chef Marco</em>, <em>Skyline Pro</em>, <em>Daily Ace</em>, or your own recorded <em>Personal Best</em> ghost.</li>
        <li><strong>Chef Studio &amp; Plate Designer:</strong> 7 costumes, 8 hats, 4 trays, and a live 3D custom plate painter.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🎷 Adaptive Jazz, Photo &amp; VR Spectator</h3>
      <ul>
        <li><strong>Web Audio Jazz Engine:</strong> Procedural upright bass, Rhodes chords, brushed percussion, and muted brass evolve with your stack height and wobble tension.</li>
        <li><strong>Photo Mode (<code>P</code> / <code>C</code>):</strong> Free-orbit camera, presets, height/zoom sliders, and PNG snapshots.</li>
        <li><strong>VR Spectator Mode (<code>V</code>):</strong> 360° drag/gyro look across 4 vantage points with optional auto-balance and WebXR headset support.</li>
      </ul>
    </td>
  </tr>
</table>

---

## 🕹️ Controls

| Action | Desktop (Keyboard) | 2P Co-op | Mobile / Touch |
| :--- | :--- | :--- | :--- |
| **Lean / Balance** | `A` / `D` or `◀` / `▶` | P1: `A`/`D` • P2: `◀`/`▶` | Hold Left / Right half of screen |
| **Jump &amp; Mid-Air Flip** | `Space` / `W` | P1: `W` • P2: `⬆` | Tap `⬆ JUMP` / `🌀 FLIP!` |
| **Mid-Air 360° Spin** | `Q` / `E` | — | Tap `💫 SPIN!` |
| **One-Foot Balance** | `Shift` (hold) | `Shift` | Hold `🦩 1-FOOT` |
| **Unicycle Pedal** | `W` / `⬆` (tap or hold) | — | Tap / hold `🚴 PEDAL` |
| **Pause / Photo / VR** | `Esc` / `P` or `C` / `V` | `Esc` / `P` / `V` | Top-right HUD buttons |

---

## 📺 YouTube Playables SDK v1

This project is fully integrated with the **YouTube Playables SDK (`https://www.youtube.com/game_api/v1`)** and compiled as a **CSP-compliant, self-contained bundle** (no external CDN script imports).

<details>
<summary><strong>Implemented SDK APIs &amp; Certification Checklist</strong></summary>

| Category | SDK API | Implementation |
| :--- | :--- | :--- |
| **Bootstrap** | `<script src="https://www.youtube.com/game_api/v1">` | Loaded first in `index.html` `<head>` before any game script. |
| **Type Safety** | `ytgame` TypeScript declarations | Full `v1` declarations in `src/ytgame.d.ts` and wrapper in `src/ytPlayables.ts`. |
| **Lifecycle** | `ytgame.game.firstFrameReady()` | Called right after the first WebGL frame renders in `SkylinePlatterGame.animate()`. |
| **Lifecycle** | `ytgame.game.gameReady()` | Called once assets, storage, and locale finish loading (strictly after `firstFrameReady()`). |
| **Environment** | `ytgame.IN_PLAYABLES_ENV` | Forks save/load behavior between YouTube cloud save and local fallback (`src/platform.ts`). |
| **Cloud Save** | `ytgame.game.loadData()` / `saveData()` | Validates well-formed UTF-16 (`ensureWellFormedUtf16`) and enforces the `<= 3 MiB` limit with automatic payload trimming. |
| **Audio Sync** | `isAudioEnabled()` &amp; `onAudioEnabledChange()` | Synchronizes Howler + Web Audio jazz/weather/SFX buses in `src/systems/audio.ts`. |
| **System Events** | `onPause()` &amp; `onResume()` | Pauses simulation, opens pause menu if mid-run, suspends audio, and flushes save state before eviction. |
| **Locale** | `ytgame.system.getLanguage()` | Applies BCP-47 UI localization and number formatting in memory via `src/systems/i18n.ts` (never stored in cloud save). |
| **Engagement** | `ytgame.engagement.sendScore()` | Submits integer run scores on Game Over and aligns with the Game Over high-score UI. |
| **Engagement** | `ytgame.engagement.openYTContent()` | Safely wrapped in `src/ytPlayables.ts` for `VIDEO` and `PLAYABLE` content. |
| **Health** | `logError()` &amp; `logWarning()` | Wired to global `error` / `unhandledrejection` hooks, WebGL context loss, storage, and ad fallbacks. |
| **Monetization** | `requestInterstitialAd()` | Requested at post-Game Over retry/title transitions (`runTime >= 10s`) with audio/input paused. |
| **Monetization** | `requestRewardedAd(rewardId)` | Opt-in Game Over buttons for **Revive Run (+3 Plates)** (`skyline-platter-revive-run-v1`) and **2X Score Bonus** (`skyline-platter-double-score-v1`). |

</details>

---

## 📁 Project Structure

```text
Skyline_Platatter/
├── index.html                 # Root entry (YouTube Playables SDK v1 + HUD/UI)
├── dist/
│   └── bundle.js              # Self-contained esbuild bundle (Three.js + Howler + game)
├── src/
│   ├── main.ts                # Game loop, camera polish, Playables lifecycle & ads
│   ├── platform.ts            # Cloud save (ytgame.game.saveData/loadData) + milestones
│   ├── types.ts               # Core state, cosmetics, obstacles, and save schemas
│   ├── ytgame.d.ts            # YouTube Playables SDK v1 TypeScript definitions
│   ├── ytPlayables.ts         # Safe ytgame SDK bridge & UTF-16 / 3 MiB guards
│   └── systems/
│       ├── audio.ts           # Howler SFX + procedural Web Audio weather & crowd
│       ├── avatar.ts          # GLB chef/unicycle/plate rig, shatter FX & birds
│       ├── daily.ts           # Deterministic Daily Challenge generator & board
│       ├── ghost.ts           # Ghost replay recorder & opponent playback
│       ├── hud.ts             # HUD, modals, Game Over, and rewarded ad buttons
│       ├── i18n.ts            # BCP-47 locale manager powered by getLanguage()
│       ├── input.ts           # Keyboard, touch, and gamepad controls
│       ├── jazz.ts            # Adaptive multi-layer Web Audio sunset jazz engine
│       ├── pbrTextures.ts     # Procedural ceramic & brushed-metal micro-detail PBR
│       ├── physics.ts         # Inverted-pendulum tightrope balance & obstacle sim
│       ├── plateDesigner.ts   # Custom procedural plate pattern & finish painter
│       ├── vrSpectator.ts     # 360° free-look, gyro, and WebXR spectator mode
│       └── world.ts           # Skyline city, lighting, weather, chimes & fireworks
├── assets/
│   ├── audio/                 # BGM & SFX (.mp3 / .wav)
│   ├── fonts/                 # LilitaOne, VarelaRound, SpaceMono
│   ├── models/                # GLB 3D models (chef, unicycle, plate, shard, bird)
│   └── textures/              # PBR building facade & tightrope textures
├── package.json
├── tsconfig.json
└── LICENSES.txt
```

---

## 🛠️ Build & Local Development

> **Prerequisites:** Node.js `18+` and npm.

```bash
# 1. Install dependencies (Three.js, Howler, esbuild, TypeScript)
npm install

# 2. Type-check all TypeScript sources
npm run typecheck

# 3. Build the self-contained CSP-compliant bundle (dist/bundle.js)
npm run build

# 4. Serve locally (e.g. with Python or npx serve)
npx serve .
```

To validate the YouTube Playables integration, upload the packaged build (`index.html`, `dist/`, `assets/`) to the [YouTube Playables Test Suite](https://developers.google.com/youtube/gaming/playables/test_suite) or apply the Playables CSP override in Chrome DevTools.

---

## 📄 Licenses

Third-party asset and font licenses are documented in [LICENSES.txt](./LICENSES.txt).
