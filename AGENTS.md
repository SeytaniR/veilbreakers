# Veilbreakers — AI Governance & Development Rules (`AGENTS.md`)

> **MANDATORY:** Every AI agent or developer MUST read this file and `docs/ARCHITECTURE.md` before modifying any code, data catalog, or asset in **Veilbreakers**.

---

## 1. Intellectual Property & Copyright Safety (Google Play Commercial Release)
- **Veilbreakers** is an original **Dark Pulp / Urban Fantasy** IP designed for commercial release on Google Play.
- **NEVER** use copyrighted names, proper nouns, artifact names, character names, or exact proprietary symbols from *Supernatural* or any third-party franchise (e.g., *"Men of Letters"*, *"Winchester"*, *"Impala"*, *"The Colt"*, *"Angel Blade"* as named in the show, *"Demon's Trap"* specific copyrighted sigil).
- **SAFE TO USE:** Public-domain folklore, mythology, and genre tropes: vampires, werewolves, wraiths, ghouls, demons, fallen angels, witches, road motels, salt circles, cold iron, silver bullets, holy water, occult grimoires, and original Veilbreakers factions (e.g., **Order of the Codex** / **Ordem do Códice**).

---

## 2. Strict ECS Architecture & Zero God Objects
- **Entities** are plain numeric IDs managed by `src/core/ecs/World.js`.
- **Components** are pure, JSON-serializable plain objects created by factory functions in `src/core/ecs/components.js` (no methods, no DOM references, no circular refs).
- **Systems** live in `src/systems/` and:
  - Must be **headless** (zero `document`, `window`, or DOM imports).
  - Must have a single, clear responsibility (each file ideally under 250 lines).
  - Communicate side effects through `EventBus` or return explicit state/result objects.
- **NO GOD OBJECTS:** Never merge simulation, DOM rendering, persistence, and audio into a single class or file. `SimulationKernel` is only a thin facade wiring systems together.

---

## 3. Data-Driven Design & Mandatory `canBeLost` Contract
- **All gameplay content MUST live in `src/data/*.json`** so the `/admin` No-Code Studio can edit everything without code changes:
  - `config.json`, `orgTiers.json`, `archetypes.json`, `cards.json`, `monsters.json`, `items.json`, `chapterTemplates.json`, `locales/pt-BR.json`, `locales/en-US.json`.
- **Mandatory `canBeLost` flag:** Every entry in gameplay catalogs (`archetypes`, `cards`, `monsters`, `items`, `orgTiers`) and every entity loss-policy component MUST define `canBeLost: boolean`.
  - `canBeLost: true` items/hunters can be permanently lost via death, consumption, or desertion.
  - `canBeLost: false` items/relics/tier progression/bestiary entries are permanently kept across deaths and full squad wipes.
- Never hardcode balance numbers, card stats, monster tables, or procedural chapter text inside `.js` files.

---

## 4. Three-Route Isolation & Play Store Security
The application has 3 strictly separated routes:
1. **`/` (Player):** Commercial game experience. MUST NEVER display, link to, or mention `/gm` or `/admin`.
2. **`/#/gm` (Game Master):** Cheat/test sandbox overlay + live ECS inspector, gated behind `RouteGuard('gm')` (salted SHA-256 PIN).
3. **`/#/admin` (Admin Studio):** Full No-Code CRUD for all JSON catalogs and `i18n` locales, gated behind `RouteGuard('admin')` (salted SHA-256 PIN).
- **Compile-Time Stripping:** `main.js` MUST wrap dynamic imports of `GmView` and `AdminView` in a direct `if (import.meta.env.VITE_APP_FLAVOR !== 'player')` branch so `npm run build:playstore` completely tree-shakes GM and Admin code out of `dist-playstore/`.
- **Save Integrity:** Player saves use `SaveService` with schema versioning, salted tamper-detection signature, and migration support.

---

## 5. Internationalization (i18n)
- **Zero hardcoded user-facing strings** in `.js` or `.html` files (except the pre-boot fallback title).
- Every translation key added to `src/data/locales/pt-BR.json` MUST also be added to `src/data/locales/en-US.json` (verified by `npm test`).

---

## 6. Performance (60+ FPS Mobile) & Adaptive Responsive Layout
- UI and cards use HTML/CSS with GPU-composited properties (`transform`, `opacity`) — avoid animating layout properties (`top`, `left`, `width`, `height`).
- Combat VFX run on a single dedicated `<canvas>` (`VfxCanvas.js`) with a fixed object pool (zero per-frame particle allocations) and DPR capped at `2`.
- All views MUST adapt cleanly across:
  - Mobile Portrait (`< 768px` vertical)
  - Mobile Landscape (`max-height: 540px` horizontal)
  - Desktop (`>= 1024px`)

---

## 7. Code Documentation Standard
- Every `.js` module MUST begin with a `@fileoverview` JSDoc block explaining its responsibility and boundaries.
- Every exported class, function, and factory MUST include JSDoc `@param` and `@returns` annotations so future AI agents can understand contracts without reading every implementation line.
- Update `docs/CHANGELOG.md` for meaningful feature/balance/architecture updates.

---

## 8. Git & GitHub Backup Workflow (`SeytaniR`)
- Repository remote: `https://github.com/SeytaniR/veilbreakers.git` (branch `main`).
- Git user identity in this repo: `SeytaniR` (`SeytaniR@users.noreply.github.com`).
- **Commit often in atomic Conventional Commits** (`feat:`, `fix:`, `docs:`, `art:`, `refactor:`, `chore:`) only AFTER checks pass.
- Create milestone tags (`v0.x.y`) on playable milestones so backups can always be rolled back cleanly.
- Push commits and tags to `origin main` whenever remote access is available. Never force-push `main`.

---

## 9. Pre-Change & Pre-Commit AI Checklist
Before finishing ANY update:
1. Read `AGENTS.md` and `docs/ARCHITECTURE.md`.
2. Confirm no copyrighted third-party terms were introduced.
3. Confirm every new catalog entry has `canBeLost: boolean` and matching keys in `pt-BR.json` and `en-US.json`.
4. Confirm `core/` and `systems/` remain DOM-free and Player UI has zero GM/Admin references.
5. Run:
   - `npm test`
   - `npm run build`
   - `npm run build:playstore` (and verify GM/Admin are absent from `dist-playstore/`)
6. Commit & push backup to GitHub (`SeytaniR/veilbreakers`).
