import { type Container } from 'pixi.js';
import { gout } from '../../acts/crossing';
import type { ArcadeShot } from '../../crew/sightlines';
import { lens } from './bloodbath';
import { TRACK, type GameState } from '../../game-state';
import { noise } from '../../catalogue/escalation';
import { ruptureKind } from '../../crash/injury/butchery';
import { smoothStep } from '../../weather/clock';
import { descentProgress } from '../motion/descent';
import type { Players } from '../gear/players';
import type { BedShot } from '../splatter/splatter';
import type { FluidPool } from '../splatter/pool';
import { breakfast, bedSplash } from './crossing';
import type { Ambush } from './ambush/bite';
import type { BloodJet } from './jet';

/** Pre-impact projection. Use the actual weighted torso after the camera
 * moves it, including dive magnification and takeoff compression. */
export interface LaunchLens {
  pony: Container;
  world: { x: number; y: number };
  zoom: number;
  w: number;
  h: number;
}

function socket(r: LaunchLens, dx: number, dy: number) {
  const { pony, zoom, world } = r;
  const u = dx * pony.scale.x,
    v = dy * pony.scale.y;
  const c = Math.cos(pony.rotation),
    q = Math.sin(pony.rotation);
  return {
    angle: pony.rotation,
    x: world.x + zoom * (pony.x + u * c - v * q),
    y: world.y + zoom * (pony.y + u * q + v * c),
    size: Math.min(
      zoom * (pony.scale.x + pony.scale.y) * 54,
      Math.min(r.w, r.h) * 0.39,
    ),
  };
}

/** The bed and all hooves in the units of the liquid. */
export function bedShot(r: LaunchLens): BedShot {
  const x = r.world.x + TRACK.trampoline * r.zoom;
  const { y } = r.world;
  const sole = (dx: number) => {
    const hoof = socket(r, dx, 52);
    return { x: (hoof.x - x) / r.zoom, y: (hoof.y - y) / r.zoom };
  };
  return { x, y, zoom: r.zoom, feet: [sole(-33), sole(33)] };
}

const seals = ['harp', 'knot', 'shreds', 'drumstick', 'optic', 'gutLoop'];
const cargo = [
  'heart',
  'splinter',
  'bloodshot',
  'sausage',
  'jaw',
  'angrySteak',
  'bone',
  'heartPilot',
  'brain',
  'tooth',
  'eyeball',
];

const mist = { paper: 'droplet', distance: 0.48, aspect: 1.43 };
function scraps(p: Players, seed: number, cycle: number, i: number, u: number) {
  if (i % 4) return mist;
  const key =
    cargo[Math.floor(noise(seed, cycle + 122) * cargo.length)] ?? 'heart';
  return {
    paper: p.art[key] ? key : 'droplet',
    distance: 1 + 1.31 * u,
    aspect: 1,
  };
}

// Fragments travel at different depths. Whole parcels of meat roll over
// the top of the wake, trailing thinner globs in the pony's slipstream.
function offcuts(
  back: Players,
  s: GameState,
  r: LaunchLens,
  tip: ReturnType<typeof socket>,
  t: number,
) {
  const n = Math.round(11 + 16 * back.density);
  const unit = Math.min(r.w, r.h);
  const ySpeed = s.vy / Math.hypot(880, s.vy);
  const life = 0.87 + 0.57 * noise(s.seed, 791);
  const reach = Math.max(unit * 0.71, tip.x);
  for (let i = 0; i < n; i++) {
    const v = t / life - i / n;
    if (v <= 0) break;
    const cycle = Math.floor(v);
    const u = v - cycle;
    const seed = s.seed + i * 391;
    const spread = noise(seed, cycle) - 0.5;
    const q = noise(seed, cycle + 389);
    const x = tip.x - u * reach * (0.7 + 0.92 * q);
    const y =
      tip.y + unit * u * (1.25 * u + 1.9 * spread - ySpeed * 0.71 - 0.83);
    const { paper, distance, aspect } = scraps(back, seed, cycle, i, u);
    const scale = (0.045 + 0.08 * q) * unit * distance;
    if (x < -scale || y < -scale || y > r.world.y + scale) continue;
    const spin = (i % 2 === 0 ? 1 : -1) * u * (5 + 9 * q);
    const fade = smoothStep(0, 0.11, u) * (1 - smoothStep(0.73, 1, u));
    back.print(paper, x, y, scale, spin, fade, 1, aspect);
  }
}

function breach(p: Players, r: LaunchLens, s: GameState, t: number) {
  const index = ruptureKind(s.bill?.wipeout);
  const b = socket(r, -15, 7);
  const pop = smoothStep(0.13, 0.32, t);
  const shake = 0.5 + 0.5 * Math.cos(t * 13);
  const scale = b.size * pop;
  const rot = r.pony.rotation;
  const opening = seals[index] ?? 'knot';
  const size = scale * (0.31 + 0.13 * shake);
  p.print('clot', b.x, b.y, size * 1.26, rot, 0.94, 1, 0.93);
  p.print(
    p.art[opening] ? opening : 'angrySteak',
    b.x,
    b.y,
    size,
    rot + 0.27 * shake,
    1,
    1,
    1.16 - 0.26 * shake,
  );
  const flop = socket(r, -10, 22);
  p.print(
    'droplet',
    flop.x,
    flop.y,
    size * 0.51,
    rot,
    1,
    1,
    1.28 + 0.33 * shake,
  );
}

function pressure(
  jet: BloodJet,
  back: Players,
  r: LaunchLens,
  s: GameState,
  t: number,
) {
  const base = socket(r, -37, 17);
  const size = Math.min(r.w, r.h);
  const wave = Math.sin(t * 7.81 + noise(s.seed, 919) * 3.1);
  const finish = descentProgress(s);
  const age = t + gout.rise;
  const near = Math.min(Math.abs(age - gout.rise), Math.abs(age - gout.fall));
  const beat =
    0.63 + 0.29 * wave + 0.38 * finish + 0.47 * (1 - smoothStep(0, 0.26, near));
  const dx = Math.sin(r.pony.rotation);
  jet.fire(back, {
    x: base.x,
    y: base.y,
    floor: r.world.y,
    phase: t,
    angle: Math.PI + 0.29 * dx - 0.3 * wave,
    drag: -s.vy / Math.hypot(s.vy, 860) - 0.53,
    spin: 0.81 * dx + 0.35 * Math.cos(8 * t),
    wind: 0.63,
    length: size * (0.23 + 0.34 * beat),
    girth: size * (0.055 + beat * 0.14),
    alpha: smoothStep(0.025, 0.19, t),
  });
  offcuts(back, s, r, base, t);
}

/** Run over the first spectators. The next one lands on the bed.
 * Every airborne arc carries the result into the first impact. */
export function beforeLanding(
  back: Players,
  front: Players,
  stains: FluidPool,
  jet: BloodJet,
  mouth: Ambush,
  r: LaunchLens,
  s: GameState,
  shot?: ArcadeShot,
) {
  jet.view.visible = false;
  const { x, y } = r.world;
  mouth.draw(front, r, s, socket(r, -25, 2), shot?.wager);
  if (s.phase === 'runup' || s.phase === 'approach')
    breakfast(back, s, x, y, r.zoom);
  bedSplash(back, s, x, y, r.zoom);
  if (s.phase !== 'flight' || s.phaseTime < gout.rise) return;
  const age = s.phaseTime - gout.rise;
  pressure(jet, back, r, s, age);
  breach(front, r, s, age);
  if (!shot) return;
  const tip = socket(r, -17, 9);
  const b = { ...tip, floor: y, scale: r.zoom };
  const unit = Math.min(r.w, r.h, 740) * 0.81;
  lens(front, stains, shot, b, s.phaseTime - gout.rise, unit, s.seed ^ 272);
  lens(front, stains, shot, b, s.phaseTime - gout.fall, unit, s.seed ^ 841);
}
