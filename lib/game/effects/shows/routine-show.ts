import { Graphics, type Texture } from 'pixi.js';
import { ActLayer } from '../act-layer';
import { descentProgress } from '../motion/descent';
import { smoothStep } from '../../weather/clock';
import { GEESE, judged, JURY_EXIT } from '../../acts/jury';
import { buildJudge, judgeCameo, seatJudge, type Judge } from './paddles';
import { JURY_ENTRANCE, juryLayout, type JuryShot } from './jury-seats';
import type { GameState } from '../../simulation';
import { TRICKS, routineJudges, type Routine } from '../../routine';
import { juryReaction } from '../motion/jury-motion';

/** The sampled jury response for one verdict age, as juryReaction reports it. */
type Reaction = ReturnType<typeof juryReaction>;

/** Spins the trick ribbons. `p` is flip progress in 0 to 1; only the first
 * `12 * density` arcs are shown, and none of them while motion is reduced. */
function paintArcs(
  arcs: Graphics[],
  tint: number,
  p: number,
  active: boolean,
  reduced: boolean,
  density: number,
) {
  const count = active && !reduced ? Math.ceil(12 * density) : 0;
  const lift = Math.sin(p * Math.PI);
  const alpha = Math.sin(Math.min(1, p) * Math.PI) * 0.65;
  for (let i = 0; i < arcs.length; i++) {
    const arc = arcs[i];
    if (!arc) continue;
    arc.visible = i < count;
    if (!arc.visible) continue;
    arc.tint = tint;
    arc.rotation = (i / 12) * Math.PI * 2 + p * Math.PI * 2;
    arc.scale.set(1 + lift * 0.28, 0.5 + lift * 0.4);
    arc.alpha = alpha;
  }
}

/** Throws the clean-landing sparks outward. `age` is seconds since the landing
 * and the burst is spent by 0.7s, which is also when the sparks fade out. */
function paintSparks(
  sparks: Graphics[],
  tint: number,
  age: number,
  celebrate: boolean,
  reduced: boolean,
  density: number,
) {
  const count = celebrate ? Math.ceil((reduced ? 4 : 12) * density) : 0;
  const radius = 45 + age * (reduced ? 20 : 110);
  const fade = Math.max(0, 1 - age / 0.7);
  const spin = reduced ? 0 : age * 3;
  for (let i = 0; i < sparks.length; i++) {
    const spark = sparks[i];
    if (!spark) continue;
    spark.visible = i < count;
    if (!spark.visible) continue;
    const a = i * 2.39996;
    spark.position.set(
      Math.cos(a) * radius,
      Math.sin(a) * radius * 0.6 - age * 25,
    );
    spark.rotation = a + spin;
    spark.scale.set(fade);
    spark.alpha = fade;
    spark.tint = tint;
  }
}

/** Recoils the two bystanders away from whichever goose is being eaten. */
function shockJudge(
  judge: Judge,
  index: number,
  reaction: Reaction,
  reduced: boolean,
) {
  const away = index < reaction.judge ? -1 : 1;
  judge.bird.rotation += reduced ? 0 : away * reaction.shock * 0.22;
  judge.paddle.rotation += reduced ? 0 : away * reaction.shock * 0.16;
}

/** Stretches the tongue from the paddle to the bird as `lick` runs 0 to 1. */
function paintTongue(
  judge: Judge,
  swallow: number,
  lick: number,
  gentle: boolean,
) {
  const px = judge.paddle.x,
    py = judge.paddle.y + judge.mouth.y + 10;
  const tx = judge.bird.x + 6,
    ty = judge.bird.y - 24 * (1 - swallow);
  const endX = px + (tx - px) * lick;
  const endY = py + (ty - py) * lick;
  judge.tongue
    .moveTo(px, py)
    .bezierCurveTo(px + 18, py + 15, endX - 18, endY + 10, endX, endY)
    .stroke({
      color: gentle ? 0xd990db : 0xe97078,
      width: 7,
      cap: 'round',
    });
}

/** Throws one crumb on a ballistic arc. `elapsed` is seconds since the belch
 * began and `k` is the crumb index, which staggers speed, spin and tint. */
function placeMorsel(
  part: Graphics,
  k: number,
  elapsed: number,
  belch: number,
  reduced: boolean,
  gentle: boolean,
) {
  const direction = k % 2 ? -1 : 1;
  part.position.set(
    10 + direction * elapsed * (reduced ? 22 : 36 + k * 11),
    -61 - elapsed * (reduced ? 10 : 90 + k * 12) + elapsed * elapsed * 160,
  );
  part.rotation = reduced ? k : direction * elapsed * 6 + k;
  part.scale.set(belch * (k === 4 ? 0.75 : 0.55));
  part.tint = gentle
    ? ([0xfbe286, 0xabedca, 0xfbc7f0][k % 3] ?? 0xfbe286)
    : 0xffffff;
}

/** Ejects the crumb spray. The visible count is settled once per frame because
 * it never varies with the crumb index, only with reduced motion and density. */
function paintBelch(
  judge: Judge,
  reaction: Reaction,
  verdictAge: number,
  reduced: boolean,
  density: number,
  gentle: boolean,
) {
  const elapsed = Math.max(0, verdictAge - 3.64);
  const shown = Math.ceil((reduced ? 2 : 5) * density);
  for (const [k, part] of judge.morsels.entries()) {
    part.visible = k < shown;
    placeMorsel(part, k, elapsed, reaction.belch, reduced, gentle);
  }
}

/** Runs the eating gag on the one goose the verdict picked. */
function feedJudge(
  judge: Judge,
  reaction: Reaction,
  verdictAge: number,
  reduced: boolean,
  density: number,
  gentle: boolean,
) {
  const { wake, lick, swallow, belch, chew, appetite } = reaction;
  judge.eyes.scale.set(wake);
  judge.eyes.alpha = wake;
  judge.mouth.scale.set(
    appetite * wake,
    wake * (1 - swallow * 0.8 + chew * 0.3),
  );
  judge.mouth.tint = gentle ? 0xffd7f0 : 0xffffff;
  // The paddle reaches down, pulls its owner up and keeps the grade readable.
  const reach = Math.max(0, Math.min(20, -47 - judge.paddle.y));
  judge.paddle.y += reduced ? 0 : Math.sin(swallow * Math.PI) * reach;
  judge.bird.x = swallow * (judge.paddle.x + 1);
  judge.bird.y = swallow * (judge.paddle.y + 22);
  judge.bird.alpha = reduced ? 1 - swallow : 1;
  judge.bird.scale.x *= Math.max(0, 1 - swallow);
  judge.bird.scale.y *=
    Math.max(0, 1 - swallow) *
    (1 + (reduced ? 0 : Math.sin(swallow * Math.PI) * 0.8));
  if (lick > 0 && swallow < 1) paintTongue(judge, swallow, lick, gentle);
  if (belch > 0)
    paintBelch(judge, reaction, verdictAge, reduced, density, gentle);
}

/** Clears last frame's mouth parts, then either eats this goose or recoils it.
 * The reset runs for every judge so a finished gag leaves nothing behind. */
function reactJudge(
  judge: Judge,
  index: number,
  reaction: Reaction,
  verdictAge: number,
  reduced: boolean,
  density: number,
  gentle: boolean,
) {
  const hungry = index === reaction.judge;
  judge.mouth.visible = judge.eyes.visible = hungry && reaction.wake > 0;
  judge.tongue.clear();
  for (const part of judge.morsels) part.visible = false;
  if (!hungry) {
    shockJudge(judge, index, reaction, reduced);
    return;
  }
  feedJudge(judge, reaction, verdictAge, reduced, density, gentle);
}

// Give Buttercup the first impact and the boot. Once the panel has left,
// only a fresh mark should bring a goose back.
function restJudges(wreck: GameState['wreck'], r: Routine, age: number) {
  const jury = r.jury;
  if (!wreck || !jury) return false;
  if (wreck.show?.stomp || age < JURY_ENTRANCE) return true;
  if (age < JURY_EXIT || !jury.cameo || r.verdictAt === null) return false;
  return jury.at[jury.cameo.seat] < r.verdictAt + JURY_EXIT;
}

/** A fixed ribbon/spark/jury rig sampled entirely from recorded routine state. */
export class RoutineShow {
  readonly behind = new ActLayer({ label: 'skating-ribbons' });
  readonly front = new ActLayer({ label: 'skating-jury' });
  private arcs: Graphics[] = [];
  private sparks: Graphics[] = [];
  private judges: Judge[] = [];
  constructor(art: Record<string, Texture>) {
    for (let i = 0; i < 12; i++) {
      const g = new Graphics()
        .arc(0, 0, 82, -0.14, 0.14)
        .stroke({ color: 0xffffff, width: 5, cap: 'round' });
      this.arcs.push(g);
      this.behind.addChild(g);
    }
    for (let i = 0; i < 12; i++) {
      const g = new Graphics().star(0, 0, 4, 7, 2).fill(0xffffff);
      this.sparks.push(g);
      this.behind.addChild(g);
    }
    for (const goose of GEESE) {
      const judge = buildJudge(art, goose);
      this.judges.push(judge);
      this.front.addChild(judge.view);
    }
    this.reset();
  }
  private trail(
    r: Routine,
    s: GameState,
    time: number,
    reduced: boolean,
    density: number,
  ) {
    const active = r.active;
    const latest = r.elements[r.elements.length - 1];
    const age = latest ? time - latest.at : 10;
    const celebrate = latest?.clean && age >= 0 && age < 0.7;
    const origin = active ? s : latest;
    const kind = active?.trick ?? latest?.trick;
    if (!origin || !kind || ((!active || reduced) && !celebrate))
      return this.behind.park();
    this.behind.show();
    const tint = TRICKS[kind].color;
    this.behind.position.set(origin.x, origin.y - 48);
    const p = active ? s.flipProgress : Math.min(1, age / 0.7);
    paintArcs(this.arcs, tint, p, !!active, reduced, density);
    paintSparks(this.sparks, tint, age, !!celebrate, reduced, density);
  }
  update(s: GameState, time: number, frame: JuryShot) {
    const r = s.routine;
    if (!r || s.phase === 'title') return this.reset();
    this.trail(r, s, time, frame.reduced, frame.budget.density);
    if (!this.panel(s.wreck, r, time, frame)) return this.front.park();
    this.front.show();
    this.front.position.copyFrom(frame.world);
    this.front.scale.set(frame.zoom);
    // The solo juror skates back the way it came. The later panel
    // and its crash-time cameos still follow their own marks.
    const exit = smoothStep(0.51, 0.92, descentProgress(s));
    if (exit === 1) return this.front.park();
    this.front.alpha = frame.reduced ? 1 - exit : 1;
    if (!frame.reduced) this.front.x += Math.min(160, frame.w * 0.31) * exit;
  }
  private panel(
    wreck: GameState['wreck'],
    r: Routine,
    time: number,
    frame: JuryShot,
  ) {
    const age = r.verdictAt === null ? -1 : time - r.verdictAt;
    if (restJudges(wreck, r, age)) return false;
    if (!judged(r) || !wreck || age < 0.45 || age >= JURY_EXIT)
      return !!r.jury && judgeCameo(this.judges, r.jury, time, frame, !!wreck);
    const { reduced, gentle, budget } = frame;
    const scores = routineJudges(r);
    const reaction = juryReaction(r, age);
    const layout = juryLayout(wreck.focusX, frame, age, !!r.jury);
    for (const judge of this.judges) {
      const i = judge.goose.seat;
      seatJudge(judge, scores[i], age, time, reduced, layout, r.jury);
      reactJudge(judge, i, reaction, age, reduced, budget.density, gentle);
      if (judge.plumage.visible) judge.plumage.follow(judge.bird);
    }
    return true;
  }
  restoreGraphics() {
    for (const judge of this.judges) {
      judge.grade.unload();
      judge.taste.unload();
    }
  }
  reset() {
    this.behind.park();
    this.front.park();
  }
}
