/**
 * @fileoverview End-to-end headless simulation tests covering procedural chapters,
 * investigation clues, weakness damage, loyalty/desertion, permadeath, wipe safety,
 * offline passive hunts, and SaveService tamper detection.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CatalogRepository } from '../src/core/data/CatalogRepository.js';
import { SaveService } from '../src/core/storage/SaveService.js';
import { SimulationKernel } from '../src/core/engine/SimulationKernel.js';

function createKernel() {
  const catalogs = new CatalogRepository();
  const saveService = new SaveService(1);
  const kernel = new SimulationKernel({ catalogs, saveService });
  kernel.boot(true);
  return kernel;
}

test('Procedural chapters scale deterministically across infinite chapters', () => {
  const kernel = createKernel();
  const ch1 = kernel.chapters.generateChapter(1);
  const ch5 = kernel.chapters.generateChapter(5);
  const ch25 = kernel.chapters.generateChapter(25);

  assert.ok(ch5.scaleFactor > ch1.scaleFactor);
  assert.ok(ch25.scaleFactor > ch5.scaleFactor);
  assert.equal(ch1.chapterNumber, 1);
  assert.equal(ch25.chapterNumber, 25);
});

test('Investigation discovers weaknesses and unlocks Chapter Boss', () => {
  const kernel = createKernel();
  assert.equal(kernel.state.chapter.bossUnlocked, false);
  for (let i = 0; i < kernel.state.chapter.cluesRequired; i++) {
    kernel.investigation.grantClue(kernel.state, 1);
  }
  assert.equal(kernel.state.chapter.bossUnlocked, true);
  assert.ok(kernel.state.chapter.discoveredWeaknesses.length > 0);
});

test('Auto-battle defeats minor monster and grants rewards', () => {
  const kernel = createKernel();
  const silverBefore = kernel.state.resources.silver;
  const started = kernel.startHunt(false);
  assert.equal(started.ok, true);

  for (let i = 0; i < 300 && kernel.state.activeHunt; i++) {
    kernel.tick(0.2);
  }
  assert.equal(kernel.state.activeHunt, null);
  assert.ok(kernel.state.resources.silver > silverBefore);
});

test('Loyalty friction drops purist human loyalty beside supernatural allies and respects canBeLost', () => {
  const kernel = createKernel();
  const puristId = kernel.roster.spawnMember('purist_veteran', 1, 'test');
  kernel.roster.spawnMember('rogue_vampire', 1, 'test');
  const before = kernel.world.getComponent(puristId, 'Loyalty').current;

  kernel.roster.resolvePostHuntLoyalty(kernel.state, () => 0.99);
  const after = kernel.world.getComponent(puristId, 'Loyalty').current;
  assert.ok(after < before, 'Purist loyalty should drop beside supernatural ally');

  // Force low loyalty + deterministic desertion roll
  kernel.world.getComponent(puristId, 'Loyalty').current = 10;
  const deserted = kernel.roster.resolvePostHuntLoyalty(kernel.state, () => 0.01);
  assert.ok(deserted.includes(puristId), 'Low-loyalty losable hunter should desert');

  // Wipe protection keeps non-losable relics and spawns rookie
  kernel.state.inventory.iron_codex = 1;
  for (const id of [...kernel.roster.getSquadIds()]) {
    kernel.roster.handleHunterDeath(id);
  }
  kernel.roster.ensureSurvivorAfterWipe(kernel.state.chapter.chapterNumber);
  assert.equal(kernel.roster.getSquadIds().length, 1);
  assert.equal(kernel.state.inventory.iron_codex, 1);
});

test('Offline progress awards capped passive hunts with zero deaths or chapter advances', () => {
  const kernel = createKernel();
  const chBefore = kernel.state.chapter.chapterNumber;
  const squadBefore = kernel.roster.getSquadIds().length;
  const report = kernel.offline.calculate(
    kernel.state,
    Date.now() - 12 * 3600 * 1000, // 12h away -> clamped to 8h
    Date.now(),
    squadBefore
  );

  assert.ok(report);
  assert.equal(report.elapsedSec, 8 * 3600);
  assert.ok(report.huntsCompleted > 0);
  assert.equal(kernel.state.chapter.chapterNumber, chBefore);
  assert.equal(kernel.roster.getSquadIds().length, squadBefore);
});

test('SaveService detects tampered save strings', () => {
  const save = new SaveService(1);
  const code = save.encode({ silver: 100 });
  const decoded = save.decode(code);
  assert.equal(decoded.ok, true);
  assert.equal(decoded.state.silver, 100);

  const tampered = code.slice(0, -4) + 'AAAA';
  assert.equal(save.decode(tampered).ok, false);
});
