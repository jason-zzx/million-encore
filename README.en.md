# MILLION ENCORE!

[简体中文](./README.md) | English

**An Unofficial Side-Scrolling Turn-Based Squad RPG Roguelike Fan Game Set in the 765 Theater**

A pure client-side, single-player web fan game inspired by *THE iDOLM@STER MILLION LIVE!*. When the 765 Theater's stage scripts run wild across time and space, the Producer leads an idol squad through alternate-world productions—recruiting allies along branching routes, weaving camp synergies with melody resonances, defeating rampaging monsters, and delivering the final Encore!

---

## Key Features

- **Frontline / Bench Tactical Rotation**: Each idol has a `1 AP` standard skill and a `2 AP` signature skill. Freely adjust frontline order and swap with bench members in battle to activate passive **Bench Auras** and recover HP off-stage.
- **Camp × Resonance Dual-Axis Combat**:
  - **Camp Synergies**: Build team archetypes across `Princess`, `Fairy`, and `Angel`;
  - **3-Slot Resonance Track**: Skills push `Vo` / `Da` / `Vi` notes onto the track. Filling all 3 slots triggers a mono-color burst or **Tri-Attribute Concerto (`Vo + Da + Vi`)** to interrupt enemy charged ultimates.
- **Unit Cut-in Ultimates & Deck/Squad Building**: Features **21 playable idols** (4 classic trio starter squads + 9 in-run recruitable allies, all with 3★ awakenings), **21 zero-missing-member official unit synergies & Cut-in ultimates** (including 3-member partial tiers for 5-member units), **26 theater relics** (including 4 unique starter relics and 3 high-risk trade-off relics), and **8 consumable Producer Tactical Pocket Cards**.
- **Dual Difficulty & Multi-Act Tour**: Clearing Normal Mode (3 Acts) permanently unlocks **Million Mix (MM) Mode** (4-Act true ending, 50% Encore personal bursts, and escalated enemy mechanics), complete with local browser saves, a collection codex, and shareable run summary poster export.

---

## Tech Stack

- **Frontend & Engine**: React 19 · TypeScript · Vite 6 · HTML5 Canvas (client-only; saves stored in `localStorage`)
- **Testing**: Vitest
- **Offline Asset Pipeline**: Python + Pillow (`scripts/`)

---

## Quick Start

Prerequisites: Node.js and `pnpm` (configured with `pnpm@11.9.0`).

```bash
# Install dependencies
pnpm install

# Start the development server
pnpm dev

# Type-check and build for production
pnpm build

# Preview the production build
pnpm preview

# Run unit tests
pnpm test

# Rebuild runtime sprite atlases and TS manifest from assets/sprites/
pnpm build:atlases
```

---

## Project Structure

```text
src/
├── assets/      # Packed runtime sprite atlases, map & title backgrounds (hashed by Vite)
├── engine/      # Pure functional battle engine, branching map generator, localStorage saves
├── data/        # Idols, synergies, tactical cards, relics, acts, enemies, atlas manifest, story
├── components/  # Side-scrolling Canvas battle stage, adventure map, modals, and UI
└── utils/       # Runtime atlas loader, run share poster generator, and helpers
assets/sprites/  # Source pixel-art sprites (idols, enemies, relics, cards, training icons)
scripts/         # Offline pixel-art processing and sprite-atlas packing scripts
docs/design.md   # Detailed game design & architecture document (in Chinese)
```

---

## License & Fan-Work Disclaimer

This repository uses **split licensing** between original source code and game assets / third-party IP. See [ASSETS_LICENSE.md](./ASSETS_LICENSE.md) for full details:

- **Original Source Code** (original code in `src/`, `scripts/`, and build configs): Licensed under **[GPL-3.0-only](./LICENSE)**.
- **Third-Party IP & Fan-Art Assets**: This is an **unofficial, non-profit fan game** with no affiliation with **Bandai Namco Entertainment Inc.**. All pixel art in this repository is independently created original fan art (without scaling, tracing, or adapting official artwork or logos); character names, worldbuilding text, and character/mascot likenesses remain subject to the original rights holders' intellectual property, are excluded from the open-source license, and **must not be used commercially, resold, or monetized**.
- **Original Non-IP Generic Art Assets**: Licensed under **CC BY-NC-SA 4.0**.

## Credits

- Original Work: *THE iDOLM@STER MILLION LIVE!* © Bandai Namco Entertainment Inc.
- Additional design notes are available in [docs/design.md](./docs/design.md).
