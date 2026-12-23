import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { type TestContext } from 'node:test';
import { cueBounds } from '../lib/game/audio/envelope';
import { recordedSet } from '../lib/game/audio/live-mix';
import { supperTake } from '../lib/game/audio/mix/supper';
import { eventAudio } from '../lib/game/catalogue/audio-assets';
import {
  ariaInhale,
  highNote,
  RISE,
} from '../lib/game/catalogue/encores/chorus';
import { ROLLOUT_RATE } from '../lib/game/catalogue/encores/link';
import { initPhysics } from '../lib/game/crash';
import { createGame, type GameEvent } from '../lib/game/game-state';
import { tumbleUntil } from './support/encore';
import { drop } from './support/landing';
import { studio } from './support/studio';

const names = ['squish', 'teethchomp', 'giblet-burp'] as const;
const cue = (sound: string): GameEvent => ({
  kind: 'crunch',
  sound,
  x: 0,
  y: 0,
});
const supper = names.map(
  (sound, index): GameEvent => ({
    ...cue(sound),
    id: '2-wreck-' + index,
    foley: true,
    freeze: 0,
  }),
);

void test('only the three supper beats get the cuts, including on a replay', async (t) => {
  await initPhysics();
  const { wreck, state } = drop({ version: 11, seed: 136 });
  t.after(() => wreck.dispose());
  tumbleUntil(wreck, 14.1);
  const events = wreck.drain().filter(supperTake);
  assert.deepEqual(
    events.map((e) => e.sound),
    names,
  );
  assert.deepEqual(recordedSet(events, state).files.slice(-3), names);
  assert.deepEqual(
    recordedSet(events, state, true).files,
    recordedSet([], state).files,
  );
  for (const event of events) {
    assert.deepEqual(eventAudio(event, true), []);
    assert.equal(supperTake({ ...event, kind: 'crew' }), undefined);
    assert.equal(
      supperTake({ ...event, foley: undefined, move: true }),
      undefined,
    );
  }
  const previous = {
    ...cue('giblet-burp'),
    foley: true,
    id: '2-giblet',
  } as const;
  assert.equal(supperTake(previous), undefined);
  assert.deepEqual(eventAudio(previous), ['giblet-burp']);
});

async function stage(t: TestContext) {
  const { audio, context, tracks } = await studio();
  t.after(() => audio.dispose());
  const ids = [
    ...names,
    'coin',
    'foley-aria',
    'special-59',
    'donkey-punch',
    'sole-heel',
  ];
  const buffers = new Map(
    ids.map(
      (id) =>
        [
          id,
          context.createBuffer(id === 'sole-heel' ? 2 : 1, 22050, 22050),
        ] as const,
    ),
  );
  Object.assign(audio, { buffers });
  audio.music = false;
  const s = createGame();
  s.contentVersion = 11;
  s.phase = 'landing';
  audio.tick(s);
  return { audio, context, tracks, buffers };
}

void test('even at capacity the pilot pops before the next inhale without ducking the singer, inputs or shoe', async (t) => {
  const { audio, context, buffers } = await stage(t);
  const data = Uint8Array.from(readFileSync('public/audio/squish.mp3')).buffer;
  const bounds = cueBounds(data) ?? assert.fail('Missing squish print');
  const inhale =
    (ariaInhale(RISE, 2) - highNote(RISE, 1) - 0.45) / ROLLOUT_RATE;
  for (const event of supper) {
    audio.reset();
    context.advance(0.02);
    audio.event(cue('foley-aria'));
    const singer = context.starts.at(-1) ?? assert.fail();
    audio.event(cue('special-59'));
    const stunt = context.starts.at(-1) ?? assert.fail();
    audio.event({ ...cue('donkey-punch'), move: true });
    const punch = context.starts.at(-1) ?? assert.fail();
    for (let n = 0; n < 7; n++) audio.event(cue('coin'));
    assert.equal(context.live().length, 10);
    audio.event(event);
    const cast = context.starts.at(-1) ?? assert.fail();
    assert.equal(cast.buffer, buffers.get(event.sound ?? ''));
    audio.event(event);
    assert.equal(context.starts.at(-1), cast);
    if (event.sound === 'squish') {
      const pop = (0.66 - cast.offset) / cast.playbackRate.value;
      assert.ok(pop > 0 && pop < 0.025);
      assert.ok(cast.stopAt - cast.at < inhale);
      assert.ok(bounds.end - bounds.start > cast.offset + 0.1);
    }
    context.advance(0.035);
    assert.deepEqual(singer.output?.gain.targets, []);
    for (const sound of [cast, singer, stunt, punch])
      assert.ok(context.live().includes(sound));
    audio.event({ ...cue('wallop'), footstep: 'sole-heel' });
    assert.equal(context.starts.at(-1)?.buffer, buffers.get('sole-heel'));
    assert.equal(singer.output?.gain.targets.length, 1);
    context.advance(0.02);
    assert.ok(context.live().length <= 10);
  }
});

void test('Gentle and a missing late recording skip the entire aside without a tone or a fetch', async (t) => {
  const { audio, context, buffers, tracks } = await stage(t);
  const fallback = t.mock.method(audio, 'note', () => {});
  audio.gentle = true;
  for (const event of supper) audio.event(event);
  assert.equal(context.starts.length, 0);
  audio.reset();
  audio.gentle = false;
  for (const key of names) buffers.delete(key);
  for (const event of supper) audio.event(event);
  assert.equal(context.starts.length, 0);
  assert.deepEqual(tracks, []);
  assert.equal(fallback.mock.callCount(), 0);
});
