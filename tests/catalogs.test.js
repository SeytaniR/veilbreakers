/**
 * @fileoverview Validates catalog contracts: mandatory boolean `canBeLost` on all entries,
 * valid cross-references, and 100% i18n key parity between pt-BR and en-US.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CatalogRepository } from '../src/core/data/CatalogRepository.js';
import { RouteGuard } from '../src/core/security/RouteGuard.js';

test('Every catalog entry defines boolean canBeLost and valid cross-references', () => {
  const repo = new CatalogRepository();

  for (const name of ['orgTiers', 'archetypes', 'cards', 'monsters', 'items']) {
    const list = repo.get(name);
    assert.ok(Array.isArray(list) && list.length > 0, `${name} must be non-empty array`);
    for (const entry of list) {
      assert.equal(typeof entry.canBeLost, 'boolean', `${name}.${entry.id} missing boolean canBeLost`);
    }
  }

  const cardIds = new Set(repo.get('cards').map((c) => c.id));
  const tierIds = new Set(repo.get('orgTiers').map((t) => t.id));
  for (const arch of repo.get('archetypes')) {
    assert.ok(tierIds.has(arch.minOrgTier), `Invalid minOrgTier on ${arch.id}`);
    for (const cid of arch.starterCardIds) {
      assert.ok(cardIds.has(cid), `Missing card ${cid} referenced by ${arch.id}`);
    }
  }
});

test('pt-BR and en-US locale dictionaries have exact key parity', () => {
  const repo = new CatalogRepository();
  const ptKeys = Object.keys(repo.get('locales/pt-BR')).sort();
  const enKeys = Object.keys(repo.get('locales/en-US')).sort();
  assert.deepEqual(ptKeys, enKeys);
});

test('RouteGuard verifies default GM and Admin PINs accurately', async () => {
  const repo = new CatalogRepository();
  const security = repo.get('config').security;
  const gmGuard = new RouteGuard('gm', security);
  const adminGuard = new RouteGuard('admin', security);

  assert.equal((await gmGuard.verify('0000')).ok, false);
  assert.equal((await gmGuard.verify('6660')).ok, true);
  assert.equal((await adminGuard.verify('9990')).ok, true);
});
