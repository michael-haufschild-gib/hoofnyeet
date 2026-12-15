import type { Graphics } from 'pixi.js';
import { artFoot } from '../../art/geometry';
import { KITS, type KitWorld } from '../../catalogue/kits';
import {
  SIDESHOW_PUNCHLINE,
  type spectatorPose,
} from '../motion/spectator-motion';
import { CREAM, INK, type CarnageBrush } from '../slapstick/carnage-brush';

type Pose = NonNullable<ReturnType<typeof spectatorPose>>;

/** The landing layer owns all sprites, ink and palette swaps. */
export interface SpectatorKit {
  g: Graphics;
  art: CarnageBrush['art'];
  cord: (x: number, y: number, xx: number, yy: number, bulge?: number) => void;
  bits: (
    x: number,
    y: number,
    time: number,
    count?: number,
    spread?: number,
  ) => void;
  flash: (x: number, y: number, power: number) => void;
}

// The art pool normally preserves aspect. These actors deliberately squash
// and stretch. Settle the *painted* sole after mirroring, tilting and squashing.
function plant(
  k: SpectatorKit,
  key: string,
  x: number,
  w: number,
  h: number,
  tilt: number,
  lift: number,
  direction = 1,
) {
  const actor = k.art(key, x, 0, w, h, tilt);
  if (!actor) return;
  actor.setSize(w, h);
  actor.scale.x *= direction;
  actor.y = -artFoot(key, w, h, tilt * direction) - lift;
}

function spit(k: SpectatorKit, p: Pose, x: number, y: number) {
  k.bits(x, y, p.age - SIDESHOW_PUNCHLINE - 0.06, 6, 62);
  if (p.punch < 0.04) return;
  const roll = Math.sin(p.punch * Math.PI);
  k.art(
    p.variant ? 'eye' : 'heart',
    x + 42 * p.side * p.punch,
    y - 28 * roll,
    25,
    29,
    p.punch * 5,
  );
}

// The stopper misses the drain and corks the fish. An iridescent pearl
// ends up in the exact spot where the swollen puffer had been standing.
function reef(k: SpectatorKit, p: Pose) {
  const { x, side, contact: c, punch: end, windup } = p;
  const kit = KITS.reef;
  const fish = x + side * (23 + 29 * end);
  const size = 86 + 53 * c - 86 * end;
  plant(
    k,
    kit.guest,
    fish,
    size,
    size + 9 * p.shock,
    side * (0.15 * windup - 0.5 * end),
    p.bob,
    -side,
  );
  const plug = x - side * (39 - 56 * c + 73 * end);
  const y = -25 - 13 * windup - 50 * c - 47 * Math.sin(c * Math.PI) - 20 * end;
  k.art(kit.cargo, plug, y, 48, 48, side * (0.35 - 0.6 * c + 1.2 * end));
  k.cord(plug, y + 9, fish + 12 * side, -0.42 * size, -15 * side);
  k.flash(fish, -94, p.shock);
  if (end > 0)
    k.art(
      kit.prop,
      x,
      -40 - 33 * Math.sin(end * Math.PI),
      84 * end,
      84 * end,
      side * 0.15,
    );
  spit(k, p, x, -74);
}

// The raised hand serves a spinning pat of butter. The waiter becomes a
// plate, springs back up and finds a Christmas pudding balanced on his head.
function feast(k: SpectatorKit, p: Pose) {
  const { x, side, contact: c, punch: end, windup } = p;
  const kit = KITS.feast;
  const landing = c - end;
  const guest = x + side * 17;
  const butter = x - side * (24 - 39 * c + 69 * end);
  const y = -78 - 44 * windup + 66 * c + 27 * end - 54 * Math.sin(c * Math.PI);
  plant(
    k,
    kit.guest,
    guest,
    94 + 39 * landing,
    96 - 65 * landing,
    side * (0.13 * windup - 0.16 * c),
    p.bob,
    -side,
  );
  k.art(
    kit.cargo,
    butter,
    y,
    72 + 24 * landing,
    72 + 24 * landing,
    side * (Math.PI * 2 * c + 0.31 * end),
  );
  if (c > 0) {
    k.g.ellipse(guest, -2, 74 * c, 5).fill({ color: 0xffde5e, alpha: 0.77 });
    k.flash(guest, -51, p.shock);
  }
  if (end > 0) {
    k.art(
      kit.prop,
      guest,
      -72 - 43 * end - 48 * Math.sin(end * Math.PI),
      68 * end,
      68 * end,
      side * 0.2,
    );
    k.art('crown', guest, -141, 39, 29, -0.18, end);
  }
  spit(k, p, butter, -52);
}

// Hamlet sniffs once, the fungus grows to twice his size, and the dig
// yields a fossil with the little pig still trying to wiggle out.
function jurassic(k: SpectatorKit, p: Pose) {
  const { x, side, contact: c, punch: end, windup } = p;
  const kit = KITS.jurassic;
  const mushroom = x - side * (42 - 26 * c + 46 * end);
  const pig = x + side * (29 - 19 * windup + 21 * end);
  const size = 49 + 85 * c - 79 * end;
  plant(
    k,
    kit.guest,
    pig,
    92 + 16 * c - 29 * end,
    87 - 45 * c + 12 * end,
    -side * 0.16 * windup,
    p.bob,
    side,
  );
  plant(
    k,
    kit.cargo,
    mushroom,
    size,
    size,
    side * 0.23 * windup,
    p.shock * 33 + p.bob,
  );
  if (c > 0) {
    const top = -0.86 * size;
    k.g
      .moveTo(mushroom - 21, top)
      .lineTo(mushroom - 31, top - 11)
      .moveTo(mushroom, top - 6)
      .lineTo(mushroom, top - 22)
      .moveTo(mushroom + 21, top)
      .lineTo(mushroom + 31, top - 11)
      .stroke({ color: CREAM, width: 4, alpha: c });
    k.flash(mushroom, top, p.shock);
  }
  if (end > 0)
    plant(
      k,
      kit.prop,
      x + 4 * side,
      84 * end,
      84 * end,
      side * (end - 1) * 4,
      77 * Math.sin(Math.PI * end) + p.bob,
    );
  spit(k, p, x, -63);
}

// The angry bouquet snatches the baton and dangles a conductor as a
// clapper. His feet never reach the floor until the brass bell falls.
function opera(k: SpectatorKit, p: Pose) {
  const { x, side, contact: c, punch: end, windup } = p;
  const kit = KITS.opera;
  const ram = x + side * (28 - 21 * c + 31 * end);
  const lift = 54 * c - 52 * end + p.bob;
  const rose = x - side * (41 - 28 * c + 33 * end);
  const y = -34 - 23 * windup - 100 * c + 91 * end;
  const scale = 70 + 18 * c - 24 * end;
  plant(
    k,
    kit.guest,
    ram,
    85,
    91,
    side * (0.13 * windup - 0.38 * c + 0.57 * end),
    lift,
    side,
  );
  k.art(kit.cargo, rose, y, scale, scale, side * (windup * 0.44 - 0.61 * c));
  k.cord(rose, y + 23, ram - side * 24, -lift - 61, 12 * side);
  k.flash(ram, -102, p.shock);
  if (end > 0) {
    const bell = x - side * 35;
    plant(k, kit.prop, bell, 84 * end, 84 * end, -0.46, 132 * (1 - end));
    k.g
      .moveTo(bell - 39, -32)
      .lineTo(bell - 51, -24)
      .moveTo(bell + 39, -32)
      .lineTo(bell + 51, -24)
      .stroke({ color: CREAM, width: 4, alpha: end });
  }
  spit(k, p, ram, -89);
}

function gut(k: SpectatorKit, p: Pose) {
  const { x, side, contact: c, punch: end, windup } = p;
  const kit = KITS.gut;
  const swell = c - end;
  const height = 87 + 62 * swell - 15 * end;
  const pill = x - side * (41 - 44 * c + 9 * end);
  const y = -23 - 21 * windup - 57 * c - 34 * Math.sin(Math.PI * c) + 11 * end;
  plant(
    k,
    kit.guest,
    x,
    98 - 18 * swell + 8 * end,
    height,
    side * 0.11 * windup,
    p.bob,
    side,
  );
  k.art(kit.cargo, pill, y, 55 - 18 * swell, 55 - 18 * swell, 0.21 + 0.37 * c);
  if (c > 0) {
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4 + p.bob * 0.16;
      k.g
        .circle(x + 55 * Math.cos(a), y + 42 * Math.sin(a), 4 + i)
        .fill({ color: 0x8beefd, alpha: c * 0.85 })
        .stroke({ color: INK, width: 2, alpha: c });
    }
    k.flash(x, y, p.shock);
  }
  if (end > 0) {
    const high = -91 - 33 * Math.sin(Math.PI * end);
    k.art(kit.prop, x - 48 * end, high, 56 * end, 56 * end, -0.45);
    k.art(kit.prop, x + 48 * end, high, 56 * end, 56 * end, 0.45);
    k.g
      .ellipse(x, -125, 30, 8)
      .stroke({ color: 0xffeb82, width: 5, alpha: end });
  }
  spit(k, p, x, -95);
}

// A ringing alarm flips the owl on its own spring. The spring retracts
// through a gear and delivers the last organ a beat after the owl.
function clock(k: SpectatorKit, p: Pose) {
  const { x, side, contact: c, punch: end, windup } = p;
  const kit = KITS.clock;
  const bird = x + side * (29 - 38 * c + 37 * end);
  const alarm = x - side * (44 - 55 * c + 42 * end);
  const y = -33 - 14 * windup - 98 * c + 103 * end;
  const lift = (c - end) * 39 + p.bob;
  plant(
    k,
    kit.guest,
    bird,
    90,
    90,
    side * Math.PI * c - side * Math.PI * end,
    lift,
  );
  k.art(kit.cargo, alarm, y, 69, 69, side * (0.23 * windup + 0.51 * p.shock));
  if (c > 0) {
    const spring = k.g.moveTo(alarm, y + 22);
    for (let i = 1; i < 7; i++)
      spring.lineTo(alarm + (i % 2 ? 7 : -7), y + 22 + i * 5);
    spring.stroke({ color: INK, width: 4, alpha: c - end });
    k.flash(alarm, y, p.shock);
  }
  if (end > 0)
    k.art(
      kit.prop,
      alarm,
      -51 - 47 * end,
      71 * end,
      71 * end,
      side * 2 * Math.PI * end,
    );
  spit(k, p, alarm, -97);
}

const scenes: Record<KitWorld, (k: SpectatorKit, p: Pose) => void> = {
  reef,
  feast,
  jurassic,
  opera,
  gut,
  clock,
};

/** The sampled pose is disposable. On reduced motion hold one tableau per
 * beat without changing the receipt or the age used by the fade. */
export function tourSpectator(
  k: SpectatorKit,
  id: KitWorld,
  p: Pose,
  reduced: boolean,
) {
  if (reduced) {
    p.windup = Number(p.windup > 0);
    p.contact = Number(p.contact > 0);
    p.punch = Number(p.punch > 0);
    p.shock = 0;
  }
  scenes[id](k, p);
}
