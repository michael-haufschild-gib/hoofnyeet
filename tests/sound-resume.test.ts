import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate as turn } from 'node:timers/promises';
import {
  CROSSOVER_AUDIO,
  levelAudio,
  type AudioId,
} from '../lib/game/catalogue/audio-assets';
import { createGame, type GameState } from '../lib/game/game-state';
import type { Soundtrack } from '../lib/game/audio/music';
import { studio } from './support/studio';

const bill = { opening: 'cinema', apex: 'rally', finale: 'surgery' } as const;
const kit = { mode: 'quick', equipment: ['spring'] } as const;

async function quiet(t: TestContext, world: 'farm' | 'reef', version = 10) {
  const { audio, context } = await studio();
  const song = world === 'farm' ? 'farm' : 'afterlife';
  const buffers = new Map<string, AudioBuffer>();
  const requests: AudioId[] = [];
  const missing = new Set<AudioId>();
  const opening = Promise.withResolvers<void>();
  const late = Promise.withResolvers<void>();
  const sample = context.createBuffer(
    1,
    72000,
    48000,
  ) as unknown as AudioBuffer;
  const load = async (id: AudioId) => {
    if (buffers.has(id)) return buffers.get(id);
    requests.push(id);
    if (id === 'lovelight') await late.promise;
    await opening.promise;
    if (missing.has(id)) return null;
    buffers.set(id, sample);
    return sample;
  };
  Object.assign(audio, { buffers, load });
  t.after(() => {
    audio.dispose();
    opening.resolve();
    late.resolve();
  });
  audio.effects = audio.music = false;
  await audio.prepareLevel(world, false, undefined, undefined, bill, kit);
  const state: GameState = {
    ...createGame(),
    world,
    phase: 'countdown',
    contentVersion: version,
  };
  audio.tick(state);
  const { soundtrack } = audio as unknown as { soundtrack: Soundtrack };
  const band = t.mock.method(soundtrack, 'prepare');
  async function settleScore() {
    const pending = band.mock.calls[0]?.result;
    if (!pending) assert.fail('the arrangement starts at unmute');
    await pending;
    await turn();
  }
  const loops = () => context.starts.filter((source) => source.loop);
  return {
    audio,
    context,
    state,
    song,
    requests,
    missing,
    buffers,
    opening,
    late,
    band,
    settleScore,
    loops,
  };
}

void test('a paused unmute starts the six attacks on Resume and queues the song before any crossover', async (t) => {
  const { audio, context, state, opening, requests, song, settleScore } =
    await quiet(t, 'farm');
  Object.assign(context, {
    suspend: async () => {
      context.state = 'suspended';
    },
    resume: async () => {
      context.state = 'running';
    },
  });
  audio.pause();
  context.advance(0.05);
  await turn();
  assert.equal(context.state, 'suspended');
  audio.music = audio.effects = true;
  await audio.unlock();
  const files = levelAudio('farm', false, kit, bill);
  assert.deepEqual(requests, files.slice(0, 6));
  audio.tick(state);
  await settleScore();
  audio.tick(state);
  assert.equal(requests.length, 6);
  opening.resolve();
  await turn();
  assert.equal(requests[6], song);
  assert.deepEqual(requests, [...files, ...CROSSOVER_AUDIO, 'bent-axle']);
});

void test('restoring an older invitation leaves the crossover cast off the queue', async (t) => {
  const { audio, state, opening, requests } = await quiet(t, 'farm', 8);
  opening.resolve();
  audio.effects = true;
  audio.tick(state);
  await turn();
  assert.deepEqual(
    requests,
    levelAudio('farm', false, kit, bill).filter((id) => id !== 'farm'),
  );
});

for (const [world, phase, count] of [
  ['farm', 'runup', 1],
  ['farm', 'flight', 3],
  ['reef', 'results', 3],
] as const) {
  void test(`a late streetlight cannot silence the restored ${world} ${phase}`, async (t) => {
    const {
      audio,
      state,
      opening,
      late,
      buffers,
      requests,
      song,
      settleScore,
      loops,
    } = await quiet(t, world);
    state.phase = phase;
    if (phase === 'runup') state.firstRun = 'waiting';
    opening.resolve();
    audio.music = audio.effects = true;
    audio.tick(state);
    await settleScore();
    assert.equal(requests.includes('lovelight'), true);
    assert.equal(buffers.has('lovelight'), false);
    assert.equal(buffers.has(song), world === 'farm');
    if (phase !== 'results') audio.tick(state);
    await turn();
    assert.equal(loops().length, count);
    late.resolve();
    await turn();
    audio.tick(state);
    await turn();
    assert.equal(loops().length, count);
  });
}

void test('declined local music restores exactly one standby over a stalled cast', async (t) => {
  const { audio, context, state, opening, requests, song, settleScore, loops } =
    await quiet(t, 'reef');
  context.declined = true;
  state.phase = 'results';
  audio.music = audio.effects = true;
  audio.tick(state);
  await settleScore();
  assert.equal(requests.length, 6);
  opening.resolve();
  await turn();
  assert.equal(requests[6], song);
  assert.equal(loops().length, 1);
  assert.equal(requests.filter((id) => id === song).length, 1);
});

void test('a missing incidental download retries on impact without failing the restored course', async (t) => {
  const { audio, state, opening, late, missing, requests, buffers } =
    await quiet(t, 'farm');
  const stage = audio as unknown as { prepareSet: () => Promise<void> };
  const restore = t.mock.method(stage, 'prepareSet');
  const tone = t.mock.method(audio, 'note', () => {});
  missing.add('blackhole');
  opening.resolve();
  late.resolve();
  audio.effects = true;
  audio.tick(state);
  const done = restore.mock.calls[0]?.result;
  if (!done) assert.fail('No restored course');
  await done;
  assert.equal(buffers.has('blackhole'), false);
  missing.clear();
  audio.event({ kind: 'crunch', x: 0, y: 0, sound: 'blackhole' });
  await turn();
  assert.equal(requests.filter((id) => id === 'blackhole').length, 2);
  assert.equal(tone.mock.callCount(), 1);
  assert.equal(buffers.has('blackhole'), true);
});

for (const phase of ['results', 'flight'] as const) {
  void test(`a ready song on ${phase} starts only when needed during a delayed arrangement`, async (t) => {
    const { audio, state, opening, requests, band, loops } = await quiet(
      t,
      'farm',
    );
    const pending = Promise.withResolvers<void>();
    t.after(() => pending.resolve());
    band.mock.mockImplementation(() => pending.promise);
    state.phase = phase;
    opening.resolve();
    audio.music = true;
    audio.tick(state);
    await turn();
    if (phase === 'flight') {
      audio.tick(state);
      await turn();
    }
    assert.deepEqual(requests, ['farm']);
    assert.equal(loops().length, phase === 'flight' ? 0 : 1);
    pending.resolve();
    await turn();
    if (phase === 'flight') audio.tick(state);
    await turn();
    assert.equal(loops().length, 1);
  });
}

for (const [world, phase] of [
  ['farm', 'flight'],
  ['reef', 'results'],
] as const) {
  void test(`the ${world} ${phase} score starts even with all six downloads held`, async (t) => {
    const { audio, state, opening, requests, settleScore, loops } = await quiet(
      t,
      world,
    );
    state.phase = phase;
    audio.music = audio.effects = true;
    audio.tick(state);
    await settleScore();
    if (phase !== 'results') audio.tick(state);
    assert.equal(requests.length, 6);
    assert.equal(loops().length, 3);
    opening.resolve();
    await turn();
    audio.tick(state);
    assert.equal(loops().length, 3);
  });
}

async function pendingGesture(t: TestContext, now = () => 1000) {
  t.mock.method(performance, 'now', now);
  const { audio, context, buffers, state, opening, late } = await quiet(
    t,
    'reef',
  );
  audio.effects = true;
  opening.resolve();
  late.resolve();
  await audio.prepareLevel('reef', false, undefined, undefined, bill, kit);
  state.phase = 'runup';
  state.firstRun = 'waiting';
  audio.tick(state);
  const device = Promise.withResolvers<void>();
  Object.assign(context, {
    suspend: async () => {
      context.state = 'suspended';
    },
    resume: async () => {
      await device.promise;
      context.state = 'running';
    },
  });
  audio.pause();
  context.advance(0.05);
  await turn();
  assert.equal(context.state, 'suspended');
  const wake = audio.unlock();
  const tap = { kind: 'tap', x: 90, y: 0, time: 2.5 } as const;
  audio.event({
    ...tap,
    kind: 'weather',
    sound: 'foley-shutter',
    id: 'clapper',
  });
  audio.event(tap);
  assert.equal(context.starts.length, 0);
  const resume = async () => {
    device.resolve();
    await wake;
  };
  return { audio, context, buffers, resume, tap, device, wake };
}

void test('a live Run wakes its cached opening shot and accented hoof on the same downbeat', async (t) => {
  const { audio, context, buffers, resume, tap } = await pendingGesture(t);
  audio.event({ ...tap, kind: 'weather', sound: 'foley-shutter', id: 'later' });
  await resume();
  audio.event({
    ...tap,
    kind: 'weather',
    sound: 'foley-shutter',
    id: 'clapper',
  });
  assert.deepEqual(
    context.starts.map((s) => s.buffer),
    [buffers.get('foley-shutter'), buffers.get('gallop')],
  );
  const [shot, foot] = context.starts;
  if (!shot || !foot) assert.fail('missing attack');
  assert.equal(shot.at, foot.at);
  assert.ok(foot.at > context.currentTime);
  assert.ok(foot.output?.gain.ramps.some((p) => p.value === 0.19));
  assert.equal(foot.output?.gain.ramps.at(-1)?.value, 0);
});

for (const cut of [
  'reset',
  'mute',
  'pause',
  'dispose',
  'seekMusic',
  'delay',
] as const) {
  void test(`a pending gesture cannot replay stale effects after ${cut}`, async (t) => {
    let now = 1000;
    const { audio, context, resume } = await pendingGesture(t, () => now);
    if (cut === 'mute') {
      audio.effects = false;
      audio.effects = true;
    } else if (cut === 'delay') now += 500;
    else audio[cut]();
    await resume();
    assert.equal(context.starts.length, 0);
  });
}

void test('a second suspended input replaces an older gesture without stacking voices', async (t) => {
  const { audio, context, buffers, resume, tap } = await pendingGesture(t);
  const next = audio.unlock();
  audio.event(tap);
  await resume();
  await next;
  assert.deepEqual(
    context.starts.map((s) => s.buffer),
    [buffers.get('gallop')],
  );
});

void test('a denied device leaves no deferred action for the next successful resume', async (t) => {
  const { audio, context, wake, device, tap } = await pendingGesture(t);
  device.reject(new Error('denied'));
  await wake;
  assert.equal(Reflect.get(audio, 'opening'), undefined);
  Object.assign(context, {
    resume: async () => {
      context.state = 'running';
    },
  });
  await audio.unlock();
  assert.equal(context.starts.length, 0);
  audio.event(tap);
  assert.equal(context.starts.length, 1);
});
