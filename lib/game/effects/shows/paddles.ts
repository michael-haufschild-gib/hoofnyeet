import { Audience } from '../../art/spine/audience';
import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { GEESE, soloAt, type Verdict } from '../../acts/jury';
import { INK } from '../../crew/ink';
import { judgePerch } from '../../crew/sightlines';
import { ease } from '../motion/easing';
import { leave } from '../motion/exit';
import type { JuryLayout, JuryShot } from './jury-seats';

type Juror = (typeof GEESE)[number];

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
  plumage: Audience;
  paddle: Container;
  grade: Text;
  mouth: Graphics;
  eyes: Graphics;
  tongue: Graphics;
  morsels: Graphics[];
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
  const plumage = new Audience('bird');
  plumage.pivot.y = 0.5;
  view.addChild(skates, bird, plumage, tongue, paddle, taste);
  return {
    view,
    bird,
    plumage,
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
  const lead = soloAt(jury, time);
  if (!lead) return false;
  const age = time - Math.max(lead.since, jury.at[lead.seat]);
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
  const stay = 1 - ease((age - 0.88) / 0.31);
  leave(view, size / r.zoom, stay);
  view.rotation = 0;
  showGrade(j, jury.marks[lead.seat]);
  const pulse = cheer(j, age, r.reduced, -1);
  bird.position.set(0, 0);
  bird.rotation = 0.12 + 0.06 * pulse;
  j.plumage.verdict(bird, time, age, r.reduced);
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
  const stay = live && reduced ? 1 - arrival - exit : 1;
  leave(view, scale, stay);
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
  judge.plumage.verdict(bird, time + i * 0.19, since, reduced);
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
