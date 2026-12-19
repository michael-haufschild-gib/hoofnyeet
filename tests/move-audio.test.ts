import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { decodeSample } from '../lib/game/audio/graph';
import { soundPriority } from '../lib/game/catalogue/audio-assets';
import { initPhysics } from '../lib/game/crash';
import { Playhead } from '../lib/game/playback/player';
import { createTimeline } from '../lib/game/playback/timeline';
import { restoreIncident } from '../lib/game/sharing/archive';
import { captureMotion } from '../lib/game/sharing/body-motion';
import { act, stepGame } from '../lib/game/simulation';
import { until } from './support/encore';
import { drop, takeoff } from './support/landing';
import { studio } from './support/studio';

// A short punch in a long file. The finale has the same envelope but
// keeps its slot. A flip or boost fills the last slot just before the move.
async function crowdedMix(t: TestContext, sound: string) {
  const { audio, context } = await studio();
  t.after(() => audio.dispose());
  if (!audio.context) assert.fail('Missing audio context');
  const short = context.createBuffer(1, 48000, 48000);
  short.getChannelData().fill(0.4, 0, 4800);
  Object.assign(context, { decodeAudioData: async () => short });
  const punch = await decodeSample(
    audio.context,
    new ArrayBuffer(1),
    'donkey-punch',
  );
  const held = context.createBuffer(1, 48000, 48000);
  held.getChannelData().fill(0.4);
  const move = context.createBuffer(1, 48000, 48000);
  move.getChannelData().fill(0.25);
  const buffers = new Map<string, unknown>([
    ['nuclear', punch],
    ['donkey-punch', punch],
    ['flap', held],
    ['flip', held],
    ['pig-turbo', held],
    ['warning', held],
    [sound, move],
  ]);
  Object.assign(audio, { buffers });
  audio.event({ kind: 'crunch', sound: 'nuclear', x: 0, y: 0 });
  audio.event({ kind: 'crunch', sound: 'donkey-punch', x: 0, y: 0 });
  for (let i = 0; i < 7; i++) audio.event({ kind: 'flap', x: 0, y: 0 });
  return { audio, context, move };
}

for (const [ability, cue] of [
  ['frog', 'tissue-stretch'],
  ['blackhole', 'blackhole'],
] as const) {
  void test(`a queued ${ability} takes only a spent punch and fades it out`, async (t) => {
    const s = takeoff('farm', 60, 'standard', 'centre', [ability]);
    s.ability = ability;
    act(s, 'secondary');
    const first = s.events.find((e) => e.sound === cue);
    if (!first) assert.fail('Missing first move');
    stepGame(s);
    act(s, 'secondary');
    s.events = [];
    while (!s.flips && s.phase === 'flight') stepGame(s);
    const turn = s.events.find((e) => e.sound === cue);
    if (!turn) assert.fail('Missing queued move');
    const { audio, context, move } = await crowdedMix(t, cue);
    const [finale, punch] = context.starts;
    audio.event({ kind: ability === 'frog' ? 'flip' : 'flap', x: s.x, y: s.y });
    audio.event(first);
    assert.equal(context.starts.length, 10, 'fresh attacks stay intact');
    context.advance(0.2);
    audio.event(turn);
    assert.equal(
      context.starts.length,
      11,
      'queued move should win a spent slot',
    );
    assert.equal(context.starts.at(-1)?.buffer, move);
    assert.ok(punch && punch.stopAt > context.currentTime);
    assert.equal(punch.output?.gain.ramps.at(-1)?.time, punch.stopAt);
    assert.equal(punch.output?.gain.ramps.at(-1)?.value, 0);
    context.advance(0.02);
    assert.equal(context.live().length, 10);
    assert.equal(punch.output, undefined);
    assert.ok(finale && context.live().includes(finale));
  });
}

for (const [ability, sound] of [
  ['disco', 'rib-xylophone'],
  ['ghost', 'ghost'],
  ['flush', 'water'],
  ['frog', 'squish'],
  ['honk', 'honk'],
  ['spring', 'boing'],
  ['eject', 'eject'],
  ['blackhole', 'blackhole'],
  ['carbon', 'stamp'],
] as const) {
  void test(`an archived ${ability} spend keeps its own cue over incidental ${sound}`, async (t) => {
    await initPhysics();
    const { state, wreck } = drop({ ability, version: 10 });
    t.after(() => wreck.dispose());
    const start = { ...state, wreck: wreck.snapshot() };
    wreck.action('primary');
    until(wreck, 0.25);
    wreck.drain();
    wreck.action('secondary');
    if (ability === 'frog') until(wreck, 0.36);
    const events = wreck
      .drain()
      .filter((e) => e.sound === 'pig-turbo' || e.sound === sound);
    assert.deepEqual(
      events.map((e) => e.sound),
      ['pig-turbo', sound],
    );
    const end = { ...state, wreck: wreck.snapshot(), time: wreck.elapsed };
    const stored = captureMotion({
      frames: [start, end],
      events,
      duration: end.time,
      contentVersion: 10,
    });
    const { recording } = restoreIncident(
      structuredClone({
        ...stored,
        id: 'show',
        name: ability,
        created: 1,
        distance: 4,
        havoc: 1,
      }),
    );
    const player = new Playhead(
      createTimeline(recording.frames, recording.events),
    );
    const { audio, context, move } = await crowdedMix(t, sound);
    context.advance(end.time);
    player.advance(1, (e) => {
      if (e.sound === sound) {
        audio.event({ kind: e.kind, sound, value: e.value, x: e.x, y: e.y });
        assert.equal(context.starts.length, 10, 'scenery cannot take the tail');
      }
      audio.event(e);
    });
    assert.equal(context.starts.length, 11, 'the paid move follows the motor');
    const attack = context.starts.at(-1);
    assert.equal(attack?.buffer, move);
    const warning = { kind: 'crunch', sound: 'warning', x: 0, y: 0 } as const;
    context.advance(0.016);
    audio.event(warning);
    assert.equal(context.starts.length, 11, 'warning cut the fresh attack');
    if (soundPriority(sound) >= soundPriority('warning')) return;
    context.advance(0.06);
    audio.event(warning);
    context.advance(0.02);
    assert.equal(context.starts.length, 12, 'ordinary priority after attack');
    assert.equal(attack?.output, undefined);
    assert.equal(context.live().length, 10);
  });
}
