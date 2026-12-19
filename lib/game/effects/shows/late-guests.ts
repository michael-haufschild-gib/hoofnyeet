import { KITS } from '../../catalogue/kits';
import { CREAM, INK } from '../slapstick/carnage-brush';
import {
  plantGuest,
  spit,
  stageTurn,
  type GuestBeat,
  type SpectatorKit,
} from './tour-stunts';

// The wagon decks are 200 units off centre. The old touring mark was
// 145, right behind the rescue paperwork and the front row's open jaws.
function platform(p: GuestBeat) {
  return p.x + p.side * 55;
}

// The gecko's tongue sticks to the nozzle. When the glue snaps back,
// the fly it was trying to catch lands on top of it, amber and all.
function glue(k: SpectatorKit, p: GuestBeat) {
  const { guest, cargo, prop } = KITS.glue;
  const x = platform(p);
  const { side: s, windup: w, contact: c, punch: t } = p;
  const taut = c - t;
  const perch = x + s * (29 - 12 * c);
  const h = 89 - 13 * w + 77 * taut - 22 * t;
  const gecko = plantGuest(
    k,
    guest,
    perch,
    89 + 14 * w - 45 * taut + 7 * t,
    h,
    stageTurn(s, 0.13 * w - 0.19 * c),
    p.bob,
    s,
  );
  const xx = x - s * (41 - 36 * c + 49 * t);
  const lift = 10 * w + 128 * taut + 22 * Math.sin(c * Math.PI);
  const tube = plantGuest(
    k,
    cargo,
    xx,
    62,
    62,
    stageTurn(s, 0.18 * w + 2.16 * c + 3.8 * t),
    lift,
    s,
  );
  if (gecko && tube && w > 0 && t < 1) {
    const a = tube.rotation * s - Math.PI / 4;
    const start = xx + s * 27 * Math.cos(a);
    const y = tube.y + 27 * Math.sin(a);
    const line = () =>
      k.g
        .moveTo(start, y)
        .quadraticCurveTo(start + s * 7, y + 23, perch - 6 * s, gecko.y + 5);
    line().stroke({ color: INK, width: 11 - 5 * taut, alpha: w * (1 - t) });
    line().stroke({ color: CREAM, width: 8 - 5 * taut, alpha: w * (1 - t) });
    k.flash(start, y, p.shock);
  }
  if (t > 0)
    k.art(
      prop,
      perch,
      -160 + 84 * t,
      86 * t,
      86 * t,
      stageTurn(s, 4 * (t - 1)),
    );
  spit(k, p, perch, -75);
}

// The groom dives headfirst into the top tier. His hat comes back
// with the ring still attached.
function chapel(k: SpectatorKit, p: GuestBeat) {
  const { guest, cargo, prop } = KITS.chapel;
  const x = platform(p);
  const { side: s, windup: w, contact: c, punch: t } = p;
  const dive = c - t;
  const air = Math.sin(dive * Math.PI);
  const groom = x + s * (33 + 9 * w - 54 * c + 51 * t);
  const cake = x - s * (35 - 23 * c + 35 * t);
  plantGuest(
    k,
    guest,
    groom,
    91,
    94 - 16 * w + 10 * dive,
    stageTurn(-s, Math.PI * dive - 0.14 * (w - c)),
    p.bob + 28 * dive + 90 * air,
    s,
  );
  plantGuest(
    k,
    cargo,
    cake,
    83 + 45 * c - 35 * t,
    86 - 49 * c + 24 * t,
    0,
    p.bob,
  );
  if (c > 0) {
    k.g.ellipse(cake, -2, 72 * c, 4).fill({ color: 0xffafd7, alpha: c * 0.8 });
    k.flash(cake, -65, p.shock);
  }
  if (t > 0)
    k.art(
      prop,
      groom,
      -105 - 64 * air,
      78 * t,
      78 * t,
      stageTurn(-s, 4 * (1 - t)),
    );
  spit(k, p, cake, -61);
}

// A leech siphons the contents of a locked heart and coughs up a
// perfectly sealed donation. The tube changes direction with the flow.
function vault(k: SpectatorKit, p: GuestBeat) {
  const { guest, cargo, prop } = KITS.vault;
  const x = platform(p);
  const { side: s, windup: w, contact: c, punch: t } = p;
  const full = c - t;
  const donor = x + s * (31 - 5 * full);
  const mouth = donor - s * (24 + 17 * full);
  const y = -44 - 27 * full + 25 * t - p.bob;
  plantGuest(
    k,
    guest,
    donor,
    84 + 49 * full + 21 * t,
    86 + 53 * full - 43 * t,
    0,
    p.bob,
    s,
  );
  const heart = x - s * (43 - 7 * c + 12 * t);
  const size = 76 - 38 * c;
  const pulse = size + 6 * p.shock;
  const yy = -43 - 16 * w - 26 * c + 59 * t;
  k.art(cargo, heart, yy, pulse, pulse, stageTurn(s, 0.25 * w - 0.42 * c));
  if (c > 0) {
    k.cord(heart + s * 9, yy - 8, mouth, y, 14 * s);
    k.flash(mouth, y, p.shock);
  }
  if (t > 0) {
    const bag = donor - s * 30 * t;
    const high = y - 89 * t - 34 * Math.sin(Math.PI * t);
    k.art(prop, bag, high, 89 * t, 89 * t);
    k.cord(mouth, y, bag + 9 * s * t, high + 35 * t, -15 * s);
  }
  spit(k, p, mouth, y - 29);
}

// A swallowed microphone points the wrong way. The macaw coughs up
// a record with its scream pressed into the grooves.
function radio(k: SpectatorKit, p: GuestBeat) {
  const x = platform(p);
  const { side: s, windup: w, contact: c, punch: t } = p;
  const { guest, cargo, prop } = KITS.radio;
  const throat = c - t;
  const bird = x + s * (32 + 18 * t);
  const height = 91 + 45 * throat - 17 * t;
  plantGuest(
    k,
    guest,
    bird,
    95 - 20 * throat,
    height,
    stageTurn(s, 0.19 * w - 0.32 * c + 0.28 * t),
    p.bob,
    s,
  );
  const beak = bird - 28 * s;
  const mic = x - s * (43 - 51 * c - 4 * t);
  const yy = -42 - 21 * w - 33 * c - 51 * t;
  const size = 68 - 40 * throat;
  const handle = k.art(
    cargo,
    mic,
    yy,
    size,
    size,
    stageTurn(s, -1.32 * w + 0.64 * c + 3 * t),
  );
  if (handle) handle.scale.x *= -s;
  if (c > 0) {
    k.flash(beak, yy, p.shock);
    for (const d of [29, 42]) {
      const edge = beak - s * d;
      k.g
        .moveTo(edge, yy - 19)
        .quadraticCurveTo(edge - 13 * s, yy, edge, yy + 19)
        .stroke({ color: CREAM, width: 4, alpha: throat });
    }
  }
  if (t > 0)
    k.art(
      prop,
      beak - 69 * s * t,
      -75 - 43 * Math.sin(t * Math.PI),
      85 * t,
      85 * t,
      -s * t * 9,
    );
  spit(k, p, beak, -75);
}

// The spur winds the sock up until a boot pokes through its own egg.
function hatchery(k: SpectatorKit, p: GuestBeat) {
  const x = platform(p);
  const { side: s, windup: w, contact: c, punch: t } = p;
  const { guest, cargo, prop } = KITS.hatchery;
  const kick = c - t;
  const sock = x + s * (9 + 12 * w);
  const a = 1.21 * kick - 0.19 * w;
  const foot = plantGuest(k, guest, sock, 95, 101, stageTurn(s, a), p.bob, s);
  const heel = sock + s * (49 - 36 * c);
  const yy = -34 - 28 * w - 47 * c + 56 * t;
  k.art(cargo, heel, yy, 63, 63, stageTurn(s, 4.2 * w + 3.8 * c + 4 * t));
  if (c > 0) {
    const start = foot?.y ?? -51;
    k.g
      .moveTo(heel, yy + 8)
      .lineTo(sock, start)
      .stroke({ color: INK, width: 5, alpha: c });
    k.flash(heel, yy, p.shock);
  }
  if (t > 0) {
    const arc = Math.sin(t * Math.PI);
    const egg = x - s * (17 + 37 * t);
    k.art(
      prop,
      egg,
      -79 - 67 * arc + 31 * t,
      81 * t,
      81 * t,
      stageTurn(s, (t - 1) * 6),
    );
  }
  spit(k, p, sock - s * 26, -73);
}

// The paper unspools around a cob. It comes out as a tiny brown planet.
function uranus(k: SpectatorKit, p: GuestBeat) {
  const x = platform(p);
  const { side: s, windup: w, contact: c, punch: t } = p;
  const { guest, cargo, prop } = KITS.uranus;
  const unravel = c - t;
  const roll = x + s * (24 + 11 * w);
  const height = 87 + 59 * unravel - 21 * t;
  plantGuest(
    k,
    guest,
    roll,
    95 - 38 * unravel,
    height,
    stageTurn(s, 0.12 * w),
    p.bob,
    s,
  );
  const cob = x - s * (40 - 12 * c + 9 * t);
  const yy = -43 - 16 * w - 61 * c + 45 * t;
  const size = 74 - 40 * t;
  k.art(cargo, cob, yy, size, size, stageTurn(s, c * 6 - t * 3));
  if (c > 0) {
    const wrap = () =>
      k.g
        .moveTo(roll, -0.27 * height)
        .quadraticCurveTo(cob - 21 * s, yy + 87, cob - 21 * s, yy + 13)
        .lineTo(cob + 26 * s, yy - 8);
    wrap().stroke({ color: INK, width: 15, alpha: unravel });
    wrap().stroke({ color: 0xfff8e8, width: 11, alpha: unravel });
    k.flash(cob, yy, p.shock);
  }
  if (t > 0)
    k.art(
      prop,
      cob,
      yy - 37 * Math.sin(Math.PI * t),
      96 * t,
      96 * t,
      stageTurn(s, 5 * (t - 1)),
    );
  spit(k, p, cob, -83);
}

/** Six local actors use the luggage and prizes already on their local sheet. */
export const lateGuests = { glue, chapel, vault, radio, hatchery, uranus };
