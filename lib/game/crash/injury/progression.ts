import type { CrashShow } from '../../catalogue/crash-show';
import { ROLLOUT_RATE } from '../../catalogue/encores/link';
import { wipeoutSound, type injuryAudio, type Wipeout } from './catalogue';
import type { GameState } from '../../game-state';
import type { CarnageLog } from '../log';
import { retort } from './retort';

// Some gags swell for ages before bursting. Others split early and
// spend longer with an accomplice hanging from the wound.
const beats: Record<Wipeout, [number, number, number]> = {
  squeeze: [9, 19, 33],
  peeper: [10, 25, 45],
  pilot: [11, 17, 35],
  tongue: [8, 24, 41],
  links: [10, 18, 37],
  escape: [8, 16, 31],
  allergy: [12, 23, 43],
  roast: [9, 26, 38],
  dice: [11, 21, 40],
  bloom: [12, 26, 45],
  twins: [10, 18, 39],
  pinata: [8, 19, 34],
  chomper: [9, 18, 35],
  burger: [9, 24, 43],
  ghost: [10, 22, 36],
};

// Let a crossing prop finish before replacing a newly torn face. Even
// the longest ground routine clears in 1.64 s, leaving a third of a
// second in the clear. Stay on the solver clock so optional art loads,
// replay seeks and display refresh rates never decide a damage cue.
function obscured(s: GameState, age: number) {
  const cue = s.special?.cue;
  if (cue?.stage !== 'ground' || age >= 1.7 * ROLLOUT_RATE) return false;
  const elapsed = s.time - cue.at;
  // A later press cannot take away a beat the player has already seen.
  return elapsed < 2 * ROLLOUT_RATE && age - elapsed < 0.32 * ROLLOUT_RATE;
}

function next(
  id: Wipeout,
  log: CarnageLog,
  now: number,
  punches: number,
  s: GameState,
) {
  const prior = log.wound;
  if (!prior) return 1;
  if (prior.tier === 4 || now - prior.at < 0.64) return;
  const trigger = beats[id][prior.tier - 1];
  if (!trigger || log.trauma + log.crush + punches < trigger) return;
  if (prior.tier === 2 && obscured(s, now - prior.at)) return;
  return ([2, 3, 4] as const)[prior.tier - 1];
}

/** An impact to the rig or the loose head counts twice. A passing hoof
 * on its own is harmless. The existing contact solver owns that tally.
 * A hard collision also earns a delayed burst. It still has to pass
 * through every pose, even if the horse stops a moment later. */
export function injure(
  s: GameState,
  log: CarnageLog,
  show: CrashShow | undefined,
  now: number,
) {
  const id = s.bill?.wipeout;
  if (
    !id ||
    !log.trauma ||
    show?.stomp ||
    s.jumpMiss ||
    s.failed ||
    (s.contentVersion ?? 0) < 11
  )
    return;
  if (log.wound?.tier === 4) {
    const answer = retort(s, log, show, now, log.wound.at);
    if (answer) accent(s, log, `${answer}-${id}`, now);
    return;
  }
  const tier = next(id, log, now, show?.antics?.punches ?? 0, s);
  if (!tier) return;
  log.wound = { id, tier, at: now };
  if (tier === 4) accent(s, log, wipeoutSound(id), now);
}

function accent(
  s: GameState,
  log: CarnageLog,
  sound: (typeof injuryAudio)[number],
  now: number,
) {
  // A separate receipt leaves ids, freezes and randomness of physical
  // contacts unchanged. Gentle suppresses this accent in the mixer.
  log.events.push({
    kind: 'crew',
    foley: true,
    sound,
    id: `${s.round}-${sound}`,
    time: now,
    value: 0.96,
    x: s.wreck?.focusX ?? s.impactX,
    y: s.wreck?.focusY ?? 0,
  });
}
