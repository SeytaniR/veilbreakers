# Veilbreakers — Architecture Reference

## Directory Map
```text
veilbreakers/
├── AGENTS.md                   # Mandatory AI rules & checklists
├── docs/                       # GDD, Architecture, Art Style Guide, Changelog
├── public/assets/              # Dark Pulp generated visual assets
├── scripts/build-playstore.mjs # Produces commercial build without GM/Admin
├── vite/adminSyncPlugin.js     # Dev-only middleware saving /admin edits to src/data/
├── src/
│   ├── main.js                 # Hash/path router + VITE_APP_FLAVOR tree-shaking
│   ├── core/
│   │   ├── audio/AudioEngine.js
│   │   ├── data/CatalogRepository.js
│   │   ├── ecs/{World.js, components.js}
│   │   ├── engine/SimulationKernel.js
│   │   ├── events/EventBus.js
│   │   ├── i18n/I18nService.js
│   │   ├── security/RouteGuard.js
│   │   └── storage/SaveService.js
│   ├── data/                   # Editable JSON catalogs + locales (pt-BR, en-US)
│   ├── systems/                # Headless ECS simulation systems
│   ├── ui/                     # Adaptive Dark Pulp UI, pooled VFX canvas, components
│   └── routes/
│       ├── player/PlayerView.js
│       ├── gm/GmView.js        # Stripped in VITE_APP_FLAVOR=player
│       └── admin/AdminView.js  # Stripped in VITE_APP_FLAVOR=player
└── tests/                      # Node test runner suite (ECS, catalogs, simulation)
```

## ECS Model
- **Entity IDs:** Integers allocated by `World.createEntity()`.
- **Components:**
  - `Identity`: `{ archetypeId, name, species, isSupernatural, puristStrictness, portrait }`
  - `Stats`: `{ hp, maxHp, atk, def, speed }`
  - `Combatant`: `{ active, shield, wardCharges }`
  - `Deck`: `{ cardIds, cooldowns }`
  - `Loyalty`: `{ current, max }`
  - `LossPolicy`: `{ canBeLost }`
  - `Origin`: `{ recruitedChapter, source }`

## EventBus Events
- `sim:tick` — Emitted after simulation state updates (`{ dt }`)
- `investigation:clue` — Emitted when a clue or weakness is uncovered
- `hunt:started` — Emitted when a minor or boss hunt begins
- `combat:card` — Emitted when a hunter card activates (`{ entityId, card, amount, isWeakness, vfxType }`)
- `combat:monsterHit` — Emitted when the monster strikes a hunter
- `combat:victory` / `combat:defeat` — Hunt outcome events
- `roster:death` / `roster:desertion` / `roster:recruited` — Squad changes
- `org:upgraded` — Organization tier advanced
- `offline:report` — Offline passive progress summary ready
- `catalog:updated` — Live catalog override applied from `/admin`

## Route Security & Flavor Stripping
- Default dev PINs (stored ONLY as salted SHA-256 hashes in `src/data/config.json`):
  - `/#/gm`: `6660`
  - `/#/admin`: `9990`
- Production commercial builds run `npm run build:playstore` (`VITE_APP_FLAVOR=player`), which compiles `import.meta.env.VITE_APP_FLAVOR !== 'player'` to `false`, allowing Rollup/Vite to eliminate `GmView` and `AdminView` chunks entirely.
