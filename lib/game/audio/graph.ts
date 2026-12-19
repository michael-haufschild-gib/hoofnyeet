import {
  contactSound,
  soundPriority,
  type AudioId,
} from '../catalogue/audio-assets';
import type { GeneratedId } from './generated';
import type { GameEvent } from '../game-state';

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
export function release(context: AudioContext | null) {
  if (context && context.state !== 'closed') void context.close();
}

// A slap can ring for 100ms in a 520ms file. During decode, remember
// when its last peak falls below -26 dBFS for good. At full polyphony a
// new impact can reclaim that masked tail without touching a fresh hit.
const endings = new WeakMap<AudioBuffer, number>();
function tailOf(buffer: AudioBuffer) {
  if (buffer.numberOfChannels !== 1 || !buffer.duration || buffer.duration > 3)
    return buffer;
  const samples = buffer.getChannelData(0);
  let last = samples.length - 1;
  while (last > 0 && Math.abs(samples[last] ?? 0) < 0.05) last--;
  endings.set(buffer, last / buffer.sampleRate + 0.024);
  return buffer;
}

/** Accept either WebKit's callback-only decode or the modern promise.
 * Both paths settle a single request from one native decode. */
export function decodeSample(context: AudioContext, data: ArrayBuffer) {
  return new Promise<AudioBuffer>((resolve, reject) => {
    const work = context.decodeAudioData(data, resolve, reject);
    void work?.then(resolve, reject);
  }).then(tailOf);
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
// Leave the beat audible for taps and reserve ducking for the big hits.
function heavyImpact(e: GameEvent) {
  if (e.kind === 'land') return true;
  if (e.kind !== 'crunch') return false;
  return !e.sound || e.sound === 'nuclear' || (e.freeze ?? 0) >= 0.055;
}

/** Dip the music briefly for big hits without automating its mute gate. */
export function duckImpact(duck: GainNode, c: AudioContext, e: GameEvent) {
  if (!heavyImpact(e)) return;
  duck.gain.cancelScheduledValues(c.currentTime);
  duck.gain.setTargetAtTime(0.41, c.currentTime, 0.02);
  duck.gain.setTargetAtTime(1, c.currentTime + 0.16, 0.12);
}

type Effect = AudioId | GeneratedId;
type Voice = {
  priority: number;
  gain: GainNode;
  until: number;
  at: number;
  id?: Effect;
  contact?: boolean;
};

/** Playing effects, including fallback tones while a sample is still loading. */
export class Voices extends Map<AudioScheduledSourceNode, Voice> {
  // A quiet gap between two impacts must not abruptly put the backing
  // noises in front again. A seek resets this with the voices themselves.
  pileUntil = -Infinity;
}

function finish(
  voices: Voices,
  source: AudioScheduledSourceNode,
  stop: boolean,
) {
  source.onended = null;
  if (stop) source.stop();
  source.disconnect();
  voices.get(source)?.gain.disconnect();
  voices.delete(source);
}

/** Cut every effect tail before rewinding, exporting, or starting another run. */
export function stopVoices(voices: Voices) {
  voices.pileUntil = -Infinity;
  for (const source of voices.keys()) finish(voices, source, true);
}

// Leave one audible attack when a slow display delivers a whole pile
// together. An action can still take a softer hit's slot.
function rank(voice: Voice, now: number, action: boolean) {
  if (action && voice.until <= now && voice.priority < 3) return -1;
  if (!action && voice.contact && now - voice.at < 0.06) return 2;
  return voice.priority;
}

// A live attack can replace a lower priority or a spent sample.
function reserve(
  voices: Voices,
  priority: number,
  now: number,
  action = false,
) {
  if (voices.size < 10) return true;
  let victim: AudioScheduledSourceNode | undefined;
  let lowest = priority;
  for (const [voice, meta] of voices) {
    const current = rank(meta, now, action);
    if (current < lowest) {
      victim = voice;
      lowest = current;
    }
  }
  if (!victim) return false;
  finish(voices, victim, true);
  return true;
}

function start(
  voices: Voices,
  source: AudioScheduledSourceNode,
  bus: GainNode,
  voice: Voice,
) {
  source.connect(voice.gain);
  voice.gain.connect(bus);
  source.start();
  voices.set(source, voice);
  source.onended = () => finish(voices, source, false);
}

function foreground(id: Effect) {
  if (id === 'donkey-punch' || id === 'hell-burp') return 1;
  return contactSound(id)?.emphasis;
}

// The spring under a jam and slapstick reactions can ring together
// for a whole second. Let a player's next punch or boost through.
function pilePriority(id: Effect) {
  if (id === 'pig-turbo') return 2;
  if (id === 'gas-spring' || id === 'whoop' || id.startsWith('foley-'))
    return 1;
  return soundPriority(id);
}

// A bumper or a pack of animals can trigger the exact same recording
// several times in one frame. A blocked vent also fires faster than its
// spring's 370ms windup. Preserve one clear attack for each beat.
const separation: Partial<Record<Effect, number>> = {
  woodbreak: 0.042,
  boing: 0.042,
  kick: 0.042,
  'foley-oh': 0.042,
  teethchomp: 0.042,
  piano: 0.042,
  'gas-spring': 0.43,
};
function doubleStrike(voices: Voices, id: Effect, at: number) {
  const gap = separation[id];
  if (!gap) return false;
  for (const voice of voices.values())
    if (voice.id === id && at - voice.at < gap) return true;
  return false;
}

// A busy wreck needs the short attacks of the hands and the snap of
// a rupture to speak over the long spring, jet and crew sounds.
function balance(
  id: Effect,
  priority: number,
  lead: number | undefined,
  busy: boolean,
) {
  if (lead !== undefined) return busy ? lead : 1;
  if (id === 'pig-turbo') return 0.54;
  if (id === 'boing' || id === 'kick') return 0.78;
  if (!priority) return 0.56;
  if (!busy) return 1;
  return priority === 3 ? 0.69 : 0.59;
}

/** A cached clip, pitched and scaled for the event that triggered it. */
export function playBuffer(
  c: AudioContext,
  bus: GainNode,
  voices: Voices,
  buffer: AudioBuffer,
  id: Effect,
  volume: number,
  rate: number,
) {
  const at = c.currentTime;
  const lead = foreground(id);
  const contact = lead !== undefined;
  if (contact) voices.pileUntil = at + 1.2;
  const pile = at < voices.pileUntil;
  if (pile && doubleStrike(voices, id, at)) return;
  const motor = pile && id === 'pig-turbo';
  const priority = pile ? pilePriority(id) : soundPriority(id);
  if (!reserve(voices, priority, at, contact || motor)) return;
  const source = c.createBufferSource();
  const gain = c.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const trim = pile ? balance(id, priority, lead, voices.size >= 4) : 1;
  gain.gain.value = volume * 0.65 * trim;
  const until = at + (endings.get(buffer) ?? Infinity) / rate;
  start(voices, source, bus, { priority, gain, at, until, id, contact });
}

/** Brief low-priority placeholder for an effect whose decode is still pending. */
export function playTone(
  c: AudioContext,
  bus: GainNode,
  voices: Voices,
  freq: number,
  duration: number,
  volume: number,
) {
  if (!reserve(voices, 0, c.currentTime)) return;
  const oscillator = c.createOscillator();
  const gain = c.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.value = freq;
  gain.gain.setValueAtTime(volume, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
  start(voices, oscillator, bus, {
    priority: 0,
    gain,
    at: c.currentTime,
    until: Infinity,
  });
  oscillator.stop(c.currentTime + duration);
}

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
