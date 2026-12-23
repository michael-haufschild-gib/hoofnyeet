import type { Blow, Rupture } from './coat';
import { aftermathOf } from './consequences';
import type { GameState } from '../../game-state';
import type { CrashShow } from '../../catalogue/crash-show';
import type { CarnageCue } from '../../catalogue/escalation';
import { CATASTROPHES } from '../../catalogue/catastrophes';
import type { CarnageLog } from '../log';
import { SCALE, type CrashStage } from '../stage';
import { ruptureKind } from './butchery';
import { actCut, hitCut } from './cuts';
import { ruptureSound } from './rupture-sound';
import type { Cutaway } from './atlas';

// A blast can also hurl fragments through the hide. The flash
// scorches either kind of wound, including one already cut open.
const blast: readonly Cutaway[] = [
  'cinder',
  'grill',
  'glaze',
  'flay',
  'dice',
  'fringe',
];
const uppercut: readonly Cutaway[] = [
  'hole',
  'bulge',
  'knot',
  'spin',
  'stack',
  'bite',
];

function pressure(
  cue: CarnageCue,
  stage: CrashStage,
  s: GameState,
): Blow | undefined {
  const { contact, bodyId, propId, at } = cue;
  if (!contact || contact.boot) return;
  // Detached bones still make a mess. They can't tear a different leg off.
  if (
    !contact.rig &&
    bodyId !== stage.head.handle &&
    bodyId !== stage.focus.handle
  )
    return;
  const prop = propId !== undefined && stage.pieces.get(propId);
  const spec = CATASTROPHES[s.world][s.disaster % 4];
  const part = prop ? prop.part : undefined;
  const mechanism =
    prop && spec && (prop.body.isKinematic() || part === spec.trap)
      ? spec.mechanism
      : undefined;
  const power =
    contact.speed +
    Math.min(8, Math.abs(contact.slide) * 0.33) +
    (mechanism ? 11 : 0);
  return {
    id: hitCut(cue, part, mechanism),
    at,
    power,
    nx: contact.nx,
    ny: contact.ny,
  };
}

function scorch(cue: CarnageCue, stage: CrashStage): Blow | undefined {
  if (cue.kind !== 'ignite' && cue.kind !== 'nuclear') return;
  // A little jet exhaust isn't an explosion. Use the same hit radius
  // as the hot shrapnel to keep a passing bomb from cooking the pony.
  if ((cue.bodyId !== undefined || cue.power < 1.4) && cue.kind !== 'nuclear')
    return;
  const p = stage.focus.translation();
  const x = cue.x - stage.origin - p.x * SCALE,
    y = cue.y - p.y * SCALE;
  const r = Math.hypot(x, y);
  if (r >= 190) return;
  return {
    id: blast[(cue.seed >>> 0) % blast.length] ?? 'cinder',
    at: cue.at,
    power: 42 - 0.128 * r,
    nx: x / Math.max(r, 1),
    ny: r < 1 ? 1 : y / r,
  };
}

function opening(s: GameState, now: number): Rupture {
  const kind = ruptureKind(s.bill?.wipeout);
  const leg = (((s.seed >>> 7) + kind + s.disaster) & 2) + 1;
  return { kind, leg, at: now, opened: now, level: 1, bites: 0 };
}

// Later cuts can remove more material. They never grow it back.
// Fire also travels along a seam without turning every cut into a steak.
type Transition = Partial<Record<Cutaway, Cutaway>>;
const nextCut: Partial<Record<Cutaway, Transition>> = {
  rasp: { rasp: 'peel', flay: 'flay', peel: 'peel' },
  peel: { peel: 'flay', fringe: 'flay', flay: 'flay' },
  staple: { slice: 'slice', hole: 'hole' },
  bulge: { hole: 'hole', bite: 'hole' },
  pleat: { stack: 'stack' },
  slice: { dice: 'dice', gears: 'dice' },
  glaze: { cinder: 'grill' },
};
const trickCut: Partial<Record<number, Cutaway>> = {
  55: 'bulge',
  56: 'flay',
  57: 'fringe',
  58: 'hole',
  59: 'spin',
  60: 'gears',
};

const knock = (id: Cutaway, at: number, power: number, nx: number): Blow => ({
  id,
  at,
  power,
  nx,
  ny: 0,
});

/** Retain the strongest real impact between readable beats. Injuries
 * follow the solver, never frame rate, image timing or score. */
export class Ruptures {
  current?: Rupture;
  private best?: Blow;
  private latest = -1;
  private charred?: number;
  private previous?: CarnageCue[];
  private gesture?: GameState['special'];
  private threshold = 0;

  private offer(blow: Blow | undefined) {
    if (!blow || blow.power < 3.2) return;
    this.latest = blow.at;
    if (!this.best || blow.power >= this.best.power) this.best = blow;
  }

  private movements(
    now: number,
    s: GameState,
    focus: number,
    log: CarnageLog,
    hand: CrashShow['antics'],
  ) {
    const list = log.sketches;
    const scene = list?.[list.length - 1];
    if (scene?.at === now && scene.sockets.includes(focus)) {
      const id = actCut(scene);
      if (id) this.offer(knock(id, now, 26, scene.facing));
    }

    if (hand && now - hand.gloveAt < 0.009) {
      const index = ((s.seed >>> 14) + hand.punches) % uppercut.length;
      this.offer(knock(uppercut[index] ?? 'hole', now, 18, -1));
    }
    if (hand && now - hand.devilAt < 0.009)
      this.offer(knock('bulge', now, 16, 1));
  }
  private trick(s: GameState, now: number) {
    const special = s.special;
    if (special === this.gesture) return;
    this.gesture = special;
    const cue = special?.cue;
    if (cue?.stage !== 'ground' || s.time - cue.at > 0.009) return;
    const trick = trickCut[cue.move];
    if (trick) this.offer(knock(trick, now, 20, Math.sign(cue.dx)));
  }

  private contacts(s: GameState, stage: CrashStage, log: CarnageLog) {
    const now = stage.elapsed;
    if (this.previous === log.carnage) return;
    this.previous = log.carnage;
    for (let i = log.carnage.length - 1; i >= 0; i--) {
      const cue = log.carnage[i];
      if (!cue || cue.at < now - 0.00001) break;
      const fire = scorch(cue, stage);
      if (fire && (this.charred === undefined || now - this.charred > 0.82))
        this.charred = now;
      this.offer(fire ?? pressure(cue, stage, s));
    }
  }

  step(s: GameState, stage: CrashStage, log: CarnageLog, show: CrashShow) {
    const now = stage.elapsed;
    if (show.stomp) return;
    this.contacts(s, stage, log);
    this.movements(now, s, stage.focus.handle, log, show.antics);
    this.trick(s, now);
    if (!log.spill) return;
    let r = this.current;
    if (!r) {
      this.current = opening(s, now);
      return;
    }
    if (r.cooked !== this.charred && this.charred !== undefined)
      r = this.current = { ...r, cooked: this.charred };
    const force = log.trauma + log.crush + 2 * (show.antics?.punches ?? 0);
    const hit = this.best;
    if (r.level === 1) return this.emerge(s, log, r, force, now);
    if (!hit) return;
    if (r.level === 2) return this.split(hit, r, force, now);
    this.aggravate(hit, r, force, now, s.seed);
  }

  private emerge(
    s: GameState,
    log: CarnageLog,
    r: Rupture,
    force: number,
    now: number,
  ) {
    const age = now - r.at;
    // A single fast impact can spend most of the run's energy on
    // the first blow. Let that bruise open even on an empty road.
    const heavy = force >= 4 && (this.best?.power ?? 0) >= 19;
    if (age < 0.49 || (force < 6 && !heavy && !this.charred)) return;
    if (now - this.latest >= 0.24 && (age < 0.79 || !this.best)) return;
    this.current = { ...r, level: 2, at: now, emerged: now };
    ruptureSound(s, log, now, r.kind, 2);
  }
  private split(hit: Blow, r: Rupture, force: number, now: number) {
    const age = now - r.at;
    if (age < 0.78 || (force < 13 + (r.kind % 3) * 3 && !r.cooked)) return;
    if (now - this.latest >= 0.24 && (age < 1.15 || hit.power < 11)) return;
    this.threshold = force;
    this.best = undefined;
    this.current = {
      ...r,
      level: 3,
      at: now,
      bites: 1,
      cut: { ...hit, at: now },
    };
  }
  private aggravate(
    hit: Blow,
    r: Rupture,
    force: number,
    now: number,
    seed: number,
  ) {
    const age = now - r.at;
    if (
      now - this.latest >= 0.24 ||
      age < 1.08 + 0.22 * (r.bites - 1) ||
      !r.cut ||
      r.severed !== undefined
    )
      return;
    if (force - this.threshold < 6 && hit.power < 12) return;
    if (unzip(seed, now, r, hit)) {
      this.current = { ...r, severed: now, jolt: { ...hit, at: now } };
      return;
    }
    const id = nextCut[r.cut.id]?.[hit.id] ?? r.cut.id;
    this.best = undefined;
    this.threshold = force;
    if (r.bites >= 5 && id === r.cut.id && stale(now, hit)) return;
    const jolt = { ...hit, at: now };
    this.current = {
      ...r,
      at: now,
      ...aftermathOf(r, id, now, hit.power >= 11 && now - hit.at <= 0.25),
      jolt,
      cut: id === r.cut.id ? r.cut : { ...jolt, id },
    };
  }
}

// Only a late, serious collision can finish the last sinew.
// The other seven tickets keep the deformed body through the stomp.
function unzip(seed: number, now: number, r: Rupture, hit: Blow) {
  return (
    now >= 9.9 &&
    r.bites >= 3 &&
    hit.power >= 16 &&
    now - hit.at < 0.15 &&
    Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 29 === 0
  );
}

function stale(now: number, hit: Blow) {
  return now - hit.at > 0.12 || hit.power < 13;
}
