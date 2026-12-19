import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../lib/game/crash';
import { startSolver } from '../lib/game/physics-loader';

void test('early loading and crash practice share one solver, retry and stay warm', async (t) => {
  const loader = t.mock.method(WebAssembly, 'instantiate', async () => {
    throw new WebAssembly.CompileError('Interrupted request');
  });
  const early = startSolver();
  assert.equal(startSolver(), early);
  const first = initPhysics();
  assert.equal(first, initPhysics());
  await Promise.all([
    assert.rejects(early, /Interrupted request/),
    assert.rejects(first, /Interrupted request/),
  ]);
  assert.equal(loader.mock.callCount(), 1);
  loader.mock.restore();
  const retry = initPhysics();
  const solver = startSolver();
  assert.notEqual(solver, early);
  assert.notEqual(retry, first);
  assert.equal(retry, initPhysics());
  await retry;
  assert.equal(startSolver(), solver);
  assert.equal(initPhysics(), retry);
});
