import { impactWeight, type ContactLoad } from '../catalogue/escalation';
import type { CarnageLog } from './log';
import { SCALE, type CrashStage, type Piece } from './stage';

interface Surface {
  x: number;
  y: number;
  nx: number;
  ny: number;
}

interface Hit extends Surface {
  victim: Piece;
  prop?: Piece;
  load: ContactLoad;
  priority: number;
}

// A drum can move as fast as a ten-ton baler. Give the featherweight
// the fraction of the collision energy it can put into this body.
function transfer(a: Piece, b: Piece) {
  if (!b.body.isDynamic()) return 1;
  const m = b.body.mass();
  return Math.sqrt(Math.min(1, (2 * m) / Math.max(0.01, m + a.body.mass())));
}

function struck(stage: CrashStage, a: Piece, b: Piece) {
  let surface: Surface | undefined;
  stage.world.contactPair(a.body.collider(0), b.body.collider(0), (m, flip) => {
    if (!m.numSolverContacts()) return;
    const p = m.solverContactPoint(0);
    if (!p) return;
    const n = m.normal();
    surface = {
      x: p.x * SCALE,
      y: p.y * SCALE,
      nx: flip ? -n.x : n.x,
      ny: flip ? -n.y : n.y,
    };
  });
  return surface;
}

const still = { x: 0, y: 0 };

// Grade the approach into the surface, independently of the skid along
// it. Throwing a horse at the floor and scraping it sideways have opposite
// signatures even if the speedometer shows the same number.
function load(
  hit: Surface,
  a: Piece,
  b?: Piece,
  fall?: number,
): ContactLoad | undefined {
  const { nx, ny } = hit;
  const from = a.arrival ?? still;
  const into = b?.arrival ?? still;
  const vx = from.x - into.x;
  const vy = fall ?? from.y - into.y;
  const closing = nx * vx + ny * vy;
  if (closing < -0.35) return;
  const slide = ny * vx - nx * vy;
  const speed = Math.max(0, closing) * (b ? transfer(a, b) : 1);
  if (speed < 2.4 && Math.abs(slide) < 6) return;
  return {
    nx,
    ny,
    speed,
    slide,
    grade: gradeFor(speed),
    rig: fall === undefined ? undefined : true,
  };
}

function gradeFor(speed: number) {
  return speed >= 22 ? 3 : speed >= 8.5 ? 2 : 1;
}

// Drive comic injury by energy lost into the surface, never distance slid.
// The trampoline fall has its own smaller speed range. Keep ordinary
// bruising, the score and archived contact grades independent.
function crush(load: ContactLoad) {
  if (load.rig) return 2 * (impactWeight(load) - load.grade);
  const speed = Math.max(0, load.speed - 4);
  return Math.min(32, Math.round((speed * speed) / 22));
}

function pressure(hit: ContactLoad) {
  const { speed, slide } = hit;
  return Math.min(
    2.55,
    0.34 + Math.min(0.16, Math.abs(slide) * 0.006) + speed * 0.061,
  );
}

// Bake into the face that took the blow. A replay can skip the hit
// altogether and still put the stain on a tumbling bale, not in the air.
function stain(h: Hit) {
  const prop = h.prop;
  if (!prop || prop.horse || h.load.grade < 2) return;
  const center = prop.body.translation();
  const dx = h.x - center.x * SCALE;
  const dy = h.y - center.y * SCALE;
  const angle = prop.body.rotation();
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const edge = (value: number) => Math.max(-0.32, Math.min(0.32, value));
  h.load.stain = {
    u: edge((dx * cos + dy * sin) / prop.w),
    v: edge((dy * cos - dx * sin) / prop.h),
    size: h.load.grade === 3 ? 0.76 : 0.47,
  };
}

/** Select the strongest readable contact of a solver tick. An abandoned
 * hoof two fields back cannot drown out a head-on hit or spray the lens. */
export class ContactPass {
  private next?: Hit;
  private landing?: Hit;
  private lastAt = -1;
  private lastGrade = 0;
  private glassAt = -3;
  private soundAt = -1;
  private readonly stage: CrashStage;
  private readonly fall: number;
  constructor(stage: CrashStage, fall: number) {
    this.stage = stage;
    this.fall = fall;
  }

  observe(a?: Piece, b?: Piece) {
    if (this.stage.elapsed - this.lastAt < 0.077) return;
    if (a?.horse || a?.body === this.stage.focus) this.offer(a, b);
    else if (b?.horse || b?.body === this.stage.focus) this.offer(b, a);
  }

  private read(victim: Piece, prop?: Piece) {
    const { elapsed, focus, head } = this.stage;
    const hero = victim.body === focus || victim.body === head;
    const at = victim.body.translation();
    if (!hero && Math.abs(at.x - focus.translation().x) > 5.5) return;
    const hit = prop
      ? struck(this.stage, victim, prop)
      : { x: at.x * SCALE, y: 0, nx: 0, ny: 1 };
    if (!hit) return;
    // Rapier caps entry at 12 m/s for joint stability. Recover the real
    // incoming vertical velocity for the first landing only.
    const first = !prop && elapsed < 0.08 && this.lastAt < 0;
    const force = load(hit, victim, prop, first ? this.fall : undefined);
    if (!force) return;
    return {
      ...hit,
      victim,
      prop,
      load: force,
      priority: force.speed + (hero ? 9 : 0),
    };
  }

  private offer(victim: Piece, prop?: Piece) {
    const hit = this.read(victim, prop);
    if (!hit) return;
    if (
      hit.load.grade <= this.lastGrade &&
      this.stage.elapsed - this.lastAt < 0.245
    )
      return;
    if (hit.load.rig) this.landing ??= hit;
    if (!this.next || hit.priority > this.next.priority) this.next = hit;
  }

  // A direct head shot and the first full-body collision do twice the
  // damage of a blow through the neck. A hoof miles behind does none.
  private trauma(victim: Piece, load: ContactLoad) {
    if (load.rig || victim.body === this.stage.head) return 2 * load.grade;
    return victim.body === this.stage.focus ? load.grade : 0;
  }

  // The first hoof carries the whole pony. Match its fall against the
  // winning blow without letting the head's bonus amplify a speck of jam.
  private takeHit() {
    const { next, landing } = this;
    if (!next) return;
    this.landing = this.next = undefined;
    return landing && landing.load.speed > next.load.speed ? landing : next;
  }

  private harm(log: CarnageLog, victim: Piece, load: ContactLoad) {
    const damage = this.trauma(victim, load);
    log.trauma += damage;
    if (this.stage.rolling && damage) log.crush += crush(load);
    if (victim.horse)
      victim.injury = Math.min(3, (victim.injury ?? 0) + load.grade);
  }

  flush(log: CarnageLog) {
    const pick = this.takeHit();
    if (!pick) return;
    const { victim, prop, load, x, y } = pick;
    const now = this.stage.elapsed;
    this.lastAt = now;
    this.lastGrade = load.grade;
    this.harm(log, victim, load);
    const cue = log.gore(
      'impact',
      x,
      y,
      pressure(load),
      victim.body.handle,
      prop?.body.handle,
    );
    cue.contact = load;
    stain(pick);
    if (load.grade === 3) {
      if (now - this.glassAt < 2.42) return;
      load.glass = true;
      this.glassAt = this.soundAt = now;
      log.cueSound(cue, 'gut-bomb', 0.06);
    } else if (now - this.soundAt >= 0.38) {
      this.soundAt = now;
      log.cueSound(cue, load.grade === 1 ? 'hide-scrape' : 'meat-slap');
    }
  }
}
