import {
  contactSound,
  MUSIC_AUDIO,
  soundPriority,
  PRINT_CUTS,
  type AudioId,
} from '../catalogue/audio-assets';
import type { GeneratedId } from './generated';
import type { GameEvent, GameState } from '../game-state';
import { hoofPosition } from '../catalogue/encores/runway';
import {
  audioTime,
  cueBounds,
  fadeTo,
  onset,
  releaseSource,
  RELEASE,
  softenEdges,
  toneEnvelope,
} from './envelope';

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
export function decodeSample(
  context: AudioContext,
  data: ArrayBuffer,
  id: AudioId,
) {
  const music = MUSIC_AUDIO.some((track) => track === id);
  const bounds = music ? undefined : cueBounds(data, PRINT_CUTS[id]);
  return new Promise<AudioBuffer>((resolve, reject) => {
    const work = context.decodeAudioData(data, resolve, reject);
    void work?.then(resolve, reject);
  }).then((buffer) => {
    if (music) return buffer;
    softenEdges(buffer, RELEASE, bounds);
    return tailOf(buffer);
  });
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
// Leave the beat audible for taps and reserve ducking for the big hits.
function heavyImpact(e: GameEvent) {
  if (e.kind !== 'crunch') return e.kind === 'land';
  return !e.sound || e.sound === 'nuclear' || (e.freeze ?? 0) >= 0.055;
}

/** Dip the music briefly for big hits without automating its mute gate. */
export function duckImpact(duck: GainNode, c: AudioContext, e: GameEvent) {
  if (!heavyImpact(e)) return;
  const now = audioTime(c);
  duck.gain.cancelScheduledValues(now);
  duck.gain.setTargetAtTime(0.41, now, 0.02);
  duck.gain.setTargetAtTime(1, now + 0.16, 0.12);
}

type Effect = AudioId | GeneratedId;
type Attack = 'hit' | 'move';
type Voice = {
  priority: number;
  gain: GainNode;
  until: number;
  end: number;
  at: number;
  id?: Effect;
  action?: Attack;
  hoof?: boolean;
};

/** Playing effects, including fallback tones while a sample is still loading. */
export class Voices extends Map<AudioScheduledSourceNode, Voice> {
  // A quiet gap between two impacts must not abruptly put the backing
  // noises in front again. A seek resets this with the voices themselves.
  pileUntil = -Infinity;
}

// Free the slot now. The audio thread keeps the old nodes just long
// enough to reach zero. Never stretch a clop into the next footfall.
function retire(voices: Voices, source: AudioScheduledSourceNode, now: number) {
  const voice = voices.get(source);
  if (!voice) return;
  voices.delete(source);
  releaseSource(source, voice.gain.gain, voice.at, now, voice.end);
}

/** Release active effects when rewinding or starting another run. */
export function stopVoices(voices: Voices, now: number) {
  voices.pileUntil = -Infinity;
  for (const source of voices.keys()) retire(voices, source, now);
}

// Let a hit or move speak before the next prop or warning. Another
// action can still take a softer hit's slot.
function rank(voice: Voice, now: number, action?: Attack) {
  if (action && voice.until <= now && voice.priority < 3) return -1;
  if (action !== 'hit' && voice.action && now - voice.at < 0.06) return 2;
  return voice.priority;
}

// A live attack can replace a lower priority or a spent sample.
function reserve(voices: Voices, now: number, priority = 0, action?: Attack) {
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
  retire(voices, victim, now);
  return true;
}

function connectVoice(
  voices: Voices,
  source: AudioScheduledSourceNode,
  bus: GainNode,
  voice: Voice,
) {
  source.connect(voice.gain);
  voice.gain.connect(bus);
  voices.set(source, voice);
  source.onended = () => {
    source.onended = null;
    source.disconnect();
    voice.gain.disconnect();
    voices.delete(source);
  };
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

// Player moves may reclaim spent tails at every rank. Only another
// physical contact or motor can interrupt a fresh hit.
function attack(hit: boolean, move: boolean) {
  if (hit) return 'hit';
  return move ? 'move' : undefined;
}

// One jam breaks into five pieces before the solver reports the landing.
// Group those onsets even outside a pile. Keep vault and flight cues free.
const debris = ['woodbreak', 'splat', 'metalcrash', 'sheep', 'explosion'];
const accents = ['boing', 'kick', 'foley-oh', 'teethchomp', 'piano'];

function strikeGap(id: Effect, pile: boolean) {
  if (debris.includes(id)) return 0.042;
  if (!pile) return 0;
  if (id === 'gas-spring') return 0.43; // 370 ms of windup before it fires
  if (id === 'gut-bomb') return 0.16;
  return accents.includes(id) ? 0.042 : 0;
}

// Treat the fourth voice as busy when loose parts beat the contact cue.
function inPile(voices: Voices, id: Effect, at: number) {
  return at < voices.pileUntil || (voices.size >= 3 && debris.includes(id));
}

function recentStrike(voices: Voices, id: Effect, at: number, pile: boolean) {
  const gap = strikeGap(id, pile);
  if (!gap) return;
  let last: Voice | undefined;
  for (const voice of voices.values())
    if (voice.id === id && at - voice.at < gap) last = voice;
  return last;
}

// A hard landing and a genuine rupture can share a take. Once the new
// attack has a slot, ease the first spray down. Leave retired tails alone.
function softenSpray(voice: Voice | undefined, at: number) {
  if (!voice || voice.until <= at) return;
  const gain = voice.gain.gain;
  fadeTo(gain, at, gain.value * 0.5);
}

// A busy wreck needs the short attacks of the hands and the snap of
// a rupture to speak over the long spring, jet and crew sounds.
function balance(id: Effect, priority: number, busy: boolean, lead?: number) {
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
  move = false,
) {
  const at = onset(c);
  const lead = foreground(id);
  const contact = lead !== undefined;
  if (contact) voices.pileUntil = at + 1.2;
  const pile = inPile(voices, id, at);
  const last = recentStrike(voices, id, at, pile);
  // A single frame can deliver an identical attack twice. Even a double-
  // speed replay normally leaves the next real blow over 30 ms away.
  if (last && (id !== 'gut-bomb' || at - last.at < 0.012)) return;
  const priority = pile ? pilePriority(id) : soundPriority(id);
  const action = attack(contact || (pile && id === 'pig-turbo'), move);
  if (!reserve(voices, at, priority, action)) return;
  softenSpray(last, at);
  const source = c.createBufferSource();
  const gain = c.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const trim = pile ? balance(id, priority, voices.size >= 4, lead) : 1;
  gain.gain.value = volume * 0.65 * trim;
  const until = at + (endings.get(buffer) ?? Infinity) / rate;
  const end = at + buffer.duration / rate;
  const voice: Voice = { priority, gain, at, until, end, id, action };
  connectVoice(voices, source, bus, voice);
  source.start(at);
}

// WebKit can keep the MP3 encoder delay. Mark the first transient once
// per decoded take so the same short cuts work with either lead-in.
const hoofOrigins = new WeakMap<AudioBuffer, number>();
function hoofOrigin(buffer: AudioBuffer) {
  const marked = hoofOrigins.get(buffer);
  if (marked !== undefined) return marked;
  if (buffer.numberOfChannels !== 1) return 0;
  const samples = buffer.getChannelData(0);
  const limit = Math.min(samples.length, Math.ceil(buffer.sampleRate * 0.045));
  let i = 0;
  while (i < limit && Math.abs(samples[i] ?? 0) < 0.2) i++;
  const origin = i === limit ? 0 : Math.max(0, i / buffer.sampleRate - 0.003);
  hoofOrigins.set(buffer, origin);
  return origin;
}

// Four distinct clops from gallop.mp3, in seconds from the first hit.
// End each in the hollow before the next attack on the recording.
const feet = [
  { offset: 0.723, length: 0.043 },
  { offset: 0, length: 0.057 },
  { offset: 0.102, length: 0.034 },
  { offset: 1.069, length: 0.055 },
] as const;

function hoofEnvelope(voice: Voice, at: number, accent: boolean) {
  const gain = voice.gain.gain;
  const level = accent ? 0.19 : 0.11;
  const span = voice.until - at;
  if (at === voice.at) gain.value = 0;
  fadeTo(gain, at, level, Math.min(0.001, span / 4));
  gain.setValueAtTime(level, voice.until - Math.min(RELEASE, span / 2));
  gain.linearRampToValueAtTime(0, voice.until);
}

// A press can arrive just after a picture planted that same foot.
// A gain ramp accents the existing clop without doubling the attack.
function accentFootfall(voices: Voices, at: number) {
  for (const voice of voices.values()) {
    if (voice.hoof && at - voice.at < 0.012 && at < voice.until) {
      hoofEnvelope(voice, at, true);
      return true;
    }
  }
  return false;
}

/** A single footfall, leaving the full gallop take for the comedy cues. */
export function playHoof(
  c: AudioContext,
  bus: GainNode,
  voices: Voices,
  buffer: AudioBuffer,
  trigger: GameEvent | GameState,
) {
  const accent = 'kind' in trigger;
  const at = onset(c);
  if (accent && accentFootfall(voices, at)) return;
  if (!reserve(voices, at)) return;
  const source = c.createBufferSource();
  source.buffer = buffer;
  // Taps can land twice under one foot. The fraction of the stride
  // detunes them by up to a semitone without drifting on replay.
  const position = hoofPosition(trigger.x);
  const step = accent ? Math.round(position) : Math.floor(position);
  const rate = accent ? 1 + (position - step) * 0.1 : 1 + trigger.speed / 800;
  source.playbackRate.value = rate;
  const gain = c.createGain();
  const foot = feet[step % feet.length] ?? feet[0];
  const proposed = hoofOrigin(buffer) + foot.offset;
  const offset = proposed < buffer.duration ? proposed : 0;
  const until = at + Math.min(buffer.duration - offset, foot.length) / rate;
  const voice = { priority: 0, gain, at, until, end: until, hoof: true };
  hoofEnvelope(voice, at, accent);
  connectVoice(voices, source, bus, voice);
  source.start(at, offset);
  source.stop(until);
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
  const at = onset(c);
  if (volume <= 0 || duration <= 0 || !reserve(voices, at)) return;
  const oscillator = c.createOscillator();
  const gain = c.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.value = freq;
  const end = toneEnvelope(gain.gain, at, duration, volume);
  connectVoice(voices, oscillator, bus, {
    priority: 0,
    gain,
    at,
    end,
    until: Infinity,
  });
  oscillator.start(at);
  oscillator.stop(end);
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
