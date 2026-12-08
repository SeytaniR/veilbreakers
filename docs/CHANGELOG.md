# Changelog — Veilbreakers

## [0.1.0] - 2026-12-07
### Added
- Project foundation with Vite, ES6 Modules, and dual build flavors (`studio` and `player` Play Store tree-shaken build).
- Governance documentation (`AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/GDD.md`, `docs/ART_STYLE_GUIDE.md`).
- Headless ECS engine (`World`, `components`, `EventBus`, `I18nService`, `CatalogRepository`, `RouteGuard`, `SaveService`, `AudioEngine`, `SimulationKernel`).
- Six ECS systems: `ProceduralChapterSystem`, `InvestigationSystem`, `AutoBattleSystem`, `RosterAndLoyaltySystem`, `OrganizationSystem`, `OfflineProgressSystem`.
- Data catalogs with mandatory `canBeLost` policy and synchronized `pt-BR` / `en-US` translations.
- Adaptive 60+ FPS Dark Pulp UI, fixed-pool VFX Canvas, and 3 isolated routes (`/`, `/#/gm`, `/#/admin` with dev disk-sync plugin).
- Generated cohesive Dark Pulp portraits and backdrop assets.
