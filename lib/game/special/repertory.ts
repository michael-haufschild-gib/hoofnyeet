import { musicTime } from '../data/motion-clock';
import type { BoundSkin } from '../art/spine/skin';
import { SkeletonPose } from '../art/spine/skeleton';
import type { WorldId } from '../content';
import type { Action, GameState } from '../game-state';
import type { PonyPose } from '../art/spine/stance';
import { voice } from './bank';
import { home } from './moves';
import type { Performance, Stage } from './receipt';

/** A selected course or a shared set of encore routines. */
export type Booking = WorldId | 'air' | 'ground';
/** A weighted attachment consumed by the same skin binder as the pony. */
export type MeshArt = ConstructorParameters<typeof BoundSkin>[3];
/** Stage marks in milliseconds and pointers to the contact props on this timeline. */
export interface Direction {
  move: number;
  hit: number;
  kick: number;
  stage: Stage;
  from: number;
  end: number;
  weight: number;
  ink: number;
  source: number;
  target: number;
  cord?: number[];
  rear?: number;
  orbit?: number;
}
type Sheet = ConstructorParameters<typeof SkeletonPose>[0];
/** Spine timelines, their weighted costumes and the effects attached to each track. */
export type Score = Sheet & {
  slots: { name: string; bone: string }[];
  skins: { attachments: Record<string, Record<string, MeshArt>> }[];
  marks: Record<string, Direction>;
};

const books = new Map<Booking, Score>();
const company = new Map<
  number,
  { rig: SkeletonPose; cue: Direction; page: Booking; track: string }
>();

async function rehearse(page: Booking) {
  if (books.has(page)) return;
  const source: { default: Score } = await import(
    `../../../assets/source-art/special/rigs/${page}.json`
  );
  if (books.has(page)) return;
  const book = source.default;
  const rig = new SkeletonPose(book);
  books.set(page, book);
  for (const cue of Object.values(book.marks)) {
    company.set(cue.move, { rig, cue, page, track: voice(cue.move) });
  }
}

/** Load only the venue and its two shared encore sheets. */
export async function bookSpecial(world: WorldId) {
  await Promise.all([rehearse(world), rehearse('air'), rehearse('ground')]);
}

/** Look up a prepared score without initiating a load from the animation loop. */
export function scoreFor(page: Booking) {
  return books.get(page);
}

// Flight controls are physical left and right. The spring keeps its
// separate BUCK / BITE mapping right until the tick that releases it.
function vaultSide(s: GameState): Action | undefined {
  const vault = s.vault;
  if (!vault || vault.buckAt === vault.biteAt) return;
  return vault.buckAt > vault.biteAt ? 'primary' : 'secondary';
}

function sample(n: number, ms: number, side?: Action, body?: number) {
  const row = company.get(n);
  if (!row || ms < row.cue.from || ms >= row.cue.end) return;
  const t = (ms - row.cue.from) / 1000;
  return { row, t, ms, side, body };
}

function elapsed(s: GameState, cue: Performance) {
  const now = musicTime(s);
  return cue.wallAt !== undefined && now !== undefined
    ? now - cue.wallAt
    : (s.sceneTime ?? s.time) - cue.at;
}

/** Time since the final mark on the recorded clock. A quick entrance
 * skips part of the windup but still finishes on the same mark. */
export function afterPerformance(s: GameState) {
  const cue = s.special?.cue;
  if (!cue) return;
  const row = company.get(cue.move);
  return row && elapsed(s, cue) - row.cue.end / 1000;
}

/** Same time domain on the live stage, a replay seek and a movie export. */
export function performanceAt(s: GameState) {
  const trick = s.special;
  if (!trick || s.jumpMiss || s.wreck?.show?.stomp) return;
  if (trick.armedAt !== undefined && s.phase === 'compression')
    return sample(
      home(s.world, 'spring'),
      1000 * s.phaseTime - 480,
      vaultSide(s),
    );
  const cue = trick.cue;
  if (!cue) return;
  // Fast taps cut straight into the entrance pose, catching the same
  // first hit and follow-through in the recording at normal speed.
  const ms = elapsed(s, cue) * 1000;
  const at = cue.quick ? entrance(cue.move, ms) : ms;
  return sample(cue.move, at, trick.last ?? cue.side, cue.body);
}

function entrance(move: number, ms: number) {
  const hit = company.get(move)?.cue.hit;
  if (!hit || ms < 0 || ms >= hit) return ms;
  return ms + (hit - ms) * 0.58;
}

/** A moment in a specific act, including the steering input and controlled body. */
export type Sample = NonNullable<ReturnType<typeof performanceAt>>;

/** Two more joints on each prop rig animate the animal in reaction to it.
 * Never replace the kick, flap, rotation, or the bend of a planted knee. */
export function recoil(s: GameState, target: PonyPose) {
  buckle(s, target);
  const act = performanceAt(s);
  if (!act || act.row.cue.stage === 'ground') return;
  const { rig, track } = act.row;
  rig.local(track, act.t);
  const neck = rig.bone('ear');
  const body = rig.bone('buttercup');
  target.bodyAngle += body.angle * 0.38;
  target.headAngle += neck.angle;
  target.headX += body.dx;
  target.headY += body.dy;
  target.tailAngle -= neck.angle * 0.96;
  target.xScale *= body.sx;
  target.yScale *= body.sy;
  if (s.phase === 'flight')
    for (const [index, angle] of target.legs.entries()) {
      target.legs[index] = angle + (index < 2 ? -1 : 1) * (body.sy - 1) * 2.14;
    }
}

function buckle(s: GameState, target: PonyPose) {
  const flick = s.special?.flickAt;
  if (
    flick !== undefined &&
    (s.phase === 'approach' || s.phase === 'compression')
  ) {
    const t = ((s.sceneTime ?? s.time) - flick) / 0.26;
    if (t >= 0 && t < 1) {
      const snap = (1 - t) * Math.cos(t * 7.85);
      target.tailAngle -= 0.88 * snap;
      target.headAngle -= 0.3 * snap;
      target.headY -= 9 * snap;
      target.headX += 5 * snap;
    }
  }
}
