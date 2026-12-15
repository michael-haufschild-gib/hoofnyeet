import { BOSS_SOUNDS } from '../catalogue/escalation';
import { isKitWorld, type KitWorld } from '../catalogue/kits';
import { SPECIALS } from '../catalogue/specials';
import type { GameState } from '../simulation';
import type { CarnageLog } from './log';
import { looseProp, SCALE, type CrashStage } from './stage';

function earned(world: KitWorld, s: GameState) {
  switch (world) {
    case 'reef':
      return s.flaps > 0;
    case 'feast':
      return (s.crew?.team.length ?? 0) >= 2;
    case 'jurassic':
      return s.flips >= 3;
    case 'opera':
      return s.landing === 'ballet';
    case 'gut':
      return s.landing === 'mud';
    case 'clock':
      return s.crew?.rang;
  }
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

function stunt(world: KitWorld, stage: CrashStage) {
  switch (world) {
    case 'reef':
      stage.propel(2, 16, 6);
      break;
    case 'feast':
      stage.propel(17, 3, 20);
      break;
    case 'jurassic':
      stage.propel(10, 9, 12);
      stage.focus.setAngvel(9, true);
      break;
    case 'opera':
      stage.propel(5, 14, 11);
      stage.focus.setAngvel(-6, true);
      break;
    case 'gut':
      stage.propel(5, 8, 15);
      purge(stage);
      break;
    case 'clock':
      stage.propel(12, 6, 17);
      stage.focus.setAngvel(-12, true);
      break;
  }
}

/** Machine arrival is a one-shot beat. No extra checks on other ticks. */
export function paySpecial(s: GameState, stage: CrashStage, log: CarnageLog) {
  const world = s.world;
  if (!s.launched || s.failed || !isKitWorld(world) || !earned(world, s))
    return;
  const { name, points } = SPECIALS[world];
  const p = stage.focus.translation();
  stunt(world, stage);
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
