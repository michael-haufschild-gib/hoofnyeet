import type { CarnageCue } from '../../catalogue/escalation';
import { KITS, type KitWorld } from '../../catalogue/kits';
import { ease } from '../motion/easing';
import type { CarnageBrush } from './carnage-brush';

const life = 1.12;
const turn = 2 * Math.PI;

function keepsake(world: KitWorld, i: number) {
  const kit = KITS[world];
  switch (i % 4) {
    case 0:
      return kit.prop;
    case 1:
      return kit.cargo;
    case 2:
      return kit.bonus;
    default:
      return 'eye';
  }
}

// Use one bounded flight per trophy. The clock's ratchet rests at each
// hour mark, the opera bells climb a scale and the jelly skips.
function toss(
  brush: CarnageBrush,
  cue: CarnageCue,
  world: KitWorld,
  u: number,
  index: number,
  count: number,
  alpha: number,
) {
  const fraction = index / (count - 1);
  const lane = 2 * fraction - 1;
  const start = (turn * index) / count;
  const hop = Math.sin(Math.PI * u);
  let dx: number, dy: number;
  let tilt = 0.45 * lane + 4.6 * u;
  switch (world) {
    case 'reef': {
      const angle = start + 4.8 * u;
      dx = (52 + 45 * u) * Math.sin(angle);
      dy = -87 * u - 52 * hop - 32 * Math.cos(angle);
      break;
    }
    case 'feast':
      dx = lane * (53 + 78 * u) - 53 * u;
      dy =
        -14 - 83 * Math.abs(Math.sin(5.7 * u + 0.63 * index)) * (1 - 0.38 * u);
      break;
    case 'jurassic':
      dx = lane * (54 + 99 * u);
      dy = -21 - 127 * hop * (1 - 0.65 * Math.abs(lane));
      break;
    case 'opera':
      dx = -98 * Math.cos((u + 0.56 * fraction) * Math.PI);
      dy = -36 - 74 * u - 67 * fraction;
      tilt = 0.75 * Math.sin(9 * u + index);
      break;
    case 'gut': {
      const pulse = 46 + 74 * hop;
      dx = Math.cos(start + u * 2) * pulse;
      dy = -48 - 68 * u + Math.sin(start + u * 2) * 0.38 * pulse;
      break;
    }
    case 'clock': {
      const tick = u * 6;
      const wait = Math.floor(tick);
      tilt = ((wait + ease((tick - wait) * 2.5)) * Math.PI) / 6;
      dx = (68 + 41 * u) * Math.sin(start + tilt);
      dy = -77 + 54 * Math.cos(start + tilt);
      break;
    }
  }
  const launch = ease(u * 7);
  const size = (index % 2 ? 25 : 35) * (0.45 + 0.55 * launch);
  const x = cue.x + dx * launch;
  const y = Math.min(-size * 0.6, cue.y + dy * launch);
  const sprite = brush.art(
    keepsake(world, index),
    x,
    y,
    size,
    size,
    tilt,
    alpha,
  );
  if (sprite && count > 4 && index % 2 === 0)
    brush.drawings
      .star(x + 11, y - 15, 4, 6 + hop * 7, 3, tilt)
      .fill({ color: 0xfff8a5, alpha });
}

/** Earned stunts use the existing confetti pool at the recorded impact.
 * No timers, repeating emitters or artwork from unselected venues. */
export function tourBurst(
  brush: CarnageBrush,
  cue: CarnageCue,
  world: KitWorld,
  age: number,
  density: number,
) {
  if (age >= life) return;
  const alpha = ease((life - age) / 0.34);
  if (brush.reduced) {
    const { prop, cargo } = KITS[world];
    brush.art(prop, cue.x - 46, cue.y - 55, 39, 39, -0.2, alpha);
    brush.art(cargo, cue.x + 46, cue.y - 55, 39, 39, 0.2, alpha);
    return;
  }
  const count = density === 1 ? 7 : density >= 0.55 ? 4 : 2;
  for (let i = 0; i < count; i++)
    toss(brush, cue, world, age / life, i, count, alpha);
}
