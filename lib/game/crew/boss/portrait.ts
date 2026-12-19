import type { CrashFrame } from '../../catalogue/wreck';
import { BOSS_FLINCH, bossContactTarget } from '../../catalogue/crowd-goals';
import { type WorldId, WORLDS } from '../../content';

function issue({ id, act }: (typeof WORLDS)[number]) {
  const key = 'grudge-' + id;
  return { act, cels: [key + '-0', key + '-1', key + '-2'] as const };
}

const challenges = new Map(WORLDS.map((w) => [w.id, issue(w)]));

function opponent(world: WorldId) {
  const print = challenges.get(world);
  if (!print) throw new Error('Missing boss illustrations for ' + world);
  return print;
}

/** In order on each opponent's strip, from smug to pulverised. */
export function portraits(world: WorldId) {
  return opponent(world).cels;
}

/** The sequenced portrait and the live delivery camera use the same quota. */
export function bossQuota(world: WorldId, version?: number) {
  return bossContactTarget(opponent(world).act, version);
}

function injury(wreck: CrashFrame, goal: number) {
  if (!wreck.bossHits) return 0;
  if (wreck.bossHits < goal) return 1;
  // Give one-hit opponents the same startled double take as the others.
  // Subsequent hits never bring a defeated opponent back.
  const hit = wreck.bossHit;
  return hit?.hits === goal && wreck.time - hit.at < BOSS_FLINCH ? 1 : 2;
}

/** The actual target, close-up camera and torn screen share one reaction.
 * Only the existing recorded contact count determines permanent damage. */
export function bossPortrait(
  world: WorldId,
  wreck: CrashFrame,
  gentle: boolean,
  version = 0,
) {
  if (version < 10) return;
  const cels = portraits(world);
  return cels[gentle ? 0 : injury(wreck, bossQuota(world, version))];
}
