import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { HorseAudio } from '../lib/game/audio';
import { GameRenderer } from '../lib/game/renderer';
import {
  createGame,
  type GameEvent,
  type GameState,
} from '../lib/game/game-state';
import { recordClip } from '../lib/game/sharing/clip';
import type { Recording } from '../lib/game/session/model';

class Channel extends EventTarget {
  enabled = true;
  readyState = 'live';
  stop() {
    this.readyState = 'ended';
  }
}

class Mixer extends EventTarget {
  sampleRate = 48000;
  state = 'running';
  currentTime = 1;
  drained = false;
  createGain() {
    return {
      connect() {},
      gain: {
        value: 1,
        cancelScheduledValues() {},
        setValueAtTime() {},
        setTargetAtTime() {},
        linearRampToValueAtTime() {},
      },
    };
  }
  createConstantSource() {
    const marker = {
      onended: null as (() => void) | null,
      start() {},
      stop: (end: number) =>
        queueMicrotask(() => {
          this.currentTime = end;
          this.drained = true;
          marker.onended?.();
        }),
    };
    return marker;
  }
  createWaveShaper() {
    return { connect() {} };
  }
  createDelay() {
    return { connect() {}, delayTime: { value: 0 } };
  }
  createDynamicsCompressor() {
    return {
      connect() {},
      threshold: {},
      knee: {},
      ratio: {},
      attack: {},
      release: {},
    };
  }
  createMediaStreamDestination() {
    const tracks = [new Channel()];
    return {
      stream: { getTracks: () => tracks, getAudioTracks: () => tracks },
    };
  }
  close() {
    this.state = 'closed';
  }
}

class Surface extends EventTarget {
  private readonly words: string[];
  constructor(words: string[]) {
    super();
    this.words = words;
  }

  getContext() {
    return {
      drawImage() {},
      fillRect() {},
      fillText: (line: string) => this.words.push(line),
      measureText: (line: string) => ({ width: line.length * 12 }),
      canvas: this,
    };
  }
  getBoundingClientRect() {
    return { width: 800, height: 450 };
  }
  captureStream() {
    const video = new Channel();
    const sound: Channel[] = [];
    return {
      getTracks: () => [video, ...sound],
      getVideoTracks: () => [video],
      getAudioTracks: () => sound,
      addTrack: (track: Channel) => sound.push(track),
    };
  }
}

class Wordmark {
  naturalWidth = 400;
  naturalHeight = 80;
  onload?: () => void;
  set src(_url: string) {
    this.onload?.();
  }
}

function display(t: TestContext, step: number) {
  const words: string[] = [];
  const mixer = new Mixer();
  let now = 0,
    live = false;
  class Encoder {
    onstop?: () => void;
    ondataavailable?: (chunk: { data: Blob }) => void;
    state = 'inactive';
    start() {
      this.state = 'recording';
      live = true;
    }
    stop() {
      this.state = 'inactive';
      live = false;
      assert.equal(
        mixer.drained,
        true,
        'allow the final audio ramp to play before closing the encoder',
      );
      this.ondataavailable?.({ data: new Blob(['frame']) });
      this.onstop?.();
    }
  }
  const platform = {
    AudioContext: function RecordingContext() {
      return mixer;
    },
    MediaRecorder: Encoder,
    window: new EventTarget(),
    document: Object.assign(new EventTarget(), {
      createElement: () => new Surface(words),
    }),
    Image: Wordmark,
    requestAnimationFrame(frame: FrameRequestCallback) {
      queueMicrotask(() => {
        now += step;
        frame(now);
      });
      return now;
    },
  };
  for (const [name, value] of Object.entries(platform)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  return { now: () => now, live: () => live, words };
}

async function watch(
  t: TestContext,
  film: Recording,
  refresh = 8,
  captions = false,
) {
  const clock = display(t, refresh);
  const prepared: string[] = [],
    hats: string[] = [];
  const audible: { cue: string; at: number; live: boolean }[] = [];
  const effects: string[] = [];
  const frames: { pose: GameState; effects: string[] }[] = [];
  const audio = HorseAudio.prototype;
  const picture = GameRenderer.prototype;
  let gentle: boolean | undefined;
  t.mock.method(
    audio,
    'prepare',
    async function (this: HorseAudio, events: GameEvent[]) {
      gentle = this.gentle;
      prepared.push(...events.map((e) => e.sound ?? e.kind));
    },
  );
  t.mock.method(audio, 'tick', () => {});
  t.mock.method(audio, 'event', (e: GameEvent) => {
    audible.push({
      cue: e.sound ?? e.kind,
      at: clock.now(),
      live: clock.live(),
    });
  });
  t.mock.method(picture, 'load', async () => {});
  t.mock.method(picture, 'prepareLevel', async function (this: GameRenderer) {
    hats.push(this.hat);
  });
  t.mock.method(picture, 'prepareHat', async (hat: string) => {
    hats.push(hat);
  });
  t.mock.method(picture, 'event', (e: GameEvent) => {
    effects.push(e.sound ?? e.kind);
  });
  t.mock.method(picture, 'draw', (pose: GameState) => {
    frames.push({ pose, effects: effects.splice(0) });
  });
  const original = structuredClone(film);
  const progress: number[] = [];
  await recordClip(
    film,
    {
      duration: 8,
      portrait: true,
      captions,
      signal: new AbortController().signal,
      progress: (n) => progress.push(n),
    },
    clock.now,
  );
  assert.equal(gentle, !!film.appearance?.gentle);
  assert.deepEqual(film, original);
  assert.equal(progress.at(-1), 1);
  return { prepared, hats, audible, frames, words: clock.words };
}

function pose(time: number): GameState {
  return {
    ...createGame(),
    phase: 'flight',
    x: time * 100,
    time,
    sceneTime: time - 0.5,
  };
}

void test('the encoder sees exact opening effects and hears the first chord before the next refresh', async (t) => {
  const movie = await watch(t, {
    duration: 0.125,
    frames: [pose(2), pose(2.125)],
    events: [
      { time: 1.75, kind: 'flap', x: 0, y: 0 },
      { time: 2, kind: 'bounce', x: 0, y: 0 },
      { time: 2, kind: 'weather', sound: 'foley-crack', x: 0, y: 0 },
      { time: 2, kind: 'weather', sound: 'foley-xray', x: 0, y: 0 },
      { time: 2.125, kind: 'land', x: 0, y: 0 },
    ],
  });
  assert.deepEqual(movie.frames[0]?.effects, [
    'flap',
    'bounce',
    'foley-crack',
    'foley-xray',
  ]);
  assert.deepEqual(
    movie.frames.flatMap((frame) => frame.effects),
    ['flap', 'bounce', 'foley-crack', 'foley-xray', 'land'],
  );
  assert.deepEqual(movie.audible.slice(0, 3), [
    { cue: 'bounce', at: 0, live: true },
    { cue: 'foley-crack', at: 0, live: true },
    { cue: 'foley-xray', at: 0, live: true },
  ]);
  assert.equal(movie.audible.length, 4);
  assert.equal(movie.audible.at(-1)?.cue, 'land');
  assert.equal(movie.frames.at(-1)?.pose.time, 2.125);
  assert.ok((movie.frames[1]?.pose.time ?? 0) >= 2 + 1 / 30);
});

void test('the last eight seconds warm only visible outfits and audible cues from a mixed vintage track', async (t) => {
  const movie = await watch(
    t,
    {
      duration: 11,
      appearance: { hat: 'brain', gentle: true, reduced: false },
      frames: [
        pose(1),
        { ...pose(3), outfit: { hat: 'space', ponyId: 'bubblegum' } },
        pose(3.5),
        pose(4.5),
        pose(12),
      ],
      events: [
        { time: 30, kind: 'ghost', x: 0, y: 0 },
        { time: 1, kind: 'weather', sound: 'foley-flare', x: 0, y: 0 },
        { kind: 'jump', x: 0, y: 0 },
        { time: 4.06, kind: 'land', x: 0, y: 0 },
        { time: 3.9, kind: 'flap', x: 0, y: 0 },
        { time: 4.03, kind: 'flip', x: 0, y: 0 },
        { time: 4, kind: 'weather', sound: 'foley-thunder', x: 0, y: 0 },
      ],
    },
    80,
  );
  assert.deepEqual(movie.prepared, ['foley-thunder', 'flip', 'land']);
  assert.deepEqual(
    movie.audible.map((entry) => entry.cue),
    movie.prepared,
  );
  assert.deepEqual(movie.frames[0]?.effects, ['flap', 'foley-thunder']);
  assert.deepEqual(movie.frames[1]?.effects, ['flip', 'land']);
  assert.equal(movie.frames[0]?.pose.x, 400);
  assert.equal(movie.frames[0]?.pose.sceneTime, 3.5);
  assert.deepEqual(new Set(movie.hats), new Set(['space']));
  assert.equal(movie.frames.at(-1)?.pose.outfit?.ponyId, 'bubblegum');
});

void test('sustained slow phone refreshes cannot stretch the encoded clock or delay thunder behind the music', async (t) => {
  const movie = await watch(
    t,
    {
      duration: 8,
      frames: [pose(4), pose(12)],
      events: [
        { time: 4.25, kind: 'weather', sound: 'foley-thunder', x: 0, y: 0 },
        { time: 6, kind: 'ring', x: 0, y: 0 },
        { time: 10, kind: 'flip', x: 0, y: 0 },
        { time: 12, kind: 'land', x: 0, y: 0 },
      ],
    },
    125,
  );
  assert.deepEqual(
    movie.audible.map((entry) => entry.at),
    [250, 2000, 6000, 8000],
  );
  assert.equal(movie.frames.at(-1)?.pose.time, 12);
});

void test('a film missing vintage score fields still exports with captions and finishes on its actual attempt total', async (t) => {
  const start = pose(1);
  Reflect.deleteProperty(start, 'distance');
  Reflect.deleteProperty(start, 'havoc');
  const finish = { ...pose(1.125), distance: 388.24, style: 306, havoc: 1300 };
  const { words } = await watch(
    t,
    { duration: 0.125, frames: [start, finish], events: [] },
    50,
    true,
  );
  assert.equal(words[1], '0.0 m  ·  0 STYLE  ·  0 HAVOC  ·  0 PTS');
  assert.equal(
    words.at(-1),
    '388.2 m  ·  306 STYLE  ·  1300 HAVOC  ·  5488 PTS',
  );
});
