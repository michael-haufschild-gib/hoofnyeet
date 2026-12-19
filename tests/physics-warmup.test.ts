import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier2d-compat';
import { initPhysics } from '../lib/game/crash';

void test('a failed practice solve releases its world and retries before the first landing', async (t) => {
  const worlds = t.mock.method(RAPIER.World.prototype, 'free');
  const queues = t.mock.method(RAPIER.EventQueue.prototype, 'free');
  const solve = t.mock.method(RAPIER.World.prototype, 'step');
  solve.mock.mockImplementationOnce(() => {
    throw new Error('Interrupted solve');
  });
  const first = initPhysics();
  assert.equal(initPhysics(), first);
  await assert.rejects(first, /Interrupted solve/);
  assert.equal(worlds.mock.callCount(), 1);
  assert.equal(queues.mock.callCount(), 1);
  const contacts = new Set<RAPIER.ShapeType>();
  // Rapier 0.20 reads back the spring as a generic constraint. The input
  // descriptor retains its joint type even after the solver has run.
  const joints = t.mock.method(RAPIER.World.prototype, 'createImpulseJoint');
  solve.mock.mockImplementationOnce(function (
    this: RAPIER.World,
    ...args: Parameters<RAPIER.World['step']>
  ) {
    solve.mock.restore();
    this.step(...args);
    this.forEachCollider((body) => {
      this.contactPairsWith(body, () => contacts.add(body.shapeType()));
    });
    // Interrupt the next solve only on this world. Let the first loading
    // task finish before continuing with the same contacts.
    let yielded = false;
    process.nextTick(() => {
      yielded = true;
    });
    t.mock.method(this, 'step', () => {
      assert.equal(yielded, true);
      throw new Error('Interrupted continuing contact');
    });
  });
  const follow = initPhysics();
  assert.equal(initPhysics(), follow);
  await assert.rejects(follow, /Interrupted continuing contact/);
  assert.equal(worlds.mock.callCount(), 2);
  assert.equal(queues.mock.callCount(), 2);
  const retry = initPhysics();
  assert.notEqual(retry, follow);
  assert.equal(initPhysics(), retry);
  await retry;
  assert.ok(contacts.has(RAPIER.ShapeType.ConvexPolygon));
  assert.ok(contacts.has(RAPIER.ShapeType.Capsule));
  const types = joints.mock.calls.map((call) => call.arguments[0].jointType);
  assert.ok(types.includes(RAPIER.JointType.Revolute));
  assert.ok(types.includes(RAPIER.JointType.Spring));
  assert.equal(initPhysics(), retry);
  assert.equal(worlds.mock.callCount(), 3);
  assert.equal(queues.mock.callCount(), 3);
});
