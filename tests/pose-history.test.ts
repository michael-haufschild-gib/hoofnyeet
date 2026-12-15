import test from 'node:test';
import assert from 'node:assert/strict';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { CarnageLog } from '../lib/game/crash/log';
import { createGame, STEP } from '../lib/game/simulation';
import {
  CRASH_DURATION,
  type CarnageCue,
} from '../lib/game/catalogue/escalation';

void test('a cartwheel retains the same cues between contacts and never rewrites the previous tick', async () => {
  await initPhysics();
  const state = createGame();
  Object.assign(state, {
    landing: 'cartwheel',
    impactX: 2800,
    vx: 850,
    vy: 600,
    seed: 31,
    reactive: true,
  });
  const arena = new CrashWorld(state);
  try {
    const history = new Map<string, CarnageCue>();
    let shared = 0;
    for (let tick = 0; tick < CRASH_DURATION / STEP; tick++) {
      arena.step(STEP);
      const frame = arena.snapshot();
      const cues = frame.carnage?.cues;
      if (!cues) assert.fail('An impact frame lost its cue timeline');
      const repeated = arena.snapshot().carnage?.cues;
      assert.equal(cues, repeated);
      Object.freeze(cues);
      for (const cue of cues) {
        const existing = history.get(cue.id);
        if (existing) {
          shared++;
          assert.equal(existing, cue);
        } else history.set(cue.id, Object.freeze(cue));
      }
    }
    const escalation = [...history.values()].filter(
      (c) => c.kind === 'landing',
    );
    assert.deepEqual(
      escalation.map((c) => c.stage),
      [0, 1, 2, 3, 4],
    );
    assert.equal(typeof escalation[2]?.propId, 'number');
    assert.ok(shared > history.size * 10);
  } finally {
    arena.dispose();
  }
});

void test('evicting an old impact cannot evict a cue already visible in a saved pose', async () => {
  await initPhysics();
  const state = createGame();
  const arena = new CrashWorld(state);
  try {
    const log = new CarnageLog(state, arena);
    const important = log.gore('nuclear', 3, 4, 2);
    for (let i = 0; i < 79; i++) log.gore('impact', i, -i, 1);
    const previous = log.carnage;
    const newest = log.gore('impact', 100, 100, 1);
    assert.equal(previous.length, 80);
    assert.equal(previous[1]?.x, 0);
    assert.equal(log.carnage.length, 80);
    assert.equal(log.carnage[0], important);
    assert.equal(log.carnage[1]?.x, 1);
    assert.equal(log.carnage.at(-1), newest);
    assert.equal(previous.at(-1)?.x, 78);
  } finally {
    arena.dispose();
  }
});
