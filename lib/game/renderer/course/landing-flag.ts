import type { Graphics } from 'pixi.js';
import { FUMBLE_QUALITY, GOLD_QUALITY } from '../../data/takeoff';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import { touchesView, type WorldView } from '../../art/visibility';

const plum = 0x421331;
const paper = 0xfffdc7;

function fabric(quality: number) {
  if (quality >= GOLD_QUALITY) return 0xffc92d;
  return quality <= FUMBLE_QUALITY ? 0xff5261 : 0x8cf14d;
}

/** Stamp the exact end of the jump into the dirt. A bullseye flies the
 * star off the runway. Catch a lip and the little flag gives up. */
export function plantFlag(
  r: WorldView & { track: Graphics; reduced: boolean },
  s: GameState,
  ground: number,
) {
  const u = 1 / r.zoom;
  const x = s.impactX;
  if (!touchesView(r, x - 16 * u, ground + 14 * u, 32 * u, 20 * u))
    return false;
  const t = s.wreck?.time ?? s.phaseTime;
  const gold = s.quality >= GOLD_QUALITY;
  const weak = s.quality <= FUMBLE_QUALITY;
  const flop = weak ? (r.reduced ? 1 : smoothStep(0.04, 0.22, t)) : 0;
  const kick = r.reduced ? 0 : 6 * Math.sin(t * 39) * Math.exp(-8 * t);
  const wave = r.reduced ? 0 : 2.4 * Math.sin(t * 13) * (1 - flop);
  const top = 7 + kick * 0.25;
  const tail = kick - (gold ? 36 : 28) + flop * 17;
  const drop = top + wave + flop * 9;
  const g = r.track;
  g.save().setTransform(u, 0, 0, u, x, ground);
  g.moveTo(0, 27)
    .lineTo(kick, top)
    .stroke({ width: 6 * u, color: plum, cap: 'round' })
    .moveTo(0, 27)
    .lineTo(kick, top)
    .stroke({ width: 2.5 * u, color: paper, cap: 'round' });
  g.poly([
    kick,
    top,
    tail,
    drop - 3,
    tail + 6,
    drop + 9 - flop * 4,
    tail,
    drop + 20 - flop * 7,
    kick,
    top + 17,
  ])
    .fill(fabric(s.quality))
    .stroke({ color: plum, width: 2.5 * u, join: 'round' });
  if (gold)
    g.star(kick - 14, top + 8 + wave * 0.4, 5, 7, 3.2)
      .fill(paper)
      .stroke({ color: plum, width: 1.5 * u, join: 'round' });
  g.circle(kick, top - 2, 3.5)
    .fill(paper)
    .stroke({ color: plum, width: 2 * u });
  g.restore();
  return true;
}
