import { musicTime } from '../data/motion-clock';
import { isKitWorld } from '../catalogue/kits';
import { GATE } from '../catalogue/crew';
import { RHYTHM } from '../catalogue/crash-show';
import type { GameState } from '../game-state';

/** Eight bars, with every gate on beat one of its bar. */
export const SCORE_SECONDS = GATE.gap * 8;

/** Playback instruction for one recorded frame. Offset is in buffer seconds,
 * elapsed in simulation seconds, speed in buffer seconds per audio second. */
export interface MusicCue {
  section: 'overture' | 'flight' | 'landing' | 'failure' | 'curtain';
  elapsed: number;
  offset: number;
  speed: number;
  band: number;
  hook: number;
  crowd: number;
}

function pickup(time: number) {
  return ((time % SCORE_SECONDS) + SCORE_SECONDS) % SCORE_SECONDS;
}

function phrase(s: GameState, original: number) {
  const at = musicTime(s);
  return at === undefined || s.musicStart === undefined
    ? original
    : Math.max(0, at - s.musicStart);
}

function flight(s: GameState, rate: number): MusicCue {
  const last = s.crew?.last;
  const elapsed = phrase(s, s.phaseTime);
  const age = s.phaseTime - (last?.at ?? -10);
  const missed = last?.points === 0 && age < 0.46;
  const cheer = last?.stampede && age < GATE.gap;
  const attendance = (s.crew?.streak ?? 0) * 0.16;
  const crowd = Math.min(1, attendance + (s.boss ? 0.28 : 0));
  return {
    section: 'flight',
    elapsed,
    offset: pickup(elapsed - GATE.first),
    speed: rate,
    band: 0.94,
    hook: missed ? 0.17 : 1,
    crowd: cheer ? 1 : crowd,
  };
}

function landing(s: GameState, rate: number): MusicCue {
  const time = s.wreck?.time ?? s.phaseTime;
  const elapsed = phrase(s, time);
  const show = s.wreck?.show;
  const tap = show?.lastTap;
  const muted = tap?.grade === 'early' && time - tap.at < 0.4;
  const perfect = tap?.grade === 'perfect' && time - tap.at < RHYTHM.gap;
  const entrance = time - (show?.lastCall?.at ?? -10) < 0.76;
  const hits = Math.floor(s.havoc / 150) + s.bossHits + (show?.perfect ?? 0);
  const crowd = Math.min(1, 0.16 + hits * 0.13 + (s.boss ? 0.24 : 0));
  // At impact the whole band drops about a tone. The new bar length puts
  // every following downbeat exactly on a playable rebound.
  const tempo = GATE.gap / RHYTHM.gap;
  return {
    section: 'landing',
    elapsed,
    offset: pickup((elapsed - RHYTHM.first) * tempo + GATE.gap),
    speed: tempo * rate,
    band: 1,
    hook: muted ? 0.24 : 0.9,
    crowd: perfect || entrance ? 1 : crowd,
  };
}

// Bridging the whole approach with the scene clock avoids restarting the
// loop at every phase change. Flight and its precise gate pickup still take
// over at launch. A replay may start halfway through either phrase.
function localBand(s: GameState, rate: number): MusicCue | null {
  if (s.phase === 'title' || !isKitWorld(s.world)) return null;
  const elapsed = musicTime(s) ?? s.sceneTime ?? s.time;
  const end = s.phase === 'results';
  return {
    section: end ? 'curtain' : 'overture',
    elapsed,
    offset: pickup(elapsed),
    speed: rate,
    band: end ? 0.72 : 0.92,
    hook: end ? 0.86 : 0.71,
    crowd: end && !s.failed ? 0.82 : s.boss ? 0.42 : 0,
  };
}

/** Score from the current frame, including mid-phrase clip starts. The
 * original courses keep their recorded intros and results. */
export function scoreCue(s: GameState, rate: number): MusicCue | null {
  if (s.phase === 'flight') return flight(s, rate);
  if (s.phase !== 'landing') return localBand(s, rate);
  if (!s.failed) return landing(s, rate);
  const elapsed = phrase(s, s.phaseTime);
  return {
    section: 'failure',
    elapsed,
    offset: elapsed,
    speed: rate,
    band: 1,
    hook: 0,
    crowd: 0,
  };
}
