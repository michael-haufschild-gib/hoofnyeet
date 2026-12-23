import type { Effect } from '../../catalogue/audio-assets';
import { THRUST_RISE, lastBoost } from '../../catalogue/encores/banking';
import type { GameEvent, GameState } from '../../game-state';
import { fadeTo } from '../envelope';
import { isSkipSound, SKIP_TAKE } from './skip-sound';
import { lastTake } from './strike';
import { sprayTake } from './runway';
import { roadBeat, roadTake } from './road';
import { supperTake } from './supper';

/** The ground takes over from the rush, vibrating lips and wing propulsion.
 * Air stunts, voices and music have their own tails. */
export function airborneTail(id?: Effect) {
  return (
    id === 'motorboat' ||
    id === 'wind' ||
    id === 'squish' ||
    id === 'gore-ignite' ||
    id === 'flap'
  );
}

interface Take {
  skip?: number;
  solo?: boolean;
  gap?: number;
  seconds?: number;
  priority?: number;
  recoil?: number;
  pitch: number;
  level: number;
  travelling?: boolean;
}

const original: Take = { pitch: 1, level: 1 };
const drive: Take = { ...original, travelling: true };

/** The first 150 ms are a warm thump. The full custard pull has a much
 * louder second pop at 660 ms. Save that for deliberate equipment gags.
 * A single contact can smash eight pastries across two video frames. */
const thump: Take = { seconds: 0.15, pitch: 1, level: 0.78, gap: 0.075 };

interface GroundMix {
  version?: number;
  values(): Iterable<{
    at: number;
    id?: Effect;
    recoil?: number;
    action?: 'hit' | 'move';
    priority: number;
  }>;
}

// The elastic take folds a soft wet attack and a release 65 ms apart
// into one voice. Let an existing collision carry the weight when present.
function recoil(voices: GroundMix, at: number, e: GameEvent): Take | undefined {
  let level = 0.96;
  for (const v of voices.values()) {
    if (at - v.at > 0.093) continue;
    if (v.id === 'gut-bomb') return;
    if (v.action || v.priority >= 2) level = 0.62;
  }
  const pitch = 1.57 - (e.value ?? 0.5);
  return {
    pitch,
    level,
    seconds: 0.2 / pitch,
    priority: 0.9,
    gap: 0.155,
    recoil: e.time,
  };
}

// Dislodging nearby props can also call the vent on this exact tick.
// Keep its delayed motor out of the rebound, preserving paid combinations.
function spring(voices: GroundMix, at: number, event: GameEvent) {
  if (isSkipSound(event)) return recoil(voices, at, event);
  if (event.time !== undefined)
    for (const v of voices.values()) if (v.recoil === event.time) return;
  return original;
}

// scoreDebris emits one half-level cue per piece. Two bones from one
// collision must not stack an identical waveform on the same frame.
// A body impact, hand, storm or paid gag keeps its own attack.
function looseEcho(
  voices: GroundMix,
  at: number,
  id: Effect,
  event: GameEvent,
) {
  if (event.value !== 0.5 || event.carnage || event.freeze || event.foley)
    return false;
  for (const v of voices.values())
    if (v.id === id && at - v.at < 0.012) return true;
  return false;
}

function contactTake(
  voices: GroundMix,
  at: number,
  id: Effect,
  event?: GameEvent,
): Take | undefined {
  if (event?.kind === 'land') return thump;
  if (event?.kind !== 'crunch' || event.move) return original;
  if (looseEcho(voices, at, id, event)) return;
  if (id === 'gas-spring' || id === SKIP_TAKE) return spring(voices, at, event);
  if (id === 'pig-turbo') return drive;
  if (id === 'squish') return thump;
  return id === 'hide-scrape' ? scuff(event) : original;
}

/** Articulate existing recordings. Every stroke requires a real event. */
export function groundTake(
  voices: GroundMix,
  at: number,
  id: Effect,
  event?: GameEvent,
  buffer?: AudioBuffer,
): Take | undefined {
  const road = roadBeat(event);
  const sheet = id === 'ambulance';
  const live = (voices.version ?? 0) >= 11;
  if (road || sheet) return live ? roadTake(road, sheet) : undefined;
  if (!live) return original;
  if (event?.storm) return id === 'squish' ? thump : original;
  return (
    sprayTake(event) ??
    supperTake(event) ??
    lastTake(id, buffer) ??
    contactTake(voices, at, id, event)
  );
}

function scuff(event: GameEvent): Take {
  const hit = event.carnage?.contact;
  if (!hit || !Number.isFinite(hit.slide)) return original;
  // The contact mixer already scales the normal impact. The tangential
  // component decides how far we get through the granular scuff.
  const slip = Math.min(1, Math.abs(hit.slide) / 19);
  return {
    seconds: 0.107 + 0.18 * slip,
    pitch: 0.76 + 0.3 * slip,
    level: 0.77 + 0.23 * slip,
    travelling: hit.ny > 0.75,
  };
}

/** Leave the onset alone and taper before the cut, including on WebKit. */
function cutTake(
  node: AudioBufferSourceNode,
  gain: AudioParam,
  voice: { at: number; end: number; until: number },
  seconds: number,
) {
  const end = voice.at + seconds;
  if (voice.end <= end) return;
  voice.end = end;
  voice.until = Math.min(voice.until, end);
  const tail = 0.038;
  fadeTo(gain, end - tail, 0, tail);
  node.stop(end);
}

/** Only moving voices opt into further shortening by the solver. */
export function fitTake(
  node: AudioBufferSourceNode,
  voice: {
    gain: GainNode;
    at: number;
    end: number;
    until: number;
    travelling?: boolean;
    recoil?: number;
  },
  take: Take,
  voices: { travelUntil: number },
) {
  if (take.seconds) cutTake(node, voice.gain.gain, voice, take.seconds);
  if (take.recoil !== undefined) voice.recoil = take.recoil;
  if (!take.travelling) return;
  voice.travelling = true;
  voices.travelUntil = Math.max(voices.travelUntil, voice.end);
}

/** Read the solver clock, even on a replay at a different speed. A real
 * attack still speaks if it launches the body on the very same frame. */
export function runFinished(s: GameState, id: Effect | undefined, age: number) {
  if (age < 0.068) return false;
  const w = s.wreck;
  if (s.phase !== 'landing' || !w || w.settled || w.show?.stomp) return true;
  const vx = Math.abs(w.velocityX ?? Infinity);
  if (id !== 'pig-turbo') return vx < 75 || (w.velocityY ?? 0) < -160;
  // The jet applies force only on the rising stroke. After that the
  // rig may coast for several metres on its own, or hit a wall.
  const boost = w.show?.bank && lastBoost(w.show.bank);
  return vx < 75 || (!!boost && w.time >= boost.at + THRUST_RISE);
}
