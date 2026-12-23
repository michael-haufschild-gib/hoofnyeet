import assert from 'node:assert/strict';
import test from 'node:test';
import { RELEASE } from '../lib/game/audio/envelope';
import { recordedSet } from '../lib/game/audio/live-mix';
import { createGame, type GameEvent } from '../lib/game/simulation';
import { voices } from '../lib/game/special/bank';
import { studio } from './support/studio';

const live = { kind: 'crunch', x: 0, y: 0 } as const;
const falling: GameEvent = { ...live, sound: 'stomp' };

type Source = Awaited<ReturnType<typeof studio>>['context']['starts'][number];

function checkRelease(previous: Source, next: Source) {
  const stop = next.at + RELEASE;
  assert.equal(previous.stopAt, stop);
  assert.deepEqual(previous.output?.gain.ramps.at(-1), {
    time: stop,
    value: 0,
  });
}

async function setup(
  t: test.TestContext,
  program: GameEvent[],
  recorded: boolean,
  gentle = false,
) {
  const { audio, context } = await studio();
  t.after(() => audio.dispose());
  const state = createGame();
  state.phase = 'landing';
  audio.gentle = gentle;
  const { files, cues } = recordedSet(program, state, gentle);
  const keys = recorded
    ? [...files, ...cues]
    : [
        'stomp',
        'stamp',
        'sole-heel',
        'sole-crack',
        'coin',
        'wind',
        'ring',
        'gut-bomb',
        ...voices,
      ];
  const buffers = new Map(
    keys.map((key) => [key, context.createBuffer(1, 22050, 22050)]),
  );
  Object.assign(audio, { buffers });
  if (recorded) await audio.prepare(program, state);
  function play(event: GameEvent) {
    const index = context.starts.length;
    audio.event(event);
    return context.starts[index] ?? assert.fail('No attack for ' + event.sound);
  }
  return { play, context, buffers, files };
}

void test('both soles cut the whistle on the support tick in live and replay audio, including the clean stamp', async (t) => {
  for (const recorded of [false, true]) {
    for (const gentle of [true, false]) {
      for (const footstep of ['sole-heel', 'sole-crack'] as const) {
        const impact = { ...live, sound: 'wallop', footstep };
        const key = gentle ? 'stamp' : footstep;
        const { play, context, buffers, files } = await setup(
          t,
          [falling, impact],
          recorded,
          gentle,
        );
        assert.equal(files.includes(key), true);
        assert.equal(files.includes(footstep), !gentle);
        const whistle = play(falling);
        context.advance(0.207);
        const hit = play(impact);
        assert.equal(hit.buffer, buffers.get(key));
        checkRelease(whistle, hit);
        context.advance(0.02);
        assert.deepEqual(context.live(), [hit]);
      }
    }
  }
});

void test('all 78 SPECIAL voices hand off within one release, leaving other sounds running in live and recorded play', async (t) => {
  const program: GameEvent[] = voices.map((sound, index) => ({
    ...live,
    sound,
    move: true,
    time: index * 0.08,
  }));
  assert.equal(program.length, 78);
  const other = { ...live, sound: 'coin' };
  for (const replay of [false, true]) {
    const { play, context, buffers } = await setup(
      t,
      [other, ...program],
      replay,
    );
    const coin = play(other);
    const end = coin.stopAt;
    let previous: Source | undefined;
    for (const event of program) {
      const start = play(event);
      assert.equal(start.buffer, buffers.get(event.sound ?? ''));
      if (previous) checkRelease(previous, start);
      assert.equal(coin.stopAt, end);
      context.advance(0.08);
      assert.equal(context.live().filter((v) => v !== coin).length, 1);
      previous = start;
    }
  }
});

void test('two actions posted on one replay tick cancel the pending take and keep only the replacement', async (t) => {
  const first = { ...live, sound: 'special-01' };
  const second = { ...live, sound: 'special-78' };
  const { play, context } = await setup(t, [first, second], true);
  const pending = play(first);
  const next = play(second);
  assert.equal(next.at, pending.at);
  assert.equal(pending.stopAt, next.at);
  context.advance(0.04);
  assert.deepEqual(context.live(), [next]);
});

void test('a passing stunt parts the wind in either order, preserving the ring and the next glide', async (t) => {
  const glide = { ...live, kind: 'glide', sound: 'wind' } as const;
  const stunt = { ...live, kind: 'crew', sound: 'special-65' } as const;
  const ring = { ...live, sound: 'ring' };
  for (const program of [
    [glide, stunt],
    [stunt, glide],
  ]) {
    const { play, context } = await setup(t, [...program, ring], true);
    const ordinary = play(glide);
    const level = ordinary.output?.gain.value ?? 0;
    assert.ok(level > 0);
    assert.deepEqual(ordinary.output?.gain.targets, []);
    context.advance(1.2);
    const starts = program.map((e) => {
      context.advance(0.12);
      return play(e);
    });
    const wind = starts[program.indexOf(glide)];
    const targets = wind?.output?.gain.targets ?? [];
    const dip = targets[0] ?? 0;
    assert.ok(dip > 0 && dip < level * 0.5);
    assert.equal(targets.at(-1), level);
    assert.deepEqual(play(ring).output?.gain.targets, []);
    const next = play(stunt);
    assert.equal(targets.at(-2), dip);
    assert.equal(targets.at(-1), level);
    assert.ok(wind && context.live().includes(wind));
    context.advance(1.2);
    assert.ok(next.stopAt < context.currentTime);
    assert.deepEqual(play(glide).output?.gain.targets, []);
  }
});

void test('the stunt keeps its authored level in a pile without lifting debris', async (t) => {
  const stunt = {
    ...live,
    kind: 'crew',
    sound: 'special-63',
    value: 0.94,
  } as const;
  const coin = { ...live, sound: 'coin' };
  const { play, context } = await setup(t, [coin, stunt], false);
  const solo = play(stunt).output?.gain.value ?? 0;
  const clear = play(coin).output?.gain.value ?? 0;
  assert.ok(solo > 0 && clear > 0);
  context.advance(1.2);
  play({ ...live, sound: 'gut-bomb' });
  for (let i = 0; i < 3; i++) play(coin);
  assert.equal(play(stunt).output?.gain.value, solo);
  assert.ok((play(coin).output?.gain.value ?? Infinity) < clear);
});
