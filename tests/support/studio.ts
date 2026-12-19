import assert from 'node:assert/strict';
import { HorseAudio } from '../../lib/game/audio';
import type { AudioId } from '../../lib/game/catalogue/audio-assets';

class Parameter {
  value = 1;
  targets: number[] = [];
  ramps: { value: number; time: number }[] = [];
  cancelScheduledValues() {}
  setValueAtTime = (value: number, time: number) => {
    this.ramps.push({ value, time });
    this.value = value;
  };
  linearRampToValueAtTime = (value: number, time: number) => {
    this.ramps.push({ value, time });
    this.value = value;
  };
  setTargetAtTime(value: number) {
    this.targets.push(value);
    this.value = value;
  }
}

/** Test output node recording bus gain and connections. */
export class Output {
  output?: Output;
  gain = new Parameter();
  connect(next: Output) {
    this.output = next;
  }
  disconnect() {
    this.output = undefined;
  }
}

/** Media and mix delays both start at zero until the graph sets their length. */
export class Delay extends Output {
  delayTime = { value: 0 };
}

class Source extends Output {
  buffer: AudioBuffer | null = null;
  onended: (() => void) | null = null;
  loop = false;
  playbackRate = new Parameter();
  stopAt = Number.POSITIVE_INFINITY;
  at = 0;
  offset = 0;
  private readonly starts: Source[];
  constructor(starts: Source[]) {
    super();
    this.starts = starts;
  }
  start(time = 0, offset = 0) {
    this.starts.push(this);
    this.at = time;
    this.offset = offset;
    if (!this.loop && this.buffer)
      this.stopAt =
        time + (this.buffer.duration - offset) / this.playbackRate.value;
  }
  stop(time = 0) {
    this.stopAt = time;
  }
}

/** The audio clock and its pending sources, advanced by the test. */
export class Stage extends EventTarget {
  sampleRate = 48000;
  currentTime = 1;
  state = 'running';
  starts: Source[] = [];
  markers: Source[] = [];
  createConstantSource = () => new Source(this.markers);
  frames: number[] = [];
  declined = false;
  createGain = () => new Output();
  createDelay = () => new Delay();
  createDynamicsCompressor() {
    return Object.assign(new Output(), {
      threshold: {},
      knee: {},
      ratio: {},
      attack: {},
      release: {},
    });
  }
  createWaveShaper = this.createGain;
  createBufferSource = () => new Source(this.starts);
  createBuffer(numberOfChannels: number, length: number, sampleRate: number) {
    if (this.declined) throw new RangeError('Insufficient memory');
    const data = new Float32Array(length);
    this.frames.push(length);
    return {
      numberOfChannels,
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData: () => data,
    };
  }
  advance(seconds: number) {
    this.currentTime += seconds;
    for (const source of [...this.starts, ...this.markers]) {
      if (source.stopAt <= this.currentTime) source.onended?.();
    }
  }
  live() {
    return this.starts.filter(
      (source) =>
        source.stopAt > Math.max(source.at, this.currentTime) && source.output,
    );
  }
  async close() {
    this.state = 'closed';
  }
}

/** Install a temporary recording context for one test mix. */
export async function studio() {
  const audio = new HorseAudio({ monitor: false });
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  const replacement = { configurable: true, value: Stage };
  Object.defineProperty(globalThis, 'AudioContext', replacement);
  try {
    await audio.unlock();
  } finally {
    if (previous) Object.defineProperty(globalThis, 'AudioContext', previous);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  }
  const context: unknown = audio.context;
  assert.ok(context instanceof Stage);
  const tracks: AudioId[] = [];
  Object.assign(audio, {
    load: async (key: AudioId) => {
      tracks.push(key);
      return { duration: 30 };
    },
  });
  return { audio, context, tracks };
}
