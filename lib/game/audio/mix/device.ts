import { RELEASE } from '../envelope';

/** Start the native clock during the same input that granted audio access. */
export function createContext() {
  const platform: {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  } = globalThis;
  const Context = platform.AudioContext ?? platform.webkitAudioContext;
  return Context ? new Context() : null;
}

/** Release the native device even when the browser failed partway through setup. */
export function release(
  context: AudioContext | null,
  recording?: MediaStreamAudioDestinationNode | null,
) {
  for (const track of recording?.stream.getTracks() ?? []) track.stop();
  if (context && context.state !== 'closed') void context.close();
}

/** Music and effects can each be muted independently. The output is shared
 * by playback and recording, with no speaker connection during export. */
export function connectGraph(
  context: AudioContext,
  monitor: boolean,
  { music, effects }: { music: boolean; effects: boolean },
) {
  const master = context.createGain();
  master.gain.value = 0.8;
  const compressor = context.createDynamicsCompressor();
  // Keep the stereo lookahead intact as mono voices replace a backing track.
  compressor.channelCountMode = 'explicit';
  compressor.threshold.value = -8;
  compressor.knee.value = 5;
  compressor.ratio.value = 20;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.12;
  const limiter = context.createWaveShaper();
  const curve = new Float32Array(4096);
  for (let i = 0; i < curve.length; i++)
    curve[i] = 0.87 * Math.tanh(((i / (curve.length - 1)) * 2 - 1) * 1.2);
  limiter.curve = curve;
  limiter.oversample = '2x';
  const output = context.createGain();
  // Firefox can discard the compressor's final 6 ms when the last input
  // ends. Feed it silence for one release behind the dry mix. A zero-gain
  // branch can be skipped entirely. This one drains with the source.
  const drain = context.createDelay(RELEASE);
  drain.delayTime.value = RELEASE;
  const silence = context.createWaveShaper();
  silence.curve = new Float32Array([0, 0]);
  master.connect(drain);
  drain.connect(silence);
  silence.connect(compressor);
  master.connect(compressor);
  compressor.connect(limiter);
  limiter.connect(output);
  if (monitor) output.connect(context.destination);
  const musicGain = context.createGain();
  musicGain.gain.value = music ? 0.28 : 0;
  const duckGain = context.createGain();
  musicGain.connect(duckGain);
  duckGain.connect(master);
  const effectGain = context.createGain();
  effectGain.gain.value = effects ? 1 : 0;
  effectGain.connect(master);
  return { output, musicGain, duckGain, effectGain };
}

// The crash log calls every sound a crunch, even debris and crew cheers.
/** Feed the encoder from the same limited mix as the speakers. */
export function recordingBus(context: AudioContext, output: GainNode) {
  try {
    const destination = context.createMediaStreamDestination();
    output.connect(destination);
    return destination;
  } catch {
    throw new Error('Could not record game audio. Try saving an image.');
  }
}
