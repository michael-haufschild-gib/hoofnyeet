import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../lib/game/crash';

void test('a single shared load can retry after WebAssembly rejects, then stay warm', async (t) => {
  const loader = t.mock.method(WebAssembly, 'instantiate', async () => {
    throw new WebAssembly.CompileError('Interrupted request');
  });
  const first = initPhysics();
  assert.equal(first, initPhysics());
  await assert.rejects(first, /Interrupted request/);
  assert.equal(loader.mock.callCount(), 1);
  loader.mock.restore();
  const retry = initPhysics();
  assert.notEqual(retry, first);
  assert.equal(retry, initPhysics());
  await retry;
  assert.equal(initPhysics(), retry);
});
