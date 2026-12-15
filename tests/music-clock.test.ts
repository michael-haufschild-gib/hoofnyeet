import assert from 'node:assert/strict';
import test from 'node:test';
import { GATE } from '../lib/game/catalogue/crew';
import { RHYTHM } from '../lib/game/catalogue/crash-show';
import { createGame } from '../lib/game/game-state';
import { studio } from './support/studio';

for (const rate of [1, 2]) {
  void test(`the band stays together through flight, live bounces and curtain at ${rate}×`, async (t) => {
    const { audio, context } = await studio();
    t.after(() => audio.dispose());
    const s = createGame();
    s.phase = 'flight';
    await audio.prepare([], s);
    audio.seekMusic(rate);
    const wreck = { time: 0, show: {bank:{state:'live'}} };
    function watch(tempo:number) {
      audio.tick(s);
      for (let i=0;i<240;i++) {
        context.currentTime += 1 / 60;
        s.phaseTime += tempo * rate / 60;
        wreck.time = s.phaseTime;
        audio.tick(s);
      }
    }
    watch(0.94);
    assert.equal(context.starts.length, 3);
    assert.equal(context.starts[0]?.playbackRate.value, 0.94 * rate);
    s.phase = 'landing';
    s.phaseTime = 0;
    wreck.time = 0;
    Object.assign(s, {wreck});
    watch(0.94);
    const band = GATE.gap / RHYTHM.gap;
    assert.equal(context.starts.length, 6);
    assert.equal(context.starts[3]?.playbackRate.value, band * (0.94 * rate));
    wreck.show.bank.state = 'banked';
    watch(1);
    assert.equal(context.starts.length, 9);
    assert.equal(context.starts[6]?.playbackRate.value, band * rate);
    assert.equal(context.live().length, 3);
  });
}

void test('tiny impact freezes keep the same notes, a sustained freeze re-aligns once', async (t) => {
  const { audio, context } = await studio();
  t.after(() => audio.dispose());
  const s = createGame();
  s.phase = 'flight';
  await audio.prepare([], s);
  audio.tick(s);
  s.hitStop = 0.1;
  context.currentTime += 0.025;
  audio.tick(s);
  assert.equal(context.starts.length,3);
  context.currentTime += 0.08;
  audio.tick(s);
  s.hitStop = 0;
  audio.tick(s);
  assert.equal(context.starts.length,6);
  assert.equal(context.starts[5]?.playbackRate.value,0.94);
});

void test('the fallback recording follows the slowed replay clock without repeated loads', async (t) => {
  const { audio, context, tracks } = await studio();
  t.after(() => audio.dispose());
  const s = createGame();
  s.phase = 'flight';
  s.sceneTime = 7;
  context.declined = true;
  await audio.prepare([], s);
  tracks.length = 0;
  audio.seekMusic(2);
  for (let i=0;i<20;i++) {
    audio.tick(s);
    await Promise.resolve();
    context.currentTime += 0.2;
    s.sceneTime += 0.2 * 0.94 * 2;
  }
  assert.deepEqual(tracks,['farm']);
  assert.equal(context.starts.length,1);
  assert.equal(context.starts[0]?.playbackRate.value,1.88);
});
