import { VOLUNTEER_LIMIT } from '../crash-show';
import type { GameState } from '../../game-state';

/** One feat's visible progress and any irreversible missed opportunity. */
export interface Reading {
  done: boolean;
  label: string;
  blocked?: boolean;
  bouncesLeft?: number;
  instruction?: string;
}

interface Feat {
  title: string;
  task: string;
  hint: string;
  read: (game: GameState) => Reading;
}

/** Two independently earnable skills and the boss title that joins them. */
export interface CourseFeats {
  flight: Feat;
  crash: Feat & { paidBounces?: number };
  boss: string;
}

/** Clamp the progress label at the award threshold. */
export function count(n: number, target: number, noun: string): Reading {
  return {
    done: n >= target,
    label: Math.min(n, target) + '/' + target + ' ' + noun,
  };
}

/** Check a choice made permanent by touchdown. */
export function landed(s: GameState) {
  return s.phase === 'landing' || s.phase === 'results';
}

/** A last botched turn cannot erase earlier flips. */
export function rolls(s: GameState, target: number) {
  return count(s.flips, target, target === 1 ? 'spin' : 'spins');
}

/** An applause refill can conceal a real flap. */
export function flap(s: GameState) {
  const used =
    s.flaps < s.maxFlaps ||
    s.combinations?.some((cue) => cue.kind === 'organ-applause');
  return count(Number(!!used), 1, 'flap');
}

/** Only distinct riders actually on board count. */
export function guests(s: GameState, target: number) {
  return count(
    s.crew?.team.length ?? 0,
    target,
    target === 1 ? 'guest' : 'guests',
  );
}

/** Every real rebound counts, regardless of angle. */
export function bounces(s: GameState, target: number) {
  const n = s.wreck?.show?.bounces ?? 0;
  const progress = count(n, target, target === 1 ? 'bounce' : 'bounces');
  if (!progress.done) progress.bouncesLeft = target - n;
  return progress;
}

/** Surface a passenger requirement before the wreck. */
export function bring(s: GameState, target: number) {
  if (s.phase !== 'flight') return;
  const aboard = guests(s, target);
  if (!aboard.done) return aboard;
  return undefined;
}

/** Show the flight requirement first, then the actual launches. */
export function sends(s: GameState, target: number, beats: number) {
  const invitation = bring(s, target);
  if (invitation) return invitation;
  const show = s.wreck?.show;
  const called = count(show?.calls ?? 0, target, 'sent');
  if (called.done) return bounces(s, beats);
  if (
    show &&
    show.calls + show.waiting.length + VOLUNTEER_LIMIT - show.volunteers <
      target
  )
    return { ...called, blocked: true };
  if (show) {
    called.bouncesLeft = Math.max(target - show.calls, beats - show.bounces);
    const noun = target === 1 ? 'a rider' : 'riders';
    called.instruction =
      'BOUNCE to send ' + noun + ' · ' + show.calls + '/' + target;
  }
  return called;
}

/** Volunteers enter after the recruited crew runs out. */
export function volunteers(s: GameState, target: number) {
  const show = s.wreck?.show;
  const n = show?.volunteers ?? 0;
  const progress = count(n, target, target === 1 ? 'volunteer' : 'volunteers');
  if (!progress.done && show) {
    const left = target - n;
    const times = show.waiting.length + left;
    progress.bouncesLeft = times;
    progress.instruction =
      'BOUNCE ×' +
      times +
      (left === 1 ? ' for a volunteer' : ' for both volunteers');
  }
  return progress;
}

/** Copy for a simple sequence of rebounds and a payout. */
export function boostTask(n: number) {
  return {
    task: 'Bounce ' + n + ' times and boost',
    hint: 'Bounce ' + n + ' times. BOOST or reach bounce six.',
  };
}

/**
 * Count the same rebounds in flight hints, the live tally and the payout.
 * A late shoe pays the outstanding balance even after an early BOOST.
 */
export function paidTask(n: number) {
  return {
    task: 'Boost ' + n + ' bounces',
    hint: 'Bounce ' + n + ' times. BOOST in bursts or let the shoe pay up.',
    paidBounces: n,
    read: (s: GameState) => bounces(s, n),
  };
}

/** Show the outstanding part of a two-action lesson first. */
export function both(first: Reading, second: Reading) {
  if (first.done) return second;
  if ((second.bouncesLeft ?? 0) > (first.bouncesLeft ?? 0))
    return { ...first, bouncesLeft: second.bouncesLeft };
  return first;
}
