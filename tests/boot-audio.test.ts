import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test, { type TestContext } from 'node:test';
import { cueBounds, RELEASE } from '../lib/game/audio/envelope';
import { decodeSample } from '../lib/game/audio/graph';
import { SOLE_OFFSET } from '../lib/game/audio/mix/strike';
import { bookFootsteps, LiveMix } from '../lib/game/audio/live-mix';
import { warmComedy } from '../lib/game/audio/samples';
import { createGame, type GameEvent } from '../lib/game/simulation';
import { studio } from './support/studio';

const shoes = ['sole-heel', 'sole-crack'] as const;
type Shoe = (typeof shoes)[number];
const cue = (sound: string): GameEvent => ({
  kind: 'crunch',
  sound,
  x: 0,
  y: 0,
});
const falling = cue('stomp');
const impact = (footstep: Shoe): GameEvent => ({ ...cue('wallop'), footstep });
const print = (id: Shoe) =>
  Uint8Array.from(readFileSync('public/audio/' + id + '.mp3')).buffer;

void test('both stereo shoe masters retain their measured cue points and all original ElevenLabs layers', () => {
  const dir = 'assets/audio/footsteps/';
  const clips: { originalPath: string; generator: string; sha256?: string }[] =
    JSON.parse(readFileSync(dir + 'recordings.json', 'utf8'));
  const prints: {
    id: string;
    mix: { source: string; layers: string[]; hit: number; sha256: string };
  }[] = JSON.parse(readFileSync(dir + 'prints.json', 'utf8'));
  const digest = (path: string) =>
    createHash('sha256').update(readFileSync(path)).digest('hex');
  for (const id of shoes) {
    const hit = prints.find((p) => p.id === id) ?? assert.fail(id);
    assert.equal(hit.mix.hit, SOLE_OFFSET * 1000);
    assert.equal(hit.mix.sha256, digest('public/audio/' + id + '.mp3'));
    const raw = clips.filter(
      (clip) => hit.mix.layers.includes(clip.originalPath) && clip.sha256,
    );
    assert.ok(raw.length >= 6);
    for (const clip of raw) {
      assert.equal(clip.generator, 'ElevenLabs Sound Effects');
      assert.equal(digest(clip.originalPath), clip.sha256);
    }
  }
});

void test('every real contact starts at the wet cue, independent of the dive, encoder delay or playback rate', async (t) => {
  const { audio, context, tracks } = await studio();
  t.after(() => audio.dispose());
  if (!audio.context) assert.fail('No audio');
  audio.music = false;
  const state = createGame();
  Object.assign(state, { contentVersion: 11, phase: 'landing' });
  audio.tick(state);
  for (const id of shoes)
    for (const hz of [22050, 44100, 48000])
      for (const padded of [false, true]) {
        const data = print(id);
        const bounds =
          cueBounds(data) ?? assert.fail('Missing stereo Info header');
        const skip = padded ? Math.round(bounds.start * hz) / hz : 0;
        const duration = padded ? bounds.duration : bounds.end - bounds.start;
        const sheet = context.createBuffer(2, Math.round(duration * hz), hz);
        Object.assign(context, { decodeAudioData: async () => sheet });
        const sample = await decodeSample(audio.context, data, id);
        Object.assign(audio, { buffers: new Map([[id, sample]]) });
        for (const wait of [0, 0.18, 0.208, 0.318, 0.64]) {
          audio.event(falling);
          const air = context.starts.at(-1) ?? assert.fail('Missing dive');
          assert.equal(air.buffer, sample);
          assert.equal(air.offset, skip);
          assert.ok(air.stopAt - air.at < SOLE_OFFSET - 0.02);
          context.advance(wait);
          audio.event(impact(id));
          const hit = context.starts.at(-1) ?? assert.fail('Missing impact');
          assert.notEqual(air, hit);
          assert.equal(hit.buffer, sample);
          assert.equal(hit.offset, skip + SOLE_OFFSET);
          assert.ok(air.stopAt <= hit.at + RELEASE + 1e-8);
          context.advance(0.03);
          assert.deepEqual(context.live(), [hit]);
          audio.reset();
          context.advance(0.03);
          assert.equal(context.live().length, 0);
        }
      }
  assert.deepEqual(tracks, []);
});

async function stage(t: TestContext, version = 11) {
  const { audio, context, tracks } = await studio();
  t.after(() => audio.dispose());
  audio.music = false;
  const small = context.createBuffer(1, 22050, 22050);
  const lead = context.createBuffer(2, 17856, 22050);
  const actor = context.createBuffer(1, 15876, 22050);
  const whistle = context.createBuffer(1, 9100, 22050);
  const buffers = new Map([
    ['sole-heel', lead],
    ['sole-snap', small],
    ['stomp', whistle],
    ['stamp', small],
    ['gut-bomb', small],
    ['water', small],
    ['wallop', small],
    ['foley-aria', actor],
    ['piano', small],
    ['coin', small],
    ['special-75', small],
  ] as const);
  Object.assign(audio, { buffers });
  const state = createGame();
  Object.assign(state, { contentVersion: version, phase: 'landing' });
  audio.tick(state);
  return {
    audio,
    context,
    tracks,
    buffers,
    lead,
    actor,
    whistle,
    small,
    state,
  };
}

void test('missing or muted footwear, scrubbing, clean play and archived acts cannot leak the splash', async (t) => {
  const { audio, context, buffers, lead, small, state, tracks, whistle } =
    await stage(t, 10);
  audio.event(falling);
  assert.equal(context.starts.at(-1)?.buffer, whistle);
  audio.reset();
  state.contentVersion = 11;
  audio.tick(state);
  audio.gentle = true;
  audio.event(falling);
  assert.equal(context.starts.at(-1)?.buffer, whistle);
  audio.event(impact('sole-heel'));
  assert.equal(context.starts.at(-1)?.buffer, small);
  audio.gentle = false;
  audio.event(falling);
  assert.equal(context.starts.at(-1)?.buffer, lead);
  audio.effects = false;
  audio.event(impact('sole-heel'));
  context.advance(0.4);
  assert.equal(context.live().length, 0);
  audio.effects = true;
  audio.reset();
  audio.event({ ...impact('sole-heel'), id: 'strike' });
  audio.event({ ...impact('sole-heel'), id: 'strike' });
  assert.equal(context.live().length, 1);
  assert.equal(context.live()[0]?.offset, SOLE_OFFSET);
  audio.reset();
  buffers.delete('sole-heel');
  audio.event(falling);
  assert.equal(context.starts.at(-1)?.buffer, whistle);
  context.advance(0.21);
  audio.event(impact('sole-heel'));
  assert.equal(context.starts.at(-1)?.buffer, small);
  context.advance(0.02);
  assert.deepEqual(context.live(), [context.starts.at(-1)]);
  assert.deepEqual(tracks, []);
});

void test('a late guest borrows the house splat when cold, never in Gentle', async (t) => {
  const { audio, buffers, context, lead, small, tracks } = await stage(t);
  for (const gentle of [false, true]) {
    audio.gentle = gentle;
    buffers.delete('stamp');
    audio.event(falling);
    const dive = context.starts.at(-1) ?? assert.fail();
    context.advance(0.21);
    audio.event(impact('sole-crack'));
    const contact = context.starts.at(-1) ?? assert.fail();
    assert.equal(contact.buffer, gentle ? small : lead);
    assert.equal(contact.offset, gentle ? 0 : SOLE_OFFSET);
    assert.equal(dive.stopAt, contact.at + RELEASE);
    audio.reset();
    context.advance(0.03);
  }
  assert.deepEqual(tracks, []);
});

void test('Gentle books the dry prop only, including a late guest and unmute', async () => {
  const show = new LiveMix('farm', false);
  const requested: string[] = [];
  const load = async (id: string) => {
    requested.push(id);
    return null;
  };
  const steps = (gentle: boolean) =>
    show.incidental(11, gentle).filter((id) => id.startsWith('sole-'));
  assert.deepEqual(steps(true), ['sole-suck']);
  await bookFootsteps('farm', 'zombie', show, load, true);
  assert.deepEqual(requested, ['sole-twang']);
  assert.deepEqual(steps(true), requested);
  assert.deepEqual(steps(false), ['sole-crack', 'sole-twang']);
});

void test('a crowded v11 curtain protects the aria until real contact, then clears space for the prop reply', async (t) => {
  const { audio, context, actor, lead } = await stage(t);
  audio.event(cue('foley-aria'));
  const solo = context.starts.at(-1) ?? assert.fail();
  assert.equal(solo.buffer, actor);
  const level = solo.output?.gain.value;
  audio.reset();
  context.advance(0.04);
  audio.event(cue('gut-bomb'));
  for (let n = 0; n < 9; n++) audio.event(cue('coin'));
  audio.event(cue('foley-aria'));
  const singer = context.starts.at(-1) ?? assert.fail();
  assert.equal(singer.buffer, actor);
  assert.equal(singer.output?.gain.value, level);
  context.advance(0.08);
  for (let n = 0; n < 13; n++) audio.event(cue('piano'));
  audio.event(falling);
  audio.event(cue('special-75'));
  context.advance(0.21);
  assert.ok(context.live().includes(singer));
  assert.deepEqual(singer.output?.gain.targets, []);
  audio.event(impact('sole-heel'));
  const wet = context.starts.at(-1) ?? assert.fail();
  assert.equal(wet.buffer, lead);
  assert.ok((singer.output?.gain.targets.at(-1) ?? 1) < (level ?? 0) * 0.5);
  context.advance(0.19);
  audio.event(cue('sole-snap'));
  assert.ok((wet.output?.gain.targets.at(-1) ?? 1) < 0.5);
  context.advance(0.02);
  assert.ok(context.live().length <= 10);
});

void test('the optional chorus warms one local voice only on current stages', async (t) => {
  const { audio } = await studio();
  t.after(() => audio.dispose());
  if (!audio.context) assert.fail();
  const buffers = new Map<string, AudioBuffer>();
  const booking = {
    cast: [],
    active: () => true,
    load: async () => assert.fail('Unexpected network'),
  };
  await warmComedy(audio.context, buffers, booking, 10);
  assert.ok(!buffers.has('foley-aria'));
  const count = buffers.size;
  await warmComedy(audio.context, buffers, booking, 11);
  assert.equal(buffers.size, count + 1);
  assert.ok(buffers.has('foley-aria'));
  assert.ok(!buffers.has('foley-reply'));
});
