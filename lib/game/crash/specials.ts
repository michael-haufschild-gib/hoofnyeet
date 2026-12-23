import { BOSS_SOUNDS } from '../catalogue/escalation';
import { isKitWorld, type KitWorld } from '../catalogue/kits';
import { SPECIALS } from '../catalogue/specials';
import { FEATS } from '../catalogue/stamps/feats';
import type { GameState } from '../simulation';
import type { CarnageLog } from './log';
import { looseProp, SCALE, type CrashStage } from './stage';

function earned(world: KitWorld, s: GameState) {
  // Keep every original stunt, including lucky landings without a trick.
  if (world === 'reef' && s.flaps > 0) return true;
  if (world === 'opera' && s.landing === 'ballet') return true;
  if (world === 'gut' && s.landing === 'mud') return true;
  return FEATS[world].flight.read(s).done;
}

// Launch only loose scenery, never a boss, a controlled body or a scripted
// trap. Debris still has to hit something before it can score a contact.
function purge(stage: CrashStage) {
  const origin = stage.focus.translation();
  for (const piece of stage.pieces.values()) {
    if (!looseProp(stage, piece)) continue;
    const p = piece.body.translation();
    const dx = p.x - origin.x;
    if (Math.hypot(dx, p.y - origin.y) > 8) continue;
    piece.activated = true;
    piece.body.setLinvel({ x: dx * 2, y: -6 - Math.abs(dx) }, true);
  }
}

// Launch direction, lift, minimum forward speed and spin are felt on the
// live ragdoll. Only a few stunts also move loose scenery at the point
// of impact. No timed prompt or extra charge is required.
const stunts: Record<KitWorld, (stage: CrashStage) => void> = {
  reef: (s) => s.propel(2, 16, 6),
  feast: (s) => s.propel(17, 3, 20),
  jurassic: (s) => {
    s.propel(10, 9, 12);
    s.focus.setAngvel(9, true);
  },
  opera: (s) => {
    s.propel(5, 14, 11);
    s.focus.setAngvel(-6, true);
  },
  gut: (s) => {
    s.propel(5, 8, 15);
    purge(s);
  },
  clock: (s) => {
    s.propel(12, 6, 17);
    s.focus.setAngvel(-12, true);
  },
  glue: (s) => {
    s.propel(18, 5, 21);
    s.focus.setAngvel(5, true);
  },
  chapel: (s) => {
    s.propel(6, 17, 9);
    s.focus.setAngvel(-8, true);
  },
  vault: (s) => {
    s.propel(11, 7, 16);
    purge(s);
  },
  radio: (s) => {
    s.propel(13, 4, 19);
    s.focus.setAngvel(12, true);
  },
  hatchery: (s) => {
    s.propel(7, 15, 14);
    purge(s);
  },
  uranus: (s) => {
    s.propel(14, 13, 18);
    s.focus.setAngvel(-10, true);
  },
  morgue: (s) => {
    s.propel(19, 2, 22);
    s.focus.setAngvel(4, true);
  },
  flume: (s) => {
    s.propel(8, 15, 13);
    s.focus.setAngvel(7, true);
  },
  aviary: (s) => {
    s.propel(4, 19, 10);
    purge(s);
  },
  crypt: (s) => {
    s.propel(12, 9, 16);
    s.focus.setAngvel(-15, true);
  },
  noon: (s) => {
    s.propel(22, 6, 24);
    purge(s);
  },
  nebula: (s) => {
    s.propel(10, 16, 14);
    s.focus.setAngvel(17, true);
  },
};

/** Machine arrival is a one-shot beat. No extra checks on other ticks. */
export function paySpecial(s: GameState, stage: CrashStage, log: CarnageLog) {
  const world = s.world;
  if (!s.launched || s.failed || !isKitWorld(world) || !earned(world, s))
    return;
  const { name, points } = SPECIALS[world];
  const p = stage.focus.translation();
  stunts[world](stage);
  log.havoc += points;
  log.announce(name.toUpperCase() + '! +' + points);
  const cue = log.gore(
    'confetti',
    p.x * SCALE,
    p.y * SCALE,
    1.5,
    stage.focus.handle,
  );
  cue.special = points;
  log.cueSound(cue, BOSS_SOUNDS[world]);
}
