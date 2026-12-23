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

// Each flight occupies the same short confetti slot. The visible arc
// already has a replay clock. A signed lane keeps the centre of each
// burst on its impact even with only two objects at low detail.
type Flight = (
  u: number,
  lane: number,
  start: number,
  hop: number,
  index: number,
) => [x: number, y: number, tilt?: number];
const paths: Record<KitWorld, Flight> = {
  reef(u, _, start, hop) {
    const a = start + 4.8 * u;
    return [(52 + 45 * u) * Math.sin(a), -87 * u - 52 * hop - 32 * Math.cos(a)];
  },
  feast: (u, lane, _start, _hop, index) => [
    lane * (53 + 78 * u) - 53 * u,
    -14 - 83 * Math.abs(Math.sin(5.7 * u + 0.63 * index)) * (1 - 0.38 * u),
  ],
  jurassic: (u, lane, _, hop) => [
    lane * (54 + 99 * u),
    -21 - 127 * hop * (1 - 0.65 * Math.abs(lane)),
  ],
  opera(u, lane, _start, _hop, index) {
    const fraction = (lane + 1) * 0.5;
    return [
      -98 * Math.cos((u + 0.56 * fraction) * Math.PI),
      -36 - 74 * u - 67 * fraction,
      0.75 * Math.sin(9 * u + index),
    ];
  },
  gut(u, _, start, hop) {
    const pulse = 46 + 74 * hop;
    return [
      Math.cos(start + u * 2) * pulse,
      -48 - 68 * u + Math.sin(start + u * 2) * 0.38 * pulse,
    ];
  },
  clock(u, _, start) {
    const tick = u * 6;
    const wait = Math.floor(tick);
    const tilt = ((wait + ease((tick - wait) * 2.5)) * Math.PI) / 6;
    return [
      (68 + 41 * u) * Math.sin(start + tilt),
      -77 + 54 * Math.cos(start + tilt),
      tilt,
    ];
  },
  // The two ends of a stretched glue string snap back to the same spot.
  glue(u, lane) {
    const pull = Math.sin(Math.PI * ease(u * 1.14));
    return [
      lane * (23 + 132 * pull),
      -26 - 80 * u - 39 * pull * lane * lane,
      1.27 * lane * pull,
    ];
  },
  // Throw a bouquet over one shoulder. The ribs are tied in with it.
  chapel: (u, lane, _, hop) => [
    67 * lane - 94 * u,
    -36 - 111 * hop - 31 * lane * hop,
    -0.48 + 1.66 * u + 0.63 * lane,
  ],
  vault(u, lane, start, hop) {
    const jet = Math.abs(Math.sin(2 * Math.PI * u + start * 0.2)) * hop;
    return [lane * (40 + 67 * u), -37 - 106 * jet, 0.72 * lane + jet * 1.45];
  },
  radio(u, lane, start) {
    const beat = Math.sin(9 * u + start) * 0.5 + 0.5;
    return [138 * lane, -23 - 106 * beat, -0.43 * lane + u * turn];
  },
  hatchery(u, lane, _start, _hop, i) {
    const step = (3 * u + i * 0.5) % 1;
    return [
      92 * lane + 74 * u - 36,
      -23 - 64 * Math.sin(Math.PI * step),
      1.2 * step - 0.7,
    ];
  },
  uranus(u, _, start, hop) {
    const a = start + 4.2 * u;
    return [Math.cos(a) * (153 - 81 * u), -56 - 44 * hop + Math.sin(a) * 39, a];
  },
  morgue: (u, lane, start, hop) => [
    lane * (74 + 95 * u),
    -24 - 82 * hop ** 3 - 20 * Math.cos(start + u * 4),
    -lane * 2 * u,
  ],
  flume(u, lane, start) {
    const wave = 4 * u + start;
    return [
      lane * 96 - 36 * Math.cos(wave),
      -65 - 38 * Math.sin(wave * 2),
      wave * 0.62,
    ];
  },
  aviary: (u, lane, start, hop) => [
    lane * (74 + 38 * hop) + 23 * Math.cos(start + 9 * u),
    -29 - 136 * u,
    0.33 * Math.sin(u * 15 + start),
  ],
  crypt: (u, lane, _, hop) => [
    lane * (86 - 34 * u),
    -35 - 137 * hop * hop,
    lane * 7 * u,
  ],
  noon: (u, lane, _, hop, index) => [
    lane * 167 * u,
    -24 - 98 * hop * (0.55 + index * 0.07),
    u * lane * 11,
  ],
  nebula(u, _, start, hop) {
    const a = start + u * turn;
    return [Math.sin(a) * 132 * hop, -84 + Math.cos(a) * 39 - 53 * hop, a];
  },
};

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
  const [dx, dy, tilt = 0.45 * lane + 4.6 * u] = paths[world](
    u,
    lane,
    start,
    hop,
    index,
  );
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
