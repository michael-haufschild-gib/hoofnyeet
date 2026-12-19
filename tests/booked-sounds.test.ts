import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as later } from 'node:timers/promises';
import { printFoley } from '../lib/game/audio/foley';
import type { Playbill } from '../lib/game/acts/casting';
import {
  generatedFor,
  GENERATED_AUDIO,
  recordedCues,
} from '../lib/game/audio/generated';
import { hostCalls } from '../lib/game/audio/arcade';
import { WORLDS } from '../lib/game/content';
import { kitFor } from '../lib/game/catalogue/kits';
import { createGame } from '../lib/game/game-state';
import { studio } from './support/studio';

const storm = [
  'foley-thunder',
  'foley-crack',
  'foley-xray',
  'foley-tenor',
  'foley-concertina',
];
const duet = ['foley-aria', 'foley-reply'];
const space = ['foley-ray', 'foley-return'];
const heat = ['foley-flare', 'foley-sizzle'];
const exclusive = [...storm, ...duet, ...space, ...heat];
const shared = GENERATED_AUDIO.filter((id) => !exclusive.includes(id));
const clinic: Playbill = {
  opening: 'bubbles',
  apex: 'rally',
  finale: 'surgery',
};

void test('all twelve grounds warm the local host, shared voices and only the booked solos', () => {
  for (const { id } of WORLDS) {
    const venue = kitFor(id);
    const guests = venue ? hostCalls(venue.guest) : [];
    for (const [bill, solos] of [
      [undefined, exclusive],
      [clinic, []],
      [{ ...clinic, opening: 'inspector' }, [...storm, ...heat]],
      [{ ...clinic, opening: 'solar' }, heat],
      [{ ...clinic, opening: 'cinema', finale: 'opera' }, duet],
      [{ ...clinic, opening: 'saucer' }, space],
      [{ ...clinic, opening: 'saucer', finale: 'opera' }, [...duet, ...space]],
    ] as const) {
      const actual = generatedFor(id, bill);
      assert.deepEqual(
        new Set(actual),
        new Set([...guests, ...shared, ...solos]),
        id + ' ' + bill?.opening,
      );
      assert.equal(actual.length, new Set(actual).size);
    }
  }
});

void test('an unbooked roll is quiet until its next performance or its recorded clip', async () => {
  const { audio } = await studio();
  const cache = new Map<string, AudioBuffer>();
  Object.assign(audio, { buffers: cache });
  try {
    const play = (bill: Playbill) =>
      audio.prepareLevel('reef', false, undefined, undefined, bill);
    await play(clinic);
    assert.deepEqual(
      exclusive.filter((key) => cache.has(key)),
      [],
    );
    assert.ok(cache.has('join-siren'));
    const click = cache.get('foley-shutter');
    const events = [
      { sound: 'foley-tenor', kind: 'weather', x: 0, y: 0 },
    ] as const;
    assert.deepEqual(recordedCues([...events]), ['foley-tenor']);
    await audio.prepare([...events], {
      ...createGame(),
      world: 'reef',
      bill: clinic,
    });
    assert.deepEqual(
      exclusive.filter((key) => cache.has(key)),
      ['foley-tenor'],
    );
    const voice = cache.get('foley-tenor');
    await play({ ...clinic, opening: 'inspector' });
    assert.deepEqual(
      exclusive.filter((key) => cache.has(key)),
      [...storm, ...heat],
    );
    assert.equal(cache.get('foley-tenor'), voice);
    assert.equal(cache.get('foley-shutter'), click);
  } finally {
    audio.dispose();
  }
});

const powers = [
  'eject',
  'blackhole',
  'nuclear',
  'gas-spring',
  'retina-zap',
  'haunted-encore',
  'organ-applause',
];

void test('fixed Quick gear prepares only reachable power and combination recordings while ordinary collisions remain universal', async () => {
  const { audio, tracks } = await studio();
  try {
    for (const [gear, special] of [
      [['spring'], []],
      [['honk', 'confetti', 'acrobat'], ['organ-applause']],
      [
        ['magnet', 'eyes', 'dynamite'],
        ['nuclear', 'gas-spring', 'retina-zap'],
      ],
      [['spring', 'beans'], ['gas-spring']],
      [
        ['eject', 'ghostly', 'piano'],
        ['eject', 'haunted-encore'],
      ],
      [['blackhole', 'magnet'], ['blackhole']],
      [['ghost', 'piano'], []],
      [undefined, powers],
    ] as const) {
      tracks.length = 0;
      await audio.prepareLevel(
        'farm',
        false,
        undefined,
        undefined,
        clinic,
        gear && { mode: 'quick', equipment: gear },
      );
      assert.deepEqual(
        new Set(tracks.filter((sound) => powers.includes(sound))),
        new Set(special),
      );
      for (const shared of [
        'ghost',
        'honk',
        'piano',
        'gallop',
        'explosion',
        'baler',
        'goose',
        'ufo',
        'farm',
      ] as const)
        assert.ok(tracks.includes(shared), shared);
    }
  } finally {
    audio.dispose();
  }
});

void test('an archived power cue remains independent of a preceding Quick kit', async () => {
  const { audio, tracks } = await studio();
  try {
    await audio.prepareLevel('moon', false, undefined, undefined, clinic, {
      mode: 'quick',
      equipment: ['spring'],
    });
    assert.equal(tracks.includes('nuclear'), false);
    tracks.length = 0;
    await audio.prepare([{ kind: 'crunch', sound: 'nuclear', x: 0, y: 0 }], {
      ...createGame(),
      phase: 'flight',
      world: 'moon',
    });
    assert.deepEqual(tracks, ['moon', 'nuclear']);
  } finally {
    audio.dispose();
  }
});

void test('the crash company warms crossover samples on v9 after the loader and retains the local host', async (t) => {
  const { audio, tracks } = await studio();
  t.after(() => audio.dispose());
  const cache = new Map<string, AudioBuffer>();
  Object.assign(audio, { buffers: cache });
  await audio.prepareLevel('reef', false, undefined, undefined, clinic, {
    mode: 'quick',
    equipment: ['spring'],
  });
  const kit = kitFor('reef');
  if (!kit) assert.fail('Missing reef guest');
  const local = hostCalls(kit.guest);
  const before = local.map((id) => cache.get(id));
  assert.ok(before.every(Boolean));
  tracks.length = 0;
  await audio.prepareComedy(8);
  assert.equal(tracks.length, 0);
  assert.equal(cache.has('foley-concertina'), false);
  await audio.prepareComedy(9);
  assert.deepEqual(
    tracks.slice().sort((a, b) => a.localeCompare(b)),
    ['blackhole', 'eject', 'gas-spring', 'organ-applause', 'retina-zap'],
  );
  assert.equal(cache.has('foley-tenor'), true);
  assert.equal(cache.has('foley-concertina'), true);
  assert.equal(cache.has('foley-thunder'), false);
  assert.equal(cache.has('foley-aria'), false);
  for (const [i, id] of local.entries()) assert.equal(cache.get(id), before[i]);
});

void test('a limited device keeps playing prepared effects without allocating on a collision', async (t) => {
  const { audio, context } = await studio();
  t.after(() => audio.dispose());
  await audio.prepareLevel('reef', false, undefined, undefined, clinic, {
    mode: 'quick',
    equipment: ['spring'],
  });
  context.declined = true;
  await audio.prepareComedy(9);
  const before = context.starts.length;
  audio.event({ kind: 'crunch', x: 0, y: 0, sound: 'foley-shutter' });
  assert.equal(context.starts.length, before + 1);
  const note = t.mock.method(audio, 'note', () => {});
  audio.event({ kind: 'crunch', x: 0, y: 0, sound: 'foley-concertina' });
  assert.equal(note.mock.callCount(), 1);
});

void test('an optional allocation failure stays limited when the rest of the restored cast is ready', async (t) => {
  const { audio, context } = await studio();
  t.after(() => audio.dispose());
  audio.music = audio.effects = false;
  await audio.prepareLevel('reef', false, undefined, undefined, clinic);
  const cue = printFoley('foley-concertina');
  const allocate = context.createBuffer.bind(context);
  let declined = 0;
  t.mock.method(
    context,
    'createBuffer',
    (channels: number, length: number, hz: number) => {
      if (length === cue.pcm.length && hz === cue.sampleRate) {
        declined++;
        throw new RangeError('No space for concertina');
      }
      return allocate(channels, length, hz);
    },
  );
  const s = createGame();
  s.world = 'reef';
  s.phase = 'results';
  audio.music = audio.effects = true;
  audio.tick(s);
  for (let i = 0; i < 120 && !context.starts.length; i++) await later(5);
  assert.equal(context.starts.length, 3);
  assert.equal(declined, 1);
  const note = t.mock.method(audio, 'note', () => {});
  audio.event({ kind: 'crunch', x: 0, y: 0, sound: 'foley-concertina' });
  assert.equal(note.mock.callCount(), 1);
  assert.equal(declined, 1);
});
