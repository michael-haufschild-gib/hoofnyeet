import assert from 'node:assert/strict';
import test from 'node:test';
import {
  eventAudio,
  levelAudio,
  soundPriority,
} from '../lib/game/catalogue/audio-assets';
import { recordedSet } from '../lib/game/audio/live-mix';
import { playEventSounds } from '../lib/game/audio/samples';
import { createGame, type GameEvent } from '../lib/game/simulation';

const hits = [
  ['hide-scrape', 'stamp'],
  ['meat-slap', 'splat'],
  ['gut-bomb', 'water'],
] as const;
function hit(sound: string, value: number, seed = 11): GameEvent {
  return {
    kind: 'crunch',
    sound,
    x: 1,
    y: 2,
    value,
    carnage: {
      kind: 'impact',
      id: 'k',
      at: 1,
      x: 1,
      y: 2,
      seed,
      power: value,
      world: 'farm',
    },
  };
}

function play(e: GameEvent) {
  const voices: { id: string; gain: number; rate: number }[] = [];
  playEventSounds(e, (id, gain, rate = 1) => voices.push({ id, gain, rate }));
  assert.equal(voices.length, 1);
  return voices[0] ?? assert.fail('Missing sample');
}

void test('a scrape, slap and rupture have their own masters on a bare pony and on playback', () => {
  const course = levelAudio('farm', false, []);
  const events = hits.map(([sound]) => hit(sound, 0.8));
  const replay = recordedSet(events, createGame());
  const tame = recordedSet(events, createGame(), true);
  for (const [sound, substitute] of hits) {
    const event = hit(sound, 0.8);
    assert.deepEqual(eventAudio(event), [sound]);
    assert.ok(course.includes(sound));
    assert.ok(replay.files.includes(sound));
    assert.equal(play(event).id, sound);
    assert.deepEqual(eventAudio(event, true), [substitute]);
    assert.ok(!tame.files.includes(sound));
    assert.ok(tame.files.includes(substitute));
  }
});

void test('a harder contact falls in pitch and grows louder within each weight, locked to its seed', () => {
  for (const [id] of hits) {
    const light = play(hit(id, 0.34));
    const heavy = play(hit(id, 1));
    const second = play(hit(id, 1, 94389));
    assert.ok(light.gain < heavy.gain && heavy.gain <= 1);
    assert.ok(light.rate - heavy.rate > 0.09);
    assert.ok(light.rate <= 1.25 && heavy.rate >= 0.8);
    assert.notEqual(heavy.rate, second.rate);
    assert.deepEqual(heavy, play(hit(id, 1)));
  }
  assert.deepEqual(play(hit('bone-pop', 0.81)), {
    id: 'bone-pop',
    gain: 0.81,
    rate: 1,
  });
  assert.deepEqual(play(hit('blood-bag', 0.77)), {
    id: 'blood-bag',
    gain: 0.77,
    rate: 1,
  });
});

void test('two impacts that reach the log volume cap retain their difference in weight', () => {
  const mix = (power: number) =>
    play({ ...hit('gut-bomb', power), value: 0.9 });
  const heavy = mix(1.7);
  const brutal = mix(2.55);
  assert.ok(heavy.gain < brutal.gain && brutal.gain <= 0.9);
  assert.ok(heavy.rate > brutal.rate && brutal.rate >= 0.8);
  assert.deepEqual(mix(Number.NaN), mix(0.9));
});

void test('a burst can replace debris and the lesser hits, never a player action or finale', () => {
  const burst = soundPriority('gut-bomb');
  assert.ok(soundPriority('hide-scrape') > soundPriority('woodbreak'));
  assert.ok(soundPriority('meat-slap') > soundPriority('hide-scrape'));
  assert.ok(soundPriority('meat-slap') > soundPriority('piano'));
  assert.ok(burst > soundPriority('meat-slap'));
  assert.ok(burst <= soundPriority('donkey-punch'));
  assert.ok(burst < soundPriority('nuclear'));
});
