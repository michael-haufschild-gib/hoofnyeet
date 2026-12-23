import test from 'node:test';
import assert from 'node:assert/strict';
import { casting, eventCast, Repertoire } from '../lib/game/acts/casting';
import { eventAudio } from '../lib/game/catalogue/audio-assets';
import type { CarnageFrame } from '../lib/game/catalogue/escalation';
import { ROLLOUT_RATE } from '../lib/game/catalogue/encores/link';
import { initPhysics } from '../lib/game/crash';
import {
  freshSeed,
  injuryAt,
  wipeouts,
  wipeoutSound,
  isRetort,
  type Wound,
  type Wipeout,
} from '../lib/game/crash/injury/catalogue';
import { newRun } from '../lib/game/run';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';

void test('each sixteen-attempt run sees fifteen different injuries and the original skull', () => {
  const full = new Set([...wipeouts, undefined]);
  for (let j = 0; j < 2048; j++) {
    const seed = Math.imul(j, 0xb7ee31c7) >>> 0;
    const order = Array.from({ length: 16 }, (_, i) => injuryAt(seed, i + j));
    assert.deepEqual(new Set(order), full);
    assert.equal(injuryAt(seed, j + 16), order[0]);
    assert.equal(casting(seed, j, 11).wipeout, order[0]);
    for (const v of [7, 8, 9, 10])
      assert.ok(!('wipeout' in casting(seed, j, v)));
  }
});

void test('Quick seeds reproduce each injury for a friend while avoiding the last twelve, even across seed boundaries', () => {
  const history = new Repertoire();
  const recent: (Wipeout | undefined)[] = [];
  const seen = new Set<Wipeout | undefined>();
  for (let i = 0; i < 1400; i++) {
    const seed =
      [0, 1, 0x7fffffff, 0x80000000, 0xfffffffe, 0xffffffff][i % 19] ??
      Math.imul(i, 0xfa0f3385) >>> 0;
    const chosen = history.pick(seed, 11);
    assert.ok(chosen >= 0 && chosen <= 0xffffffff);
    const run = newRun('quick', chosen);
    const live = history.book(run);
    assert.deepEqual(live, eventCast({ ...run, target: 1 }));
    assert.ok(!recent.includes(live.wipeout));
    const { opening, stunt, apex, finale } = casting(seed, 0, 11);
    const replacement = freshSeed(seed, (option) =>
      Number(!recent.includes(injuryAt(option, 0))),
    );
    assert.ok(!recent.includes(injuryAt(replacement, 0)));
    const changed = casting(replacement, 0, 11);
    assert.deepEqual(
      [changed.opening, changed.stunt, changed.apex, changed.finale],
      [opening, stunt, apex, finale],
    );
    recent.unshift(live.wipeout);
    if (recent.length > 12) recent.pop();
    seen.add(live.wipeout);
    history.played(live);
  }
  assert.equal(seen.size, 16);
});

void test('fixed personal restarts rotate the wounds, legacy and shared runs keep their tickets', () => {
  const book = new Repertoire();
  const tour = newRun('tour', 670);
  const recent: (Wipeout | undefined)[] = [];
  for (let i = 0; i < 180; i++) {
    const request = { ...tour, attempt: i % 4 };
    const live = book.book(request);
    assert.ok(!recent.includes(live.wipeout));
    recent.unshift(live.wipeout);
    if (recent.length > 12) recent.pop();
    book.played(live);
    assert.deepEqual(
      book.book({ ...request, target: 510 }),
      eventCast(request),
    );
    const past = { ...request, contentVersion: 10 };
    assert.deepEqual(book.book(past), eventCast(past));
  }
});

function runWreck(id: Wipeout | undefined, version = 11, miss = false) {
  const { state, wreck } = drop({ version });
  if (!state.bill) assert.fail('no ticket');
  state.bill = { ...state.bill, wipeout: id };
  state.jumpMiss = miss ? 'early' : undefined;
  const stages: Wound[] = [];
  const reactions: NonNullable<CarnageFrame['retort']>[] = [];
  const cues = [];
  const checkpoints = [];
  try {
    for (let i = 0; i < 2900; i++) {
      if (i % 33 === 14) wreck.action(i % 66 === 14 ? 'primary' : 'secondary');
      wreck.step(STEP);
      const frame = wreck.snapshot();
      const wound = frame.carnage?.wound;
      if (wound && stages.at(-1) !== wound) {
        assert.equal(wound.id, id);
        assert.equal(wound.at, frame.time);
        stages.push(wound);
      }
      const answer = frame.carnage?.retort;
      if (answer && reactions.at(-1) !== answer) {
        assert.equal(wound?.tier, 4);
        assert.equal(answer.at, frame.time);
        assert.equal(answer.both, reactions.length === 1);
        reactions.push(answer);
      }
      for (const event of wreck.drain()) {
        if (event.sound && isRetort(event.sound)) {
          assert.deepEqual(eventAudio(event, true), []);
          assert.equal(event.time, answer?.at);
          cues.push(...eventAudio(event));
          continue;
        }
        if (!event.sound?.startsWith('wipeout-')) continue;
        assert.deepEqual(eventAudio(event, true), []);
        assert.equal(event.time, wound?.at);
        cues.push(...eventAudio(event));
      }
      if (i % 120 === 0 || frame.show?.stomp?.strike)
        checkpoints.push([
          i,
          frame.focusX,
          frame.focusY,
          frame.havoc,
          frame.bossHits,
          frame.bodies.length,
        ]);
      if (frame.show?.stomp?.strike)
        return { stages, cues, checkpoints, reactions };
    }
    assert.fail('no stomp for ' + id);
  } finally {
    wreck.dispose();
  }
}

void test('physical wrecks record every stage once, mute the accent in Gentle, and preserve physics, scoring and stomp timing', async () => {
  await initPhysics();
  const skull = runWreck(undefined);
  assert.deepEqual(skull.stages, []);
  assert.deepEqual(skull.reactions, []);
  assert.deepEqual(skull.cues, []);
  for (const id of wipeouts) {
    const result = runWreck(id);
    assert.deepEqual(
      result.stages.map((w) => w.tier),
      [1, 2, 3, 4],
      id,
    );
    assert.deepEqual(
      result.cues,
      [wipeoutSound(id), ...result.reactions.map((cue) => cue.move + '-' + id)],
      id,
    );
    assert.deepEqual(result.checkpoints, skull.checkpoints, id);
    let last = -1;
    for (const w of result.stages) {
      assert.ok(w.at - last >= 0.64);
      last = w.at;
    }
    assert.deepEqual(
      result.reactions.map((c) => c.move).sort(),
      ['belch', 'recoil'],
      id,
    );
    for (const answer of result.reactions) {
      assert.ok(
        answer.at - last >= (answer.both ? 0.84 : 1.28) * ROLLOUT_RATE - 1e-6,
        id,
      );
      last = answer.at;
    }
  }
});

void test('misses and historical crashes decline the new cast even with a modern bill', async () => {
  await initPhysics();
  for (const [v, miss] of [
    [10, false],
    [11, true],
  ] as const) {
    const { stages, cues, reactions } = runWreck('ghost', v, miss);
    assert.deepEqual(reactions, []);
    assert.deepEqual(stages, []);
    assert.deepEqual(cues, []);
  }
});
