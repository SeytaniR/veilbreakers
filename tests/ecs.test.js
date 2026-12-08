/**
 * @fileoverview Unit tests for the strict ECS World and pure components.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/core/ecs/World.js';
import { createIdentity, createStats, createLossPolicy } from '../src/core/ecs/components.js';

test('World creates, queries, serializes, and destroys entities cleanly', () => {
  const world = new World();
  const id1 = world.createEntity();
  const id2 = world.createEntity();

  world.addComponent(id1, 'Identity', createIdentity({ archetypeId: 'drifter', name: 'Drifter' }));
  world.addComponent(id1, 'Stats', createStats({ hp: 100, atk: 20 }));
  world.addComponent(id1, 'LossPolicy', createLossPolicy(true));

  world.addComponent(id2, 'Identity', createIdentity({ archetypeId: 'occultist', name: 'Occultist' }));

  assert.deepEqual(world.query('Identity', 'Stats'), [id1]);
  assert.deepEqual(world.query('Identity'), [id1, id2]);

  const snapshot = world.serialize();
  const restored = new World();
  restored.deserialize(snapshot);
  assert.equal(restored.getComponent(id1, 'LossPolicy').canBeLost, true);
  assert.deepEqual(restored.query('Identity', 'Stats'), [id1]);

  assert.equal(restored.destroyEntity(id1), true);
  assert.deepEqual(restored.query('Identity'), [id2]);
});
