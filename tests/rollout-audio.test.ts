import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createGame, type GameEvent, STEP } from '../lib/game/game-state';
import { initPhysics } from '../lib/game/crash';
import { THRUST_RISE } from '../lib/game/catalogue/encores/banking';
import { drop } from './support/landing';
import { studio } from './support/studio';

async function desk(t: TestContext, version = 11) {
  const { audio, context } = await studio();
  t.after(() => audio.dispose());
  audio.music = false;
  const buffers = new Map(
    [
      'wind',
      'motorboat',
      'squish',
      'gore-ignite',
      'kick',
      'hide-scrape',
      'stamp',
      'pig-turbo',
      'special-32',
    ].map((name) => [name, { duration: 1 }]),
  );
  Object.assign(audio, { buffers });
  const s = createGame();
  s.contentVersion = version;
  s.phase = 'flight';
  audio.tick(s);
  const hit = (sound: string) =>
    audio.event({ kind: 'crunch', sound, x: 0, y: 0 });
  const hear = (name: string) =>
    context.starts.filter((v) => v.buffer === buffers.get(name));
  return { audio, context, buffers, s, hit, hear };
}

void test('touchdown releases the airborne rush and lip motor while the real kick and stunt stay intact', async (t) => {
  const { audio, context, hit, hear } = await desk(t);
  audio.event({ kind: 'crew', sound: 'motorboat', x: 1, y: 2 });
  audio.event({ kind: 'glide', x: 1, y: 2 });
  audio.event({
    kind: 'flap',
    x: 1,
    y: 2,
    propulsion: { x: 0, y: 0, vx: 70, vy: -35, power: 1.6, angle: 0 },
  });
  audio.event({ kind: 'crew', sound: 'special-32', x: 1, y: 2 });
  const air = context.starts.slice(0, 4);
  assert.equal(air.length, 4);
  context.advance(0.08);
  audio.event({ kind: 'land', x: 4, y: 0, foley: true });
  hit('kick');
  for (const source of air) {
    assert.ok(source.stopAt < context.currentTime + 0.025);
    assert.equal(source.output?.gain.ramps.at(-1)?.value, 0);
  }
  context.advance(0.04);
  assert.ok(hear('special-32')[0]?.output);
  assert.ok(hear('kick')[0]?.output);
  const pad = hear('squish')[1] ?? assert.fail('Missing soft impact');
  assert.ok(pad.stopAt - pad.at > 0.09);
  assert.ok(
    pad.stopAt - pad.at < 0.25,
    'the boot pull at 660 ms would be a false second impact',
  );
  assert.equal(pad.output?.gain.ramps.at(-1)?.value, 0);
  assert.equal(pad.output?.gain.ramps.at(-1)?.time, pad.stopAt);
  context.advance(0.6);
  assert.equal(context.starts.length, 7);
  assert.equal(pad.output, undefined);
});

void test('a cold touchdown still hushes the flight even if the thump cannot decode', async (t) => {
  const { audio, context, buffers, hear } = await desk(t);
  buffers.delete('squish');
  const tone = t.mock.method(audio, 'note', () => {});
  audio.event({ kind: 'glide', x: 0, y: 2 });
  context.advance(0.1);
  audio.event({ kind: 'land', x: 4, y: 0 });
  context.advance(0.04);
  assert.equal(tone.mock.callCount(), 1);
  assert.equal(hear('wind')[0]?.output, undefined);
});

void test('the archived mix and intentional frog move retain their full tails', async (t) => {
  for (const version of [10, 11]) {
    const { audio, context, hear } = await desk(t, version);
    audio.event({ kind: 'glide', x: 1, y: 2 });
    context.advance(0.12);
    audio.event({ kind: 'land', x: 4, y: 0, foley: true });
    audio.event({ kind: 'crunch', sound: 'squish', move: true, x: 4, y: 0 });
    context.advance(0.71);
    assert.equal(!!hear('wind')[0]?.output, version === 10);
    assert.equal(!!hear('squish')[0]?.output, version === 10);
    assert.ok(hear('squish')[1]?.output);
  }
});

void test('a pile of eight pastries shares one squash without blocking the charged move or the next contact', async (t) => {
  const { audio, context, hear, hit } = await desk(t);
  for (let i = 0; i < 8; i++) {
    hit('squish');
    context.advance(0.006);
  }
  assert.equal(hear('squish').length, 1);
  audio.event({ kind: 'crunch', sound: 'squish', move: true, x: 0, y: 0 });
  assert.equal(hear('squish').length, 2);
  context.advance(0.14);
  hit('squish');
  assert.equal(hear('squish').length, 3);
  audio.reset();
  hit('squish');
  assert.equal(hear('squish').length, 4);
});

function skid(slide: number): GameEvent {
  return {
    kind: 'crunch',
    sound: 'hide-scrape',
    x: 0,
    y: 0,
    value: 0.7,
    carnage: {
      kind: 'impact',
      world: 'farm',
      id: 'ground',
      at: 0,
      x: 0,
      y: 0,
      power: 0.7,
      seed: 64,
      contact: { grade: 1, nx: 0, ny: 1, speed: 3, slide },
    },
  };
}

void test('a sideways skid brushes farther and brighter than a tumbling contact at the same normal load', async (t) => {
  const { audio, context, hear } = await desk(t);
  for (const slide of [2, 18, -18]) {
    audio.event(skid(slide));
    context.advance(1.4);
  }
  const [tumbling, left, right] = hear('hide-scrape');
  if (!tumbling || !left || !right) assert.fail('Missing physical scuff');
  assert.ok(tumbling.playbackRate.value < left.playbackRate.value);
  assert.ok(tumbling.stopAt - tumbling.at < left.stopAt - left.at);
  assert.equal(left.playbackRate.value, right.playbackRate.value);
  assert.ok(Math.abs(left.stopAt - left.at - right.stopAt + right.at) < 1e-6);
  audio.gentle = true;
  audio.event(skid(18));
  assert.equal(hear('hide-scrape').length, 3);
  assert.equal(hear('stamp').length, 1);
});

void test('the road goes quiet when a kick lifts the wreck or the paid thrust ends, with no passive loop', async (t) => {
  await initPhysics();
  const { audio, context, s, hit, hear } = await desk(t);
  const { wreck } = drop({ version: 11 });
  t.after(() => wreck.dispose());
  s.phase = 'landing';
  s.wreck = { ...wreck.snapshot(), time: 0.24, velocityX: 700, velocityY: 0 };
  audio.event(skid(19));
  context.advance(0.09);
  audio.tick(s);
  const brush = hear('hide-scrape')[0] ?? assert.fail('Missing brush');
  assert.ok(brush.stopAt > context.currentTime + 0.09);
  s.wreck.velocityY = -350;
  audio.tick(s);
  assert.ok(brush.stopAt < context.currentTime + 0.025);
  wreck.action('primary');
  for (let i = 0; i < 30; i++) wreck.step(STEP);
  wreck.drain();
  wreck.action('secondary');
  const boost =
    wreck.drain().find((e) => e.sound === 'pig-turbo') ??
    assert.fail('Expected earned boost');
  audio.event(boost);
  s.wreck = { ...wreck.snapshot(), velocityX: 1000 };
  context.advance(0.12);
  s.wreck.time += THRUST_RISE - 0.01;
  audio.tick(s);
  const burst = hear('pig-turbo')[0] ?? assert.fail('Missing paid boost');
  assert.ok(burst.stopAt > context.currentTime + 0.12);
  // The v11 exhaust has run out. The body can still coast for metres.
  s.wreck.time += 0.02;
  context.advance(0.013);
  audio.tick(s);
  assert.ok(burst.stopAt < context.currentTime + 0.025);
  hit('kick');
  audio.event(skid(19));
  const last = hear('hide-scrape')[1] ?? assert.fail('Missing final brush');
  context.advance(0.09);
  s.wreck.velocityX = 0;
  s.wreck.velocityY = 0;
  audio.tick(s);
  assert.ok(last.stopAt < context.currentTime + 0.025);
  assert.ok(hear('kick')[0]?.output);
  for (let i = 0; i < 120; i++) {
    s.wreck.time += 0.016;
    context.advance(0.016);
    audio.tick(s);
  }
  assert.equal(context.starts.length, 4);
  assert.equal(context.live().length, 0);
});
