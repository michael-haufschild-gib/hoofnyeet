import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { controlPair } from '../app/arcade/pads';
import { boardingOrder, passGate, untilGate } from '../lib/game/catalogue/crew';
import { reboundAt, stompReady } from '../lib/game/catalogue/crash-show';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { replayFrame } from '../lib/game/replay';
import { captureMotion, restoreMotion } from '../lib/game/sharing/body-motion';
import { createGame, STEP } from '../lib/game/simulation';
import { spendKicks, until } from './support/encore';

async function patient(t: TestContext, guests = false) {
  await initPhysics();
  const s = createGame();
  s.contentVersion = 7; // Manual stitches occupy the last four legacy beats.
  s.bill = { opening: 'inspector', apex: 'shoal', finale: 'surgery' };
  const crew = boardingOrder('farm', 338);
  s.crew = guests ? passGate(crew, untilGate(0, 0), true, 0.46) : crew;
  s.phase = 'landing';
  s.launched = true;
  s.impactX = 2500;
  s.vx = 577;
  s.vy = 444;
  const c = new CrashWorld(s);
  t.after(() => c.dispose());
  const frame = () => ({ ...s, time: c.elapsed, wreck: c.snapshot() });
  const pads = () => controlPair(frame(), false);
  return { c, frame, pads };
}

function pull(c: CrashWorld, index: number, offset = 0) {
  until(c, reboundAt(index) + offset);
  const before = c.snapshot();
  c.action('primary');
  return { before, after: c.snapshot() };
}

void test('Stitch-Up leaves late kicks alone and never takes an early seam or two on one beat', async (t) => {
  const { c, pads } = await patient(t);
  until(c, 7.65);
  assert.equal(pads().primary.label, 'KICK');
  for (const at of [7.65, 8.09, 8.52]) {
    until(c, at);
    c.action('primary');
  }
  assert.equal(pads().primary.label, 'STITCH');
  assert.equal(pads().primary.hot, false);
  c.action('primary');
  assert.deepEqual(c.snapshot().show?.surgery?.links, []);
  until(c, 9.4);
  assert.equal(pads().primary.hot, true);
  const before = c.snapshot();
  for (let i = 0; i < 8; i++) c.action('primary');
  const after = c.snapshot();
  assert.equal(after.show?.surgery?.links.length, 1);
  assert.equal(after.havoc - before.havoc, 100);
  assert.equal(after.show?.bounces, 1);
  assert.equal(pads().primary.hot, false);
  assert.equal(c.drain().filter((e) => e.sound === 'foley-cork').length, 1);
  assert.equal(before.show?.surgery?.links.length, 0);
});

void test('three elastic links and their surgeon really join the wreck then release before Stomp', async (t) => {
  const { c, pads } = await patient(t);
  c.action('secondary');
  spendKicks(c);
  for (const index of [3, 4, 5]) {
    const { before, after } = pull(c, index, 0.2);
    assert.equal(after.havoc - before.havoc, 35);
    const surgery = after.show?.surgery;
    if (!surgery) assert.fail('Missing surgeon');
    assert.equal(surgery.links.length, index - 2);
    for (const link of surgery.links) {
      assert.equal(c.pieces.get(link.bodyId)?.part, 'frank');
      assert.equal(c.connectedBodies().has(link.bodyId), true);
    }
  }
  until(c, 12.8);
  assert.equal(pads().primary.label, 'YANK');
  const { before, after } = pull(c, 6, 0.2);
  assert.equal(before.show?.surgery?.yank, undefined);
  const yank = after.show?.surgery?.yank;
  if (!yank) assert.fail('Surgeon did not get tangled');
  assert.equal(c.pieces.get(yank.bodyId)?.part, 'surgeon');
  const doc = c.connectedBodies().get(yank.bodyId);
  if (!doc) assert.fail('No live joint to surgeon');
  const place = doc.translation();
  until(c, 13.3);
  const released = c.snapshot();
  assert.equal(c.connectedBodies().has(yank.bodyId), false);
  assert.equal(stompReady(released), true);
  assert.equal(doc.linvel().x > c.focus.linvel().x, true);
  assert.equal(doc.translation().x !== place.x, true);
  c.action('primary');
  assert.equal(c.snapshot().show?.stomp?.at, c.elapsed);
  until(c, 15);
  assert.equal(c.pieces.size <= 80, true);
  assert.equal(
    c.snapshot().bodies.every((b) => Number.isFinite(b.x + b.y + b.angle)),
    true,
  );
  assert.equal(
    c.drain().some((e) => e.sound === 'foley-aria'),
    false,
  );
});

void test('a surgeon and a polka partner can share one beat without replacing the call prompt', async (t) => {
  const { c, pads } = await patient(t, true);
  c.action('secondary');
  spendKicks(c);
  until(c, 7.65);
  assert.equal(pads().primary.detail, '1 · Now!');
  c.action('primary');
  assert.equal(pads().secondary.detail, '2 · Now!');
  c.action('secondary');
  assert.equal(c.snapshot().show?.polka?.index, 3);
  assert.equal(c.snapshot().show?.surgery?.links.length, 1);
  until(c, 9.4);
  assert.equal(pads().primary.label, 'STITCH');
  assert.equal(c.snapshot().show?.duet, undefined);
});

void test('possession or retirement frees obsolete stitches before they can drag a new driver', async (t) => {
  const { c } = await patient(t);
  spendKicks(c);
  const { after } = pull(c, 3);
  const link = after.show?.surgery?.links[0];
  if (!link) assert.fail('Missing initial stitch');
  const part = c.pieces.get(link.bodyId);
  if (!part) assert.fail('Missing physical link');
  c.possess(c.head);
  c.step(STEP);
  assert.equal(part.protected, false);
  assert.deepEqual(c.snapshot().show?.surgery?.links, []);
  const fresh = pull(c, 4).after.show?.surgery?.links[0];
  const next = fresh && c.pieces.get(fresh.bodyId);
  if (!next) assert.fail('New driver never received a link');
  c.retire(next);
  c.step(STEP);
  assert.deepEqual(c.snapshot().show?.surgery?.links, []);
  assert.equal(pull(c, 5).after.show?.surgery?.links.length, 1);
});

void test('an ignored operation still gets a punchline without granting a free body or score', async (t) => {
  const { c } = await patient(t);
  until(c, 13.36);
  const missed = c.snapshot();
  assert.deepEqual(missed.show?.surgery?.links, []);
  assert.equal(missed.show?.surgery?.yank, undefined);
  assert.equal(
    missed.bodies.some((b) => b.part === 'surgeon'),
    false,
  );
  assert.match(missed.caption, /CLAWS/);
  assert.equal(missed.show?.bounces, 0);
});

void test('three stuffed links stay physically distinct when a fast patient catches the last beat', async (t) => {
  const { c } = await patient(t);
  c.action('secondary');
  spendKicks(c);
  for (const i of [3, 4, 5]) pull(c, i);
  until(c, 12.9);
  const pieces = c.snapshot().bodies.filter((b) => b.part === 'frank');
  assert.equal(pieces.length, 3);
  for (const a of pieces)
    for (const b of pieces)
      if (a !== b) {
        const separation = Math.hypot(a.x - b.x, a.y - b.y);
        assert.equal(
          separation > 0.28 * a.w,
          true,
          'The links overlap in one heap',
        );
      }
  c.action('primary');
  until(c, 13.4);
  const first = pieces[0] && c.pieces.get(pieces[0].id);
  if (!first) assert.fail('First link retired during the toss');
  c.retire(first);
  until(c, 14);
  assert.equal(
    c.drain().some((e) => e.sound === 'foley-oh'),
    false,
    'A burst seam cannot replay the miss',
  );
});

void test('archived footage round trips physical stitches and keeps future twists out of reverse seeks', async (t) => {
  const { c, frame } = await patient(t);
  spendKicks(c);
  const frames = [];
  for (const index of [3, 4, 5, 6]) {
    until(c, reboundAt(index) - STEP);
    frames.push(frame());
    pull(c, index);
    frames.push(frame());
  }
  until(c, 13.7);
  frames.push(frame());
  const packed = captureMotion({
    frames,
    events: c.drain(),
    contentVersion: 7,
    duration: c.elapsed,
  });
  const restored = restoreMotion(packed.recording, packed.motion);
  assert.deepEqual(restored.frames, frames);
  const after = replayFrame(restored.frames, 13.7).wreck?.show?.surgery;
  assert.equal(after?.links.length, 3);
  const before = replayFrame(restored.frames, 12.897).wreck;
  assert.equal(before?.show?.surgery?.yank, undefined);
  assert.equal(
    before?.bodies.some((b) => b.part === 'surgeon'),
    false,
  );
  assert.equal(
    restored.events.filter((e) => e.sound === 'foley-twang').length,
    1,
  );
});
