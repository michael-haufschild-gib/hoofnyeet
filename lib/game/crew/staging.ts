import { KITS, type KitCargo } from '../catalogue/kits';
import { openBoarding } from './flight';
import type cargo from '../art/cargo-frames.json';
import type { GameState } from '../game-state';
import { smoothStep } from '../weather/clock';
import {
  type ArcadeShot,
  guestApproach,
  passengerCeiling,
  queueEdge,
  witnessLane,
} from './sightlines';
export type { ArcadeShot } from './sightlines';
import { GATE, rollWindow, type CrewId } from '../catalogue/crew';
import { SWING } from '../catalogue/encores/polka';
import type { CrashFrame } from '../catalogue/wreck';

function bounded(n: number, min: number, max: number) {
  return min > max ? (min + max) / 2 : Math.max(min, Math.min(max, n));
}

/** The incoming bubble glides along a curved path to the horse's actual center. */
export function flightTarget(
  view: ArcadeShot,
  time: number,
  until: number,
  flipTime: number,
  reduced: boolean,
  untimed = false,
) {
  const { w, h, x, y, zoom, top, bottom } = view;
  const u = bounded(until / GATE.warning, 0, 1);
  const size =
    bounded(Math.min(118 * zoom, w * 0.19, h * 0.23), 48, 115) * (1 - 0.22 * u);
  const path = guestApproach(view, u, size, untimed);
  const { ride, up, radius, entry = 1, ceiling } = path;
  const visible = until <= GATE.warning;
  const late = bounded(-until / GATE.grace, 0, 1);
  const drift = reduced ? 0 : Math.sin(time * 5) * u * 9;
  const overhead = !!view.subjectZoom && up;
  const bend = overhead ? Math.min(94, w * 0.23) : Math.min(57, h * 0.13);
  const bow = bend * Math.sin(u * Math.PI);
  const targetY = y + drift + (up ? -bow : bow);
  const headroom = overhead ? size * 1.15 + 12 : radius;
  const guestY =
    ceiling === undefined
      ? bounded(
          targetY,
          Math.min(top + headroom, y),
          Math.max(bottom - radius, y),
        )
      : y + (Math.min(bottom - radius, Math.max(ceiling, targetY)) - y) * entry;
  return {
    visible,
    boarding: entry < 1,
    open: untimed ? visible : rollWindow(until, flipTime),
    x: x + ride - Math.min(x * 0.35, 80) * late,
    y: guestY,
    angle: reduced ? 0 : Math.sin(time * 5) * 0.15 - 0.06,
    size,
    alpha: bounded((GATE.warning - until) * 6, 0, 1) * (1 - late * 0.8),
    progress: 1 - u,
  };
}

// Each rider juggles the luggage they deliver in the wreck. The seal and
// the cow counter-rotate against the hen. The boss barely bends.
type Act = {
  cargo: keyof typeof cargo | KitCargo;
  direction: number;
  spring: number;
};
const acts: Record<CrewId, Act> = {
  eggatha: { cargo: 'panicEgg', direction: 1, spring: 1.1 },
  porkchop: { cargo: 'frosty', direction: 1, spring: 0.87 },
  flaps: { cargo: 'beachBall', direction: -1, spring: 1.24 },
  honcho: { cargo: 'stamp', direction: -1, spring: 0.65 },
  moonique: { cargo: 'wedge', direction: -1, spring: 1.18 },
  quack: { cargo: 'soap', direction: 1, spring: 0.92 },
  siren: { cargo: KITS.reef.cargo, direction: -1, spring: 1.37 },
  gravy: { cargo: KITS.feast.cargo, direction: 1, spring: 0.94 },
  hamlet: { cargo: KITS.jurassic.cargo, direction: -1, spring: 0.76 },
  vibrato: { cargo: KITS.opera.cargo, direction: 1, spring: 1.05 },
  friar: { cargo: KITS.gut.cargo, direction: -1, spring: 1.26 },
  snooze: { cargo: KITS.clock.cargo, direction: 1, spring: 0.61 },
  gecko: { cargo: KITS.glue.cargo, direction: -1, spring: 0.8 },
  bear: { cargo: KITS.chapel.cargo, direction: 1, spring: 0.51 },
  leech: { cargo: KITS.vault.cargo, direction: -1, spring: 1.16 },
  macaw: { cargo: KITS.radio.cargo, direction: 1, spring: 1.25 },
  sock: { cargo: KITS.hatchery.cargo, direction: -1, spring: 0.92 },
  tissue: { cargo: KITS.uranus.cargo, direction: 1, spring: 1.46 },
};

const luggage = new Set<string>(Object.values(acts).map((act) => act.cargo));

/** The cutaway follows the same parcels the riders juggled during flight. */
export function isCrewCargo(part: string) {
  return luggage.has(part);
}

function arc(age: number, length: number) {
  const u = bounded(age / length, 0, 1);
  return 4 * u * (1 - u);
}

function landing(age: number) {
  return arc(age - 0.165, 0.19);
}

// Pass each gesture down the line. Finish every revolution before flipProgress
// resets. The remaining wing stroke already interpolates during replay.
function tumble(index: number, time: number, at: number, s?: GameState) {
  const wait = index * 0.027;
  const spin = s?.flipActive
    ? smoothStep(0.035 + wait * 2, 0.81 + wait, s.flipProgress)
    : 0;
  const stroke = 0.45 - (s?.flapPose ?? 0) - wait;
  const horn = time - (s?.crew?.honkAt ?? Infinity) - wait * 1.6;
  const last = s?.crew?.last;
  const rush = last?.stampede ? time - last.at - wait * 2 : -1;
  // A catch bumps the nearest passenger, then the next. A repeat can
  // rock the queue without yanking its owner back out of their seat.
  const catchAge = last?.points && last.at > at ? time - last.at : -1;
  const bump = catchAge - index * 0.06;
  const dip = arc(bump - 0.035, 0.21) - 0.52 * arc(bump - 0.245, 0.19);
  const flap = arc(stroke, 0.45 - wait);
  const honk = arc(horn, 0.29);
  const rebound = arc(horn - 0.29, 0.22);
  const stampede = arc(rush, 0.83);
  const leap = stampede * Math.sin(10 * rush);
  const beat = ((time - GATE.first) * Math.PI * 4) / GATE.gap - index * 0.63;
  const wave = Math.sin(beat);
  const lift = 0.22 * flap + 0.17 * leap + 0.11 * arc(spin, 1);
  const nod = 0.31 * flap + 0.28 * honk - 0.2 * rebound;
  const clap = 0.24 * honk - 0.11 * rebound - 0.15 * flap;
  return {
    dx: -0.095 * honk + 0.045 * (rebound + wave) + 0.1 * landing(catchAge),
    dy: 0.086 * wave - lift + 0.09 * dip,
    tilt: 0.16 * Math.cos(beat) - nod - 0.14 * dip,
    angle: spin * Math.PI * 2 + 0.54 * leap,
    squeeze: clap + 0.105 * leap + 0.09 * dip,
    toss: Math.max(flap, arc(horn, 0.49), stampede),
  };
}

const still = { dx: 0, dy: 0, tilt: 0, angle: 0, squeeze: 0, toss: 0 };

const settle = 0.17;

function seatCount(s: GameState | undefined, reduced: boolean) {
  if (!s?.crew) return 6;
  const { team } = s.crew;
  const latest = team[team.length - 1];
  if (reduced || !latest) return team.length;
  return Math.max(
    1,
    team.length - 1 + smoothStep(0, settle, s.phaseTime - latest.at),
  );
}

// Fix throw directions to their seats. A camera nudge mid-juggle must never
// teleport luggage to the other side of a passenger.
const spacing = 1.07;
const stack = Array.from({ length: 6 }, (_, i) => ({
  row: i * spacing,
  side: (i % 2) * 0.21 + i * 0.016,
  rise: 0,
  hand: i % 2 === 0 ? 0.78 : -0.78,
  toss: i % 2 === 0 ? -0.64 : 0.64,
}));
const stride = 0.92;
const ranks = Array.from({ length: 6 }, (_, i) => {
  const row = Math.floor(i / 3);
  return {
    row,
    side: (i % 3) * stride + row * 0.18,
    rise: (i % 3 === 1 ? 0.19 : -0.08) + row * 0.13,
    hand: i === 0 ? -0.51 : 0.27,
    toss: i === 1 ? -1 : 1,
  };
});

/** Phone passengers form a rickety vertical tower. Landscape passengers spread
 * into two ranks of three. Only occupied seats push their neighbours aside.
 */
export function formation(view: ArcadeShot, reduced: boolean, s?: GameState) {
  const { w, h, y, bottom } = view;
  const top = passengerCeiling(view, reduced, s);
  const count = seatCount(s, reduced);
  const tower = h > w;
  const active = s && openBoarding(s);
  const right = queueEdge(view, active);
  const rows = tower ? 1 + spacing * (count - 1) : bounded(count - 2, 1, 2);
  const columns = tower ? 1.04 : 1 + stride * Math.min(2, count - 1);
  const low = bottom - Math.min(h * 0.1, (bottom - top) * 0.14);
  const size = Math.max(
    22,
    Math.min(
      tower ? w * 0.185 : Math.min(136, w * 0.132, h * 0.28),
      (right - 6 - witnessLane(view, s)) / (columns + 0.21),
      (low - top) / (rows + 0.38),
    ),
  );
  const half = (size * (rows + 0.35)) / 2;
  // Lift the tower above the swinging organ. A short phone only has
  // sky for the first rider. Let the rest borrow two thirds of the
  // landing margin, keeping their size and their room to bounce.
  const high = active && tower;
  const center = bounded(high ? y - half - size : y, top + half, low - half);
  const drop = high && h < 1.7 * w ? ((bottom - low) * 2) / 3 : 0;
  return {
    seats: tower ? stack : ranks,
    s,
    top,
    size,
    rows,
    right,
    low: low + drop,
    center,
    lower: drop ? Math.max(center, low + drop - half) : center,
  };
}

const seated = { flight: 0, impact: 0, travel: 0, bow: 0 };

// Only the rider whose ticket was issued by this catch leaves the rump.
// The next two slow frames show the stretched jump and the flattened landing.
function boarding(
  s: GameState | undefined,
  at: number,
  age: number,
  index: number,
) {
  const last = s?.crew?.last;
  if (!last?.points || last.at !== at || age < 0 || age >= 0.515) return seated;
  const flight = arc(age, 0.235);
  return {
    flight,
    impact: landing(age) - 0.48 * arc(age - 0.355, 0.16),
    travel: (1 - smoothStep(0, settle, age)) ** 2,
    bow: (index ? 1.12 : -0.36) * flight,
  };
}

/** Reconstruct one passenger's turn, their boarding bounce and the trajectory
 * of their luggage from the recorded pose alone. All positions are pixels. */
export function wingPose(
  view: ArcadeShot,
  index: number,
  at: number,
  time: number,
  reduced: boolean,
  group = formation(view, reduced),
) {
  const { s, top, size, rows, right, low, center } = group;
  const seat = group.seats[index];
  if (!seat) throw new Error('No seat for passenger ' + index);
  const part = acts[s?.crew?.team[index]?.friend ?? 'eggatha'];
  const body = reduced ? still : tumble(index, time, at, s);
  // With reduced motion, sample every arrival curve at its final value.
  const age = reduced ? Infinity : time - at;
  const { flight, impact, travel, bow } = boarding(s, at, age, index);
  const arrival = smoothStep(0, 0.15, age);
  const pop = arc(age - 0.065, 0.22);
  const swell = size * (0.48 + arrival * 0.52 + pop * 0.105 + 0.27 * travel);
  const squash = (body.squeeze + 0.17 * impact - 0.135 * flight) * part.spring;
  const height = swell * (1 - squash * 0.78);
  const dx = seat.side + 0.58 - body.dx - 0.21 * (1 - arrival);
  const dy = seat.row - (rows - 1) * 0.5 + seat.rise + body.dy - 0.09 * pop;
  const pad = swell * 0.5 + 2;
  const left = pad + 0.44 * swell * Math.abs(squash);
  let x = bounded(right - dx * size, left, right - pad);
  const level = index ? group.lower : center;
  let y = bounded(level + (dy + 0.1 * impact) * size, top + pad, low - pad);
  if (travel || flight) {
    const tail =
      view.x - Math.min(view.x * 0.44, 58 * (view.subjectZoom ?? view.zoom));
    x += (tail - x) * travel;
    // The newcomer ducks below the other passengers as their row opens.
    const floor = low + (view.bottom - low) * flight;
    const margin = Math.max(pad, height * 0.43 + 1);
    y = bounded(
      y + (view.y - y) * travel ** 3 + size * bow,
      top + margin,
      floor - margin,
    );
  }
  const propSize = size * body.toss * 0.48;
  const reach = size * (0.42 + 0.42 * body.toss);
  const radius = propSize * 0.5 + 2;
  return {
    x,
    y,
    size,
    width: swell * (1 + squash),
    height,
    angle:
      part.direction * (body.angle - 0.44 * flight) + part.spring * body.tilt,
    alpha: travel ? 1 : smoothStep(0, 0.09, age),
    prop: part.cargo,
    propSize,
    propX: bounded(x - reach * seat.hand, radius, right - radius),
    propY: bounded(y + seat.toss * reach, top + radius, low - radius),
    propAngle: body.toss ? part.direction * time * 11 : 0,
  };
}

/** Let a points caption cheer from beside the queue without filling the
 * landscape horizon. The incoming target keeps priority at the right edge. */
export function awardLane(view: ArcadeShot) {
  const { x, w, h } = view;
  const centre = Math.min(x + w * 0.075, w - 12);
  return {
    x: centre,
    width: Math.max(
      1,
      Math.min(
        w * (h > w ? 0.58 : 0.34),
        2 * (w - 7 - centre),
        2 * (centre - queueEdge(view) - 6),
      ),
    ),
    scale: Math.min(1.07, w / 690 + 0.12, h / 480 + 0.12),
    reach: Math.max(40, (view.subjectZoom ?? view.zoom) * 102),
  };
}

/** Put short captions on the side of the act with the most vertical room. */
export function marquee(
  view: ArcadeShot,
  x: number,
  y: number,
  width: number,
  height: number,
  reach: number,
) {
  const rise = y - reach - height - 6 >= view.top;
  const center = y + (rise ? -1 : 1) * (reach + height / 2 + 6);
  return {
    x: bounded(x, width / 2 + 5, view.w - width / 2 - 5),
    y: bounded(center, view.top + height / 2, view.bottom - height / 2),
  };
}

/** The cable stretches between the two actual bodies, including in a replay.
 * Hide it if possession changes or the cargo budget retires either partner. */
export function bowPose(shot: ArcadeShot, wreck: CrashFrame, reduced: boolean) {
  const swing = wreck.show?.polka;
  if (!swing || wreck.focusId !== swing.leadId) return;
  const age = wreck.time - swing.at;
  if (age < 0 || age >= SWING) return;
  const partner = wreck.bodies.find((b) => b.id === swing.bodyId);
  if (!partner) return;
  const dx = partner.x - wreck.focusX;
  const dy = partner.y - wreck.focusY;
  const width = (Math.hypot(dx, dy) - 57) * shot.zoom;
  if (width < 10) return;
  const billow = reduced ? 1 : 1 + 0.14 * Math.sin(age * 17);
  return {
    x: shot.x + (dx * shot.zoom) / 2,
    y: shot.y + (dy * shot.zoom) / 2,
    angle: Math.atan2(dy, dx),
    width,
    height: Math.min(width, bounded(62 * shot.zoom, 28, 88)) * billow,
    alpha: smoothStep(0, 0.07, age) * smoothStep(SWING, SWING - 0.1, age),
  };
}

/** Distance from the sole to its subject in screen pixels. While falling, track
 * the actual rider. Once contact is recorded, spring away from that exact mark.
 */
export function bootPose(
  shot: ArcadeShot,
  age: number,
  windup: number,
  since: number | undefined,
  energy: number,
  reduced: boolean,
) {
  const unit = Math.min(shot.w * 0.55, shot.h * 0.51, 384);
  const size = unit * (reduced ? 0.7 : 0.86 + 0.14 * energy);
  const progress = bounded(age / windup, 0, 1);
  const time = since ?? 0;
  const spring = bounded((time - 0.12) / 0.54, 0, 1);
  const squeeze = Math.sin(Math.min(1, time / 0.12) * Math.PI);
  const deform = reduced
    ? 0
    : (0.18 + energy * 0.12) * squeeze - 0.11 * Math.sin(spring * Math.PI);
  const drop = (1 - progress * progress * progress) * (shot.y + unit * 0.22);
  const retreat = spring * (1.6 - spring * 0.6) * unit;
  const height = since === undefined ? drop + unit * 0.1 : retreat;
  return {
    offset: reduced || height === 0 ? 0 : -height,
    unit,
    width: size * (1 + deform),
    height: size * (1 - deform),
    angle: reduced ? 0 : 0.33 * (1 - progress) - 0.3 * spring,
    opacity: bounded((0.65 - time) * 4, 0, 1),
  };
}
