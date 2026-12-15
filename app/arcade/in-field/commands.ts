import { controlPair, type PadState } from '../pads';
import type { Ability } from '@/lib/game/catalogue/relics';
import type { GameState } from '@/lib/game/simulation';
import type { CrashFrame } from '@/lib/game/catalogue/wreck';
import { polkaCue } from '@/lib/game/catalogue/encores/polka';
import { nextRebound, RHYTHM } from '@/lib/game/catalogue/crash-show';
import { stageSpace } from '@/lib/game/art/optics';

const spells: Record<Ability, string> = {
  spring: 'SPRING',
  eject: 'EJECT',
  blackhole: 'SUCK!',
  honk: 'HONK',
  ghost: 'POSSESS',
  dynamite: 'BLAST',
  dentures: 'CHOMP',
  carbon: 'PRINT',
  flush: 'FLUSH',
  disco: 'BOOGIE',
  frog: 'LICK',
  cod: 'WALLOP',
};

/** A tappable picture in the playfield. Rest means locked, wait means
 * the input works but the scoring window is still approaching. */
export interface Cue {
  pad: PadState;
  verb: string;
  state: 'rest' | 'wait' | 'ready';
  uses?: number;
  order?: number;
}

interface Offer {
  entrance: boolean;
  stage: 'air' | 'crash' | 'encore';
  left?: Cue;
  right?: Cue;
}

function cue(
  pad: PadState,
  verb: string,
  go: boolean,
  uses?: number,
  order?: number,
): Cue {
  const state = pad.disabled ? 'rest' : go ? 'ready' : 'wait';
  return { pad, verb, state, uses, order };
}

function opening(kick: PadState, w: CrashFrame) {
  const parked =
    w.carnage?.grab?.queued.filter((p) => p === 'primary').length ?? 0;
  const left = w.kicks - parked;
  if (!left) return;
  return cue(kick, kick.hot ? 'FLING' : 'KICK', true, left);
}

function bounce(pad: PadState, w: CrashFrame, order?: number) {
  if (w.kicks) return opening(pad, w);
  if (pad.label === 'STOMP') {
    if (pad.disabled) return;
    return cue(pad, 'STOMP', pad.hot);
  }
  const beat = w.show && nextRebound(w.show, w.time);
  if (!beat) return;
  return cue(pad, pad.label, pad.hot, RHYTHM.count - beat.index, order);
}

function extra(pad: PadState, w: CrashFrame, spell: Ability, order?: number) {
  if (pad.label === 'FLIP' || pad.label === 'HONK BACK') {
    return cue(pad, pad.label === 'FLIP' ? 'FLIP' : 'HONK', pad.hot);
  }
  if (w.abilityReady) {
    if (pad.disabled) return;
    return cue(pad, spells[spell], true, 1);
  }
  if (!pad.friend) return;
  return cue(
    pad,
    'CALL',
    pad.hot || (!order && !w.kicks),
    w.show?.waiting.length,
    order,
  );
}

function airborne(game: GameState): Offer | undefined {
  const { primary, secondary } = controlPair(game, false);
  let left: Cue | undefined;
  let right: Cue | undefined;
  if (primary.hot || primary.label === 'FLING')
    left = cue(primary, primary.label, primary.hot);
  // An arriving animal is already a live target under a ROLL caption.
  if (secondary.hot && !secondary.disabled && !secondary.friend)
    right = cue(secondary, secondary.label, true);
  if (!left && !right) return;
  return { stage: 'air', entrance: false, left, right };
}

function step(turn: ReturnType<typeof polkaCue>, side: 'bounce' | 'call') {
  if (!turn) return;
  if (turn.move === side) return turn.step;
  return turn.step === 1 ? 2 : undefined;
}

/** Compute the two targets from the same pose and controls players use.
 * A missing target consumes no space or input. No second clock, remount
 * timer or timeouts survive a pause, miss, recording or results screen. */
export function fieldControls(
  s: GameState,
  gentle: boolean,
): Offer | undefined {
  if (s.paused || s.failed) return;
  if (s.phase === 'flight') return airborne(s);
  const w = s.wreck;
  if (s.phase !== 'landing' || !w || w.settled || w.show?.stomp || w.show?.bank)
    return;
  const { primary, secondary } = controlPair(s, false, gentle);
  const turn = polkaCue(w);
  const left = bounce(primary, w, step(turn, 'bounce'));
  const right = extra(secondary, w, s.ability, step(turn, 'call'));
  if (!left && !right) return;
  return {
    entrance: w.time < 1.32 && w.abilityReady,
    stage: stageSpace(w) > 0.05 ? 'encore' : 'crash',
    left,
    right,
  };
}
