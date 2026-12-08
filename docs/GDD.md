# Veilbreakers — Game Design Document (GDD)

## High Concept
**Veilbreakers** is a Dark Pulp supernatural idle card roguelite. You lead an underground network of monster hunters investigating strange cases along lonely highways, building a squad of mortal hunters and reluctant supernatural allies, and fighting horrors across endless procedural chapters.

## Core Loop
1. **Investigate:** Your crew gathers clues passively over time (or actively via Investigation actions) on the current procedural chapter. Clues reveal the chapter monster's hidden **weaknesses** (`silver`, `salt`, `iron`, `holy`, `blood`, `veil`) and unlock the **Chapter Boss**.
2. **Manage Squad:** Recruit human specialists and supernatural allies (rogue vampires, fallen angels, renegade demons) unlocked as your organization grows. Balance raw supernatural power against **human purist loyalty friction**.
3. **Auto-Battle Hunt:** Engage minor road hunts for Silver, Intel, and Influence, or confront the Chapter Boss. Hunters automatically cycle their tactical cards by cooldown; matching a monster's discovered weakness triggers **1.6x Weakness Damage** and custom VFX. Players intervene tactically by firing consumables (`canBeLost: true`) or ordering a **Retreat** before fatal losses.
4. **Roguelite Consequence (`canBeLost`):**
   - Fallen hunters (`canBeLost: true`) are permanently lost.
   - Low-loyalty hunters may desert after hunts (`canBeLost: true`).
   - Consumables used or dropped are lost (`canBeLost: true`), while **Permanent Relics**, **Organization Tier**, and **Bestiary knowledge** (`canBeLost: false`) persist forever—even through a full squad wipe.

## Organization Progression (`canBeLost: false`)
1. **Grupo de Caçadores / Hunter Crew** (Max Squad: 2)
2. **Facção de Estrada / Road Faction** (Max Squad: 3)
3. **Guilda Oculta / Occult Guild** (Max Squad: 4)
4. **Bunker Subterrâneo / Underground Bunker** (Max Squad: 5)
5. **Ordem do Códice / Order of the Codex** (Max Squad: 6 — Apex)

## Offline Passive Progress
- While offline (up to `offlineCapHours`, default 8h), your crew runs low-risk road patrols (`offlineRewardMultiplier: 0.45`).
- Offline patrols earn Silver and Intel safely: **zero hunter deaths, zero desertions, and zero chapter/boss advancement**.
