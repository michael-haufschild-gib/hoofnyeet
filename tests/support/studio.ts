import assert from 'node:assert/strict';
import { HorseAudio } from '../../lib/game/audio';
import type { AudioId } from '../../lib/game/catalogue/audio-assets';

class Parameter {
  value = 1;
  targets: number[] = [];
  cancelScheduledValues() {}
  setValueAtTime = (value: number) => {
    this.value = value;
  };
  linearRampToValueAtTime = this.setValueAtTime;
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

class Source extends Output {
  buffer: AudioBuffer | null = null;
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
  }
  stop(time = 0) {
    this.stopAt = time;
  }
}

class Stage {
  currentTime = 1;
  state = 'running';
  starts: Source[] = [];
  frames: number[] = [];
  declined = false;
  createGain = () => new Output();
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
  live() {
    return this.starts.filter(
      (source) => source.stopAt > this.currentTime && source.output,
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
