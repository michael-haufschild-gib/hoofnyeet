import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { GEESE, type Verdict } from '../../acts/jury';
import { GROUND_Y } from '../../art/geometry';
import { INK } from '../../crew/ink';
import { judgePerch } from '../../crew/sightlines';
import { entranceTravel } from '../entrance-travel';
import { ease } from '../motion/easing';

type Juror = (typeof GEESE)[number];

/** Seconds of uninterrupted impact before live verdicts appear. */
export const JURY_ENTRANCE = 0.9;
/** Seconds after touchdown when a new grade may call back a solo goose. */
export const JURY_EXIT = 4.7;

/** Logical viewport with reserved score and caption space. */
export interface JuryShot {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
  hudInset: number;
  captionInset: number;
  cameraX: number;
  gentle: boolean;
  reduced: boolean;
  budget: { density: number };
}

/** One goose on the panel: its container, the bird sprite, the score paddle and
 * the separately animated mouth parts the eating gag drives. */
export interface Judge {
  art: Record<string, Texture>;
  goose: Juror;
  taste: Text;
  skates: Graphics;
  shown: number;
  view: Container;
  bird: Sprite;
  paddle: Container;
  grade: Text;
  mouth: Graphics;
  eyes: Graphics;
  tongue: Graphics;
  morsels: Graphics[];
}

/**
 * Where the panel sits this frame. `scale` is the card size relative to the viewport,
 * `juryLeft` and `feet` anchor the first bird in world space. Both `arrival`
 * and `exit` are zero while the panel is seated and one at its furthest.
 */
interface JuryLayout {
  scale: number;
  juryLeft: number;
  feet: number;
  stride: number;
  drop: number;
  tuck: number;
  travel: number;
  arrival: number;
  exit: number;
}

/** The toothed grin, drawn once and shown only while a goose is chewing. */
function judgeMouth(): Graphics {
  const mouth = new Graphics({ label: 'juror-mouth' })
    .ellipse(0, 8, 26, 19)
    .fill(0x462138)
    .stroke({ color: 0x395843, width: 2 });
  for (let tooth = 0; tooth < 6; tooth++) {
    const x = -21 + tooth * 8;
    mouth.poly([x, -6, x + 3, 4, x + 6, -6]).fill(0xfff2cf);
    mouth.poly([x, 21, x + 3, 12, x + 6, 21]).fill(0xfff2cf);
  }
  return mouth;
}

/** The raised brows and pupils that appear with the grin. */
function judgeEyes(): Graphics {
  const eyes = new Graphics()
    .moveTo(-19, -25)
    .quadraticCurveTo(-29, -39, -19, -44)
    .moveTo(19, -25)
    .quadraticCurveTo(29, -39, 19, -44)
    .stroke({ color: 0x395843, width: 3 });
  for (const x of [-19, 19])
    eyes
      .circle(x, -43, 8)
      .fill(0xfff7dd)
      .stroke({ color: 0x395843, width: 2 })
      .circle(x + 1, -40, 3)
      .fill(0x395843);
  return eyes;
}

/**
 * Assembles one panel rig. The seat (0 to 2) picks the card colour and mirrors
 * the third goose. Children are added in painting order: morsels first so a
 * belched crumb passes behind the bird, then skates, bird, tongue, paddle and name.
 */
export function buildJudge(art: Record<string, Texture>, goose: Juror): Judge {
  const index = goose.seat;
  const view = new Container({ label: `goose-judge-${index}` });
  const bird = new Sprite({ label: 'juror', anchor: { x: 0.5, y: 1 } });
  const paddle = new Container();
  const skates = new Graphics()
    .roundRect(-20, -4, 40, 5, 2)
    .fill(0x705146)
    .circle(-13, 1, 5)
    .circle(13, 1, 5)
    .fill(0x3c564a);
  const stick = new Graphics().roundRect(-2, 0, 4, 24, 2).fill(0x705146);
  const card = new Graphics()
    .roundRect(-29, -32, 58, 39, 7)
    .fill(goose.color)
    .stroke({ color: INK.plum, width: 3 })
    .roundRect(-25, -28, 50, 5, 3)
    .fill({ color: INK.cream, alpha: 0.53 });
  const grade = new Text({
    label: 'juror-grade',
    text: '?',
    style: { fontFamily: 'Lilita One', fontSize: 25, fill: INK.plum },
  });
  grade.anchor.set(0.5);
  grade.y = -12;
  const taste = new Text({
    label: 'juror-taste',
    text: goose.taste.toUpperCase(),
    anchor: 0.5,
    style: {
      fontFamily: 'Lilita One',
      fontSize: 16,
      fill: INK.cream,
      stroke: { color: INK.plum, width: 4, join: 'round' },
    },
  });
  const mouth = judgeMouth();
  const eyes = judgeEyes();
  const tongue = new Graphics();
  const morsels = Array.from({ length: 5 }, (_, k) => {
    const part = new Graphics()
      .roundRect(-7, -2, 14, 4, 2)
      .circle(-7, -2, 3)
      .circle(-7, 2, 3)
      .circle(7, -2, 3)
      .circle(7, 2, 3)
      .fill(k % 2 ? 0xfff2cf : 0xe97078)
      .stroke({ color: 0x68434b, width: 1 });
    view.addChild(part);
    return part;
  });
  paddle.addChild(stick, card, mouth, eyes, grade);
  view.addChild(skates, bird, tongue, paddle, taste);
  return {
    view,
    bird,
    art,
    goose,
    taste,
    skates,
    shown: -1,
    paddle,
    grade,
    mouth,
    eyes,
    tongue,
    morsels,
  };
}

// The beaks, grade, name and rising eyes occupy 166 units from brows
// to skates. Keep that whole performance beside the wreck as it rolls.
function stands(r: JuryShot, age: number): JuryLayout {
  const stack = r.h >= r.w;
  const free = Math.max(1, r.h - r.hudInset - r.captionInset - 8);
  const rows = stack ? GEESE.length : 1;
  // On short portrait screens, lower the paddle toward the beak instead of
  // shrinking the number and its name below a readable size.
  const tuck = stack ? Math.max(0, Math.min(30, 166 - free / (rows * 0.6))) : 0;
  const pitch = 166 - tuck;
  const unit = Math.min(1.36, r.w / (stack ? 435 : 765), free / (pitch * rows));
  const scale = unit / r.zoom;
  const stride = stack ? 0 : 76;
  const edge = stack ? 2 : 8;
  const x = r.w - edge - (48 + 2 * stride) * unit;
  const y =
    r.hudInset + 4 + (free - pitch * rows * unit) / 2 + (pitch - 22) * unit;
  return {
    scale,
    juryLeft: (x - r.world.x) / r.zoom,
    feet: (y - r.world.y) / r.zoom,
    stride: stride * scale,
    drop: stack ? pitch * scale : 0,
    tuck,
    travel: r.reduced ? 0 : (edge + 1) * scale,
    arrival: 1 - ease((age - JURY_ENTRANCE) / 0.42),
    exit: ease((age - 4.04) / 0.49),
  };
}

/** Keep the live panel beside Buttercup. Older replays keep their original
 * ground approach around the wreck at `focusX`. */
export function juryLayout(
  focusX: number,
  frame: JuryShot,
  verdictAge: number,
  live: boolean,
): JuryLayout {
  if (live) return stands(frame, verdictAge);
  const worldWidth = frame.w / frame.zoom;
  const cameraX = frame.cameraX;
  const arrival = Math.max(0, 1 - (verdictAge - 0.45) / 1.1);
  const exit = Math.max(0, (verdictAge - 3.9) / 0.8);
  const scale = Math.min(
    1.36,
    worldWidth / 410,
    Math.max(0.85, 0.9 / frame.zoom),
  );
  const margin = 46 * scale + 9;
  const juryLeft = Math.max(
    cameraX - worldWidth / 2 + margin,
    Math.min(
      focusX - 140 * scale,
      cameraX + worldWidth / 2 - margin - 152 * scale,
    ),
  );
  const travel = entranceTravel(
    juryLeft,
    1,
    {
      left: cameraX - worldWidth / 2,
      right: cameraX + worldWidth / 2,
    },
    1900,
    margin,
  );
  return {
    scale,
    juryLeft,
    travel,
    arrival,
    exit,
    feet: GROUND_Y - 5 * scale,
    stride: 76 * scale,
    drop: 0,
    tuck: 0,
  };
}

function showGrade(j: Judge, score: number) {
  if (j.shown === score) return;
  j.shown = score;
  j.grade.text = score < 0 ? '?' : score.toFixed(1);
}

function cheer(
  j: Judge,
  age: number,
  reduced: boolean,
  side: number,
  width = 61,
) {
  const { bird, art, goose, shown } = j;
  const ecstatic = age < 0.57 || shown >= 6;
  bird.texture =
    art[ecstatic ? goose.delight : goose.face] ?? art.goose ?? Texture.EMPTY;
  const pulse = reduced ? 0 : Math.sin(Math.PI * ease(age / 0.41));
  const size = width / bird.texture.width;
  bird.alpha = 1;
  bird.scale.set(side * size * (1 - pulse * 0.09), size * (1 + pulse * 0.22));
  return pulse;
}

/** The same bird and paddle peek out over the edge on a new grade.
 * Keep clear of waiting passengers in flight. After impact, raise the sign
 * overhead to leave room for Buttercup's head as she tumbles. */
export function judgeCameo(
  judges: Judge[],
  jury: Verdict,
  time: number,
  r: JuryShot,
  landed: boolean,
) {
  const lead = jury.cameo;
  if (!lead) return false;
  const age = time - jury.at[lead.seat];
  if (age < 0 || age >= 1.19) return false;
  const j = judges[lead.seat];
  if (!j) return false;
  for (const item of judges) item.view.visible = j === item;
  const { view, paddle, bird } = j;
  const { scale, feet } = judgePerch(r.w, r.h);
  const fit = Math.max(1, r.h - r.hudInset - r.captionInset - 12) / 150;
  const size = Math.min(scale, r.w / 508, landed ? fit : scale);
  const x = r.w - 39 * size - 6;
  const y = r.hudInset + (landed ? 128 * size + 7 : feet);
  view.position.set((x - r.world.x) / r.zoom, (y - r.world.y) / r.zoom);
  view.scale.set(size / r.zoom);
  view.alpha = 1 - ease((age - 0.88) / 0.31);
  view.rotation = 0;
  showGrade(j, jury.marks[lead.seat]);
  const pulse = cheer(j, age, r.reduced, -1);
  bird.position.set(0, 0);
  bird.rotation = 0.12 + 0.06 * pulse;
  paddle.rotation = -0.12 + 0.13 * pulse;
  j.taste.visible = true;
  if (landed) {
    paddle.position.set(0, -85 - pulse * 7);
    j.taste.position.set(0, 7);
    j.taste.rotation = 0;
  } else {
    paddle.position.set(-48, -37 - pulse * 7);
    j.taste.position.set(paddle.x + 2, paddle.y + 13);
    j.taste.rotation = paddle.rotation;
  }
  j.tongue.visible =
    j.skates.visible =
    j.mouth.visible =
    j.eyes.visible =
      false;
  for (const part of j.morsels) part.visible = false;
  return true;
}

function skate(
  { view, goose }: Judge,
  layout: JuryLayout,
  time: number,
  reduced: boolean,
  live: boolean,
) {
  const { scale, juryLeft, arrival, exit, travel } = layout;
  const i = goose.seat;
  view.visible = true;
  view.alpha = live ? 1 - arrival - exit : 1;
  view.scale.set(scale);
  view.position.set(
    juryLeft + i * layout.stride + (arrival * arrival + exit * exit) * travel,
    layout.feet + i * layout.drop,
  );
  view.rotation =
    reduced || live ? 0 : Math.sin(time * 19 + i) * arrival * 0.08;
}

/** Present each live mark upright and bounce the matching goose. Archived
 * panels still wait to turn their numbers up. */
export function seatJudge(
  judge: Judge,
  score: number,
  age: number,
  time: number,
  reduced: boolean,
  layout: JuryLayout,
  jury?: Verdict,
) {
  const { paddle, bird, goose } = judge;
  const i = goose.seat;
  skate(judge, layout, time, reduced, !!jury);
  const raise = jury
    ? 1
    : Math.min(1, Math.max(0, (age - 1.25 - i * 0.14) / 0.3));
  showGrade(judge, raise > 0.65 ? score : -1);
  const since = jury ? time - jury.at[i] : age - 1.7;
  const lift = 9 - 0.3 * layout.tuck;
  const pulse = cheer(
    judge,
    since,
    reduced,
    i === 2 ? -1 : 1,
    61 - 0.4 * layout.tuck,
  );
  bird.position.set(0, -lift * pulse);
  bird.rotation = reduced ? 0 : Math.sin(time * 6 + i) * 0.087;
  paddle.position.set(
    lift,
    -30 - raise * 58 - (jury ? 4 : 17) * pulse + layout.tuck,
  );
  paddle.rotation = reduced ? 0 : (1 - raise) * 0.85 + Math.sin(i * 2) * 0.08;
  judge.taste.visible = !!jury;
  judge.mouth.y = jury ? 20 : 0;
  judge.taste.position.set(0, 7);
  judge.taste.rotation = 0;
  judge.skates.visible = judge.tongue.visible = true;
}
