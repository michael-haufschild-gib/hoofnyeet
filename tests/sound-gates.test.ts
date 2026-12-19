import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { studioMenu } from './support/menu';
import { studio, Stage, Output, Delay } from './support/studio';
import { guardMedia, mediaBuffer } from '../lib/game/audio/media';
import { createGame } from '../lib/game/game-state';

async function player() {
  const { audio, context } = await studio();
  const mix = audio as unknown as {
    output: Output;
    duckGain: Output;
    musicGain: Output;
    effectGain: Output;
    voices: Map<unknown, unknown>;
    buffers: Map<string, unknown>;
  };
  const sample = context.createBuffer(1, 22050, 22050);
  sample.getChannelData().fill(0.63);
  mix.buffers.set('nuclear', sample);
  const hit = () =>
    audio.event({ kind: 'crunch', sound: 'nuclear', x: 0, y: 1 });
  Object.assign(context, {
    suspend: async () => {
      context.state = 'suspended';
    },
    resume: async () => {
      context.state = 'running';
    },
  });
  hit();
  context.advance(0.04);
  return { audio, context, mix, hit };
}

function ramp(node: Output, level: number, now: number) {
  const target = node.gain.ramps.at(-1);
  if (!target) assert.fail('Gain must move on the audio clock');
  assert.equal(target.value, level);
  assert.ok(
    target.time >= now + 0.004 && target.time <= now + 0.02,
    'smooth and responsive',
  );
}

void test('mute releases live effects, restores the duck and leaves no old voice on immediate unmute', async () => {
  const { audio, context, mix, hit } = await player();
  audio.effects = false;
  assert.equal(mix.voices.size, 0);
  ramp(mix.effectGain, 0, context.currentTime);
  ramp(mix.duckGain, 1, context.currentTime);
  context.advance(0.002);
  audio.music = false;
  audio.effects = true;
  ramp(mix.musicGain, 0, context.currentTime);
  ramp(mix.effectGain, 1, context.currentTime);
  audio.music = true;
  ramp(mix.musicGain, 0.28, context.currentTime);
  hit();
  assert.equal(mix.voices.size, 1);
  context.advance(0.02);
  assert.deepEqual(context.live(), [context.starts[1]]);
  assert.equal(mix.voices.size, 1, 'old onended cannot steal a new hit');
  audio.dispose();
});

void test('pause waits for silence and two interrupted pauses cannot freeze a later gesture', async () => {
  const { audio, context, mix } = await player();
  audio.pause();
  ramp(mix.output, 0, context.currentTime);
  assert.equal(context.state, 'running');
  context.advance(0.003);
  await audio.unlock();
  ramp(mix.output, 1, context.currentTime);
  context.advance(0.002);
  audio.pause();
  context.advance(0.004);
  await Promise.resolve();
  assert.equal(context.state, 'running', 'first pause already superseded');
  context.advance(0.02);
  await Promise.resolve();
  assert.equal(context.state, 'suspended');
  await audio.unlock();
  assert.equal(context.state, 'running');
  ramp(mix.output, 1, context.currentTime);
  audio.dispose();
});

void test('disposal revokes playback immediately, but closes hardware only after output drains', async () => {
  const { audio, context, mix, hit } = await player();
  const s = createGame();
  s.phase = 'flight';
  await audio.prepare([], s);
  audio.tick(s);
  context.advance(0.08);
  const output = mix.output;
  const count = context.starts.length;
  audio.dispose();
  audio.dispose();
  assert.equal(audio.context, null);
  assert.equal(context.state, 'running');
  ramp(output, 0, context.currentTime);
  hit();
  audio.tick(s);
  assert.equal(context.starts.length, count);
  context.advance(0.02);
  await Promise.resolve();
  assert.equal(context.state, 'closed');
  assert.equal(context.live().length, 0);
});

void test('leaving from pause releases the abandoned thunder without unpausing the field', async (t) => {
  const { game, audio, context } = await studioMenu(t);
  game.screen = 'game';
  game.state.phase = 'flight';
  game.setPreference('music', false);
  Object.assign(context, {
    suspend: async () => {
      context.state = 'suspended';
    },
    resume: async () => {
      context.state = 'running';
    },
  });
  audio.event({
    kind: 'weather',
    sound: 'foley-thunder',
    value: 1,
    x: 0,
    y: 0,
  });
  context.advance(0.09);
  const [thunder] = context.live();
  if (!thunder) assert.fail('expected thunder');
  game.pause(true);
  context.advance(0.03);
  await Promise.resolve();
  assert.equal(context.state, 'suspended');
  game.home();
  assert.equal(game.screen, 'home');
  assert.ok(
    thunder.stopAt > context.currentTime &&
      thunder.stopAt <= context.currentTime + 0.01,
  );
  assert.equal(thunder.output?.gain.ramps.at(-1)?.value, 0);
  await audio.unlock();
  context.advance(0.03);
  assert.equal(context.live().includes(thunder), false);
});

for (const cut of ['seek', 'mute', 'both', 'interrupted'] as const) {
  void test(`the next attack stays clean after a frozen ${cut}`, async () => {
    const { audio, context, mix, hit } = await player();
    const [old] = context.live();
    if (!old) assert.fail('expected an active hit');
    if (cut === 'interrupted') context.state = 'interrupted';
    else {
      audio.pause();
      context.advance(0.03);
      await Promise.resolve();
      assert.equal(context.state, 'suspended');
    }
    if (cut === 'mute' || cut === 'both') {
      audio.effects = false;
      if (cut === 'both') audio.music = false;
      audio.effects = true;
      audio.music = true;
    } else audio.reset();
    assert.equal(mix.voices.size, 0);
    await audio.unlock();
    const up = mix.output.gain.ramps.at(-1);
    assert.ok(up && up.value === 1);
    assert.ok(
      up.time >= old.stopAt + 0.016 && up.time <= context.currentTime + 0.04,
      'hold silence for the downstream compressor and limiter, then rise',
    );
    const before = mix.output.gain.ramps.length;
    await audio.unlock();
    assert.equal(mix.output.gain.ramps.length, before);
    hit();
    const fresh = context.starts.at(-1);
    assert.ok(fresh && fresh !== old);
    assert.ok(
      fresh.at >= up.time - 0.008,
      'the new attack cannot land in the muted gap',
    );
    context.advance(0.05);
    assert.deepEqual(context.live(), [fresh]);
    hit();
    assert.equal(
      context.starts.at(-1)?.at,
      context.currentTime + 256 / context.sampleRate,
    );
    audio.dispose();
  });
}

void test('a low-rate device clears the 2× limiter before the next title pluck', async () => {
  const { audio, context, mix } = await player();
  context.sampleRate = 8000;
  audio.pause();
  context.advance(0.04);
  await Promise.resolve();
  audio.reset();
  await audio.unlock();
  audio.titleBoop();
  const pluck = context.starts[1];
  if (!pluck) assert.fail('expected a title key');
  assert.ok(pluck.at >= context.currentTime + 0.045);
  assert.equal(mix.output.gain.ramps.at(-1)?.time, pluck.at + 0.008);
  context.advance(0.06);
  assert.ok(context.live().includes(pluck));
  audio.dispose();
});

function preview(t: TestContext, Monitor: new () => Stage) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  Object.defineProperty(globalThis, 'AudioContext', {
    configurable: true,
    value: Monitor,
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'AudioContext', previous);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  });
  return Object.assign(new EventTarget(), {
    paused: true,
    seeking: false,
  });
}

void test('pausing while the media device opens never strands an unattached context', async (t) => {
  const opened: Stage[] = [];
  class Waking extends Stage {
    override state = 'suspended';
    async resume() {
      opened.push(this);
      this.state = 'running';
    }
  }

  const media = preview(t, Waking);
  const dispose = guardMedia(media as HTMLMediaElement);
  media.paused = false;
  media.dispatchEvent(new Event('play'));
  media.paused = true;
  media.dispatchEvent(new Event('pause'));
  await Promise.resolve();
  assert.equal(opened[0]?.state, 'closed');
  dispose();
});

void test('a host that blocks worklets still buffers the entire closing fade', async () => {
  const delay = new Delay();
  const clock = {
    sampleRate: 16000,
    createDelay: () => delay,
    audioWorklet: {
      addModule: async () => {
        throw Error('blocked');
      },
    },
  };
  const buffer = await mediaBuffer(clock as unknown as BaseAudioContext);
  assert.equal(buffer, delay);
  assert.ok(delay.delayTime.value > 256 / clock.sampleRate + 0.008);
});

void test('the native player drains buffered sound across pause, quick replay and removal', async (t) => {
  const source = new Output();
  const delay = new Delay();
  const clocks: Stage[] = [];
  class Monitor extends Stage {
    override sampleRate = 22050;
    destination = new Output();
    constructor() {
      super();
      clocks.push(this);
    }
    override createDelay = () => delay;
    createMediaElementSource = () => source;
    async resume() {
      this.state = 'running';
    }
    async suspend() {
      this.state = 'suspended';
    }
  }

  const media = preview(t, Monitor);
  const stop = guardMedia(media as HTMLMediaElement);
  function play(paused: boolean) {
    media.paused = paused;
    media.dispatchEvent(new Event(paused ? 'pause' : 'play'));
  }
  assert.equal(clocks.length, 0);
  play(false);
  await Promise.resolve();
  const context = clocks[0];
  const gate = delay.output;
  assert.ok(context && gate && source.output === delay);
  context.advance(1);
  play(true);
  ramp(gate, 0, context.currentTime);
  assert.ok(
    delay.delayTime.value > gate.gain.ramps.at(-1)!.time - context.currentTime,
  );
  play(false);
  context.advance(0.08);
  await Promise.resolve();
  assert.equal(context.state, 'running');
  assert.equal(gate.gain.ramps.at(-1)?.value, 1);
  play(true);
  context.advance(0.08);
  await Promise.resolve();
  assert.equal(context.state, 'suspended');
  play(false);
  context.advance(0.08);
  stop();
  play(false);
  ramp(gate, 0, context.currentTime);
  assert.equal(context.state, 'running');
  context.advance(0.08);
  await Promise.resolve();
  assert.equal(context.state, 'closed');
  assert.equal(clocks.length, 1);
});
