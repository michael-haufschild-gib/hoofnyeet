import { bankTiming } from '../catalogue/encores/banking';
import { bubbleCue } from '../acts/shampoo';
import { ariaWindow } from '../catalogue/encores/aria';
import {
  nextRebound,
  callDelay,
  stompMeter,
  stompReady,
} from '../catalogue/crash-show';
import { pinballCue } from '../catalogue/encores/pinball';
import { polkaCue } from '../catalogue/encores/polka';
import type { CrashFrame } from '../catalogue/wreck';
import {
  canSpiral,
  centreShot,
  duetCue,
  hornDelay,
  openBoarding,
  pickupTime,
  rollOffer,
} from '../crew/flight';
import { diveCue } from '../crew/mackerel';
import { targetQueen } from '../crew/rally';
import { jumpTarget, type GameState } from '../simulation';

function wing(s: GameState, until: number) {
  const queen = targetQueen(s);
  if (queen) return queen.open ? 6 : 5;
  if (openBoarding(s) && !s.flaps && hornDelay(s) > 0) return 7;
  if (duetCue(s, until, hornDelay(s)) === 'now') return 4;
  if (diveCue(s) === 'now') return 3;
  if (bubbleCue(s) === 'now') return 2;
  return Number(s.flaps > 0 && s.flapCooldown <= 0);
}

function air(s: GameState) {
  const until = pickupTime(s);
  const roll = rollOffer(s, until);
  return (
    wing(s, until) +
    8 * Number(roll) +
    16 * Number(canSpiral(s)) +
    32 * Number(roll && centreShot(s, until)) +
    64 * Number(s.flipActive) +
    128 * Number(!!s.airAct?.queued)
  );
}

function stomp(w: CrashFrame) {
  const { charge, rising, soon } = stompMeter(w);
  if (charge.apex) return 7;
  if (soon) return 6;
  return rising ? 5 : 4;
}

function rebound(w: CrashFrame) {
  if (w.kicks) return (w.kickAge ?? 1) > 0.35 ? 1 : 0;
  if (stompReady(w)) return stomp(w);
  const beat = w.show && nextRebound(w.show, w.time);
  if (!beat?.ready) return 0;
  return beat.open ? 3 : 2;
}

function answer(w: CrashFrame) {
  if (!w.show) return 0;
  const { show, time } = w;
  const cue = ariaWindow(show.duet, time);
  if (cue) return cue.open ? 4 : 3;
  const table = pinballCue(show.pinball, time);
  if (table) return 6 + (table.shot?.banks ?? -1);
  if (w.abilityReady) return 1;
  return show.waiting.length && callDelay(show, time, w.abilityAge) <= 0
    ? 2
    : 0;
}

function landing(w: CrashFrame) {
  if (w.show?.stomp) return 202;
  if (w.show?.bank) return bankTiming(w.show.bank, w.time);
  const pair = polkaCue(w);
  // A lead call gets a green window inside an already open rebound.
  // Its partner's perfect-only window must also publish immediately.
  if (pair)
    return (
      100 + pair.step * 4 + Number(pair.move === 'call') * 2 + Number(pair.now)
    );
  return rebound(w) + 8 * answer(w);
}

/** A small code for each pair of live input windows. Only a change bypasses
 * the normal HUD throttle. A meter moving within a window never does. */
export function timing(s: GameState) {
  if (s.phase === 'runup') return jumpTarget(s).ready;
  if (s.phase === 'flight') return air(s);
  if (s.phase === 'landing' && s.wreck?.show) return landing(s.wreck);
  return;
}
