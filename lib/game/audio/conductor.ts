import { isKitWorld } from '../catalogue/kits';
import { GATE } from '../catalogue/crew';
import { RHYTHM } from '../catalogue/crash-show';
import type { GameState } from '../game-state';
import { SCORE_SECONDS } from './score';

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

function flight(s: GameState, rate: number): MusicCue {
  const last = s.crew?.last;
  const age = s.phaseTime - (last?.at ?? -10);
  const missed = last?.points === 0 && age < 0.46;
  const cheer = last?.stampede && age < GATE.gap;
  const attendance = (s.crew?.streak ?? 0) * 0.16;
  const crowd = Math.min(1, attendance + (s.boss ? 0.28 : 0));
  return {
    section: 'flight',
    elapsed: s.phaseTime,
    offset: pickup(s.phaseTime - GATE.first),
    speed: rate,
    band: 0.94,
    hook: missed ? 0.17 : 1,
    crowd: cheer ? 1 : crowd,
  };
}

function landing(s: GameState, rate: number): MusicCue {
  const elapsed = s.wreck?.time ?? s.phaseTime;
  const show = s.wreck?.show;
  const tap = show?.lastTap;
  const muted = tap?.grade === 'early' && elapsed - tap.at < 0.4;
  const perfect = tap?.grade === 'perfect' && elapsed - tap.at < RHYTHM.gap;
  const entrance = elapsed - (show?.lastCall?.at ?? -10) < 0.76;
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
  const elapsed = s.sceneTime ?? s.time;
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
  return {
    section: 'failure',
    elapsed: s.phaseTime,
    offset: s.phaseTime,
    speed: rate,
    band: 1,
    hook: 0,
    crowd: 0,
  };
}
