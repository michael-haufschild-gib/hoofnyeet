import { MUSIC_AUDIO } from './mix/backing';
import {
  contactSound,
  soundPriority,
  PRINT_CUTS,
  type AudioId,
  type Effect,
} from '../catalogue/audio-assets';
import { isRetort, isRuptureCue } from '../crash/injury/catalogue';
import { airborneTail, fitTake, groundTake, runFinished } from './mix/ground';
import { leadMix, voiceToRelease, type Track } from './mix/leads';
import { bootHit } from './mix/strike';
import { roadBeat, roadRule, yieldRoad, type RoadBeat } from './mix/road';
import type { GameEvent, GameState } from '../game-state';
import { hoofPosition } from '../catalogue/encores/runway';
import {
  audioTime,
  cueBounds,
  effectEnvelope,
  fadeTo,
  onset,
  prepareEffect,
  releaseSource,
  RELEASE,
  takeTiming,
  toneEnvelope,
} from './envelope';

export {
  createContext,
  connectGraph,
  release,
  recordingBus,
} from './mix/device';

/** Accept either WebKit's callback-only decode or the modern promise.
 * Both paths settle a single request from one native decode. */
export function decodeSample(
  context: BaseAudioContext,
  data: ArrayBuffer,
  id: AudioId,
) {
  const music = MUSIC_AUDIO.some((track) => track === id);
  const bounds = music ? undefined : cueBounds(data, PRINT_CUTS[id]);
  return new Promise<AudioBuffer>((resolve, reject) => {
    const work = context.decodeAudioData(data, resolve, reject);
    void work?.then(resolve, reject);
  }).then((buffer) => (music ? buffer : prepareEffect(buffer, bounds)));
}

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

type Attack = Track['action'];
type Voice = Track & {
  hoof?: boolean;
  travelling?: boolean;
  recoil?: number;
  road?: RoadBeat;
};

/** Playing effects, including fallback tones while a sample is still loading. */
export class Voices extends Map<AudioScheduledSourceNode, Voice> {
  // A quiet gap between two impacts must not abruptly put the backing
  // noises in front again. A seek resets this with the voices themselves.
  pileUntil = -Infinity;
  answerUntil = -Infinity;
  version?: number;
  travelUntil = -Infinity;
}

// Free the slot now. The audio thread keeps the old nodes just long
// enough to reach zero. Never stretch a clop into the next footfall.
function retire(voices: Voices, source: AudioScheduledSourceNode, now: number) {
  const voice = voices.get(source);
  if (!voice) return;
  voices.delete(source);
  releaseSource(source, voice.gain.gain, voice.at, now, voice.end);
}

/** Handle a silent pass and cold fallback on the same clock as a hit. */
export function roadHandoff(c: AudioContext, voices: Voices, e: GameEvent) {
  if ((voices.version ?? 0) < 11) return false;
  const rule = roadRule(e);
  if (!rule) return false;
  const at = onset(c);
  for (const [source, v] of voices) {
    if (rule === 'background' && v.road && v.end > at) return true;
    if (yieldRoad(rule, v)) retire(voices, source, at);
  }
  return false;
}

// A punch can start the generic boost just before a recorded reaction.
// Crossfade even when both events arrive in the opposite order in a replay.
function motor(id?: Effect) {
  return id === 'whoop' || id === 'pig-turbo' || id === 'boing';
}

function answer(voices: Voices, id: Effect, at: number) {
  if (isRetort(id)) {
    voices.answerUntil = at + 0.24;
    for (const [source, v] of voices)
      if (motor(v.id)) retire(voices, source, at);
  }
  return at < voices.answerUntil && motor(id);
}

// Contact cuts off the falling whistle. A new stunt cuts
// the outgoing performance on the same audio frame as its animation.
function handoff(voices: Voices, id: Effect, at: number, boot = false) {
  const next = id.startsWith('special-');
  if (!next && !boot && !bootHit(id)) return;
  for (const [source, v] of voices)
    if (next ? v.id?.startsWith('special-') : v.id === 'stomp')
      retire(voices, source, at);
}

/** Release active effects when rewinding or starting another run. */
export function stopVoices(voices: Voices, now: number) {
  voices.pileUntil = voices.answerUntil = voices.travelUntil = -Infinity;
  for (const source of voices.keys()) retire(voices, source, now);
}

/** A fresh frame can shorten a skid or paid burst, never trigger one. */
export function trackGround(c: AudioContext, voices: Voices, s: GameState) {
  voices.version = s.contentVersion;
  if (c.currentTime >= voices.travelUntil) return;
  const at = audioTime(c);
  for (const [source, v] of voices)
    if (v.travelling && runFinished(s, v.id, at - v.at))
      retire(voices, source, at);
}

function reserve(voices: Voices, now: number, priority = 0, action?: Attack) {
  if (voices.size < 10) return 'ready';
  const victim = voiceToRelease(voices, now, priority, action);
  if (!victim) return;
  retire(voices, victim, now);
  return priority < 0 ? 'borrowed' : 'ready';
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
function pilePriority(id: Effect, pile: boolean, override?: number) {
  if (override !== undefined) return override;
  if (!pile) return soundPriority(id);
  if (id === 'pig-turbo') return 2;
  if (id === 'gas-spring' || id === 'whoop' || id.startsWith('foley-'))
    return 1;
  return soundPriority(id);
}

// Player moves may reclaim spent tails at every rank. Only another
// physical contact or motor can interrupt a fresh hit.
function attack(id: Effect, hit: boolean, pile: boolean, e?: GameEvent) {
  if (hit || (pile && id === 'pig-turbo')) return 'hit';
  return e?.move ? 'move' : undefined;
}

// One jam breaks into five pieces before the solver reports the landing.
// Group those onsets even outside a pile. Keep vault and flight cues free.
const debris = ['woodbreak', 'splat', 'metalcrash', 'sheep', 'explosion'];
const accents = ['boing', 'kick', 'foley-oh', 'teethchomp', 'piano'];

function strikeGap(id: Effect, pile: boolean, override?: number) {
  if (override !== undefined) return override;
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

function recentStrike(voices: Voices, id: Effect, at: number, gap: number) {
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
function balance(
  id: Effect,
  priority: number,
  busy: boolean,
  lead?: number,
  solo?: boolean,
) {
  if (solo || id.startsWith('special-')) return 1;
  if (lead !== undefined) return busy ? lead : 1;
  if (id === 'pig-turbo') return 0.54;
  if (id === 'boing' || id === 'kick') return 0.78;
  return backdrop(priority, busy);
}

function backdrop(priority: number, busy: boolean) {
  if (!priority) return 0.56;
  if (!busy) return 1;
  return priority === 3 ? 0.69 : 0.59;
}

function touchdown(voices: Voices, at: number, event?: GameEvent) {
  if (event?.kind !== 'land' || (voices.version ?? 0) < 11) return;
  for (const [node, v] of voices)
    if (v.action !== 'move' && airborneTail(v.id)) retire(voices, node, at);
}

/** A cached clip, pitched and scaled for the event that triggered it. */
export function playBuffer(
  c: AudioContext,
  bus: GainNode,
  voices: Voices,
  buffer: AudioBuffer | null,
  id: Effect,
  volume: number,
  rate: number,
  event?: GameEvent,
) {
  const at = onset(c);
  // Stop flight even on a cold or failed landing decode.
  touchdown(voices, at, event);
  if (!buffer || answer(voices, id, at)) return;
  handoff(voices, id, at, !!event?.footstep);
  const lead = foreground(id);
  if (lead !== undefined) voices.pileUntil = at + 1.2;
  const pile = inPile(voices, id, at);
  const take = groundTake(voices, at, id, event, buffer);
  if (!take) return;
  const last = recentStrike(voices, id, at, strikeGap(id, pile, take.gap));
  // A single frame can deliver an identical attack twice. Even a double-
  // speed replay normally leaves the next real blow over 30 ms away.
  if (last && (id !== 'gut-bomb' || at - last.at < 0.012)) return;
  const priority = pilePriority(id, pile, take.priority);
  const action = attack(id, lead !== undefined, pile, event);
  const slot = reserve(voices, at, priority, action);
  if (!slot) return;
  softenSpray(last, at);
  rate *= take.pitch;
  volume *= take.level;
  const source = c.createBufferSource();
  const gain = c.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const trim = pile
    ? balance(id, priority, voices.size >= 4, lead, take.solo)
    : 1;
  effectEnvelope(gain.gain, at, volume, trim, trim < 1 && isRuptureCue(id));
  const timing = takeTiming(buffer, take.skip);
  const until = at + timing.last / rate;
  const end = at + (buffer.duration - timing.skip) / rate;
  const voice: Voice = { priority, gain, at, until, end, id, action };
  voice.road = roadBeat(event);
  voice.borrowed = slot === 'borrowed';
  leadMix(voices, voice, !!take.skip);
  connectVoice(voices, source, bus, voice);
  source.start(at, timing.skip);
  fitTake(source, voice, take, voices);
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
