import { Container, Graphics } from 'pixi.js';
import { GOLD_QUALITY, launchPercent } from '../../catalogue/encores/runway';
import { INK, inkTitle } from '../../crew/ink';
import { TRACK, type GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';

const screams = {
  leap: [
    ['KISS MY', 'ASS!'],
    ['MOUTH', 'TO MOUTH!'],
    ['OPEN', 'WIDE!'],
    ['GET', 'FLOSSED!'],
    ['TEETH', 'FIRST!'],
  ],
  mixed: [
    ['MOLAR', 'FUCKER!'],
    ['DENTAL', 'FRAUD!'],
    ['KICK IN', 'THE GUMS!'],
    ['BITE THE', 'BOOT!'],
    ['ROOT', 'CANAL!'],
  ],
  bucks: [
    ['BUCK', 'ME!'],
    ['ASS', 'BLAST!'],
    ['HOT', 'SHOE!'],
    ['FULL', 'DONKEY!'],
    ['KICK', 'TEETH!'],
  ],
  bites: [
    ['BITE', 'ME!'],
    ['JAW', 'BREAKER!'],
    ['TOOTH', 'FAIRY!'],
    ['SWALLOW', 'THIS!'],
    ['I TASTE', 'BLOOD!'],
  ],
} as const;

function punchline(s: GameState) {
  const v = s.vault;
  const lines = !v
    ? screams.leap
    : v.bucks && v.bites
      ? screams.mixed
      : v.bucks
        ? screams.bucks
        : screams.bites;
  // Stage seeds advance by 719. Adding one round would give the same
  // line all tour. Advancing by two also varies retries of a single stage.
  return lines[(s.seed + 2 * s.round) % lines.length] ?? lines[0];
}

interface View {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
  hudInset: number;
  pony: { x: number; y: number };
  framing: { subjectZoom?: number } | null;
  reduced: boolean;
}

function stampScale(r: Pick<View, 'w' | 'h'>) {
  return Math.min(1.2, r.w / 515, r.h / 405);
}

/** On tall stages the punchline travels up with Buttercup. On wide
 * stages it sits behind her on the spring, then the blast takes its place. */
export function carriesPunchline(
  r: Pick<View, 'w' | 'h' | 'hudInset'>,
  s: GameState,
) {
  if ((s.contentVersion ?? 0) < 10 || r.w >= r.h) return false;
  // The first close-up and its cue can rise into the upper two fifths.
  // Keep the same speaker for the whole beat, including during the fade.
  const sky = r.h * 0.38 - r.hudInset;
  return sky >= 139 * stampScale(r) + 8;
}

function placeStamp(
  view: Container,
  r: View,
  s: GameState,
  age: number,
  scale: number,
) {
  let x = r.world.x + TRACK.trampoline * r.zoom;
  let y = r.world.y - 209 * r.zoom - (r.reduced ? 0 : age * 64);
  let edge = 114 * scale;
  if ((s.contentVersion ?? 0) >= 10) {
    const reach = 106 * (r.framing?.subjectZoom ?? r.zoom);
    edge = 128 * scale;
    if (r.w < r.h) {
      // Leave one line for the next control, even before its entrance.
      const roof = r.world.y + r.pony.y * r.zoom - reach;
      y = Math.min(y, roof - 92 * scale - 58);
    } else {
      const left = r.world.x + r.pony.x * r.zoom - reach;
      x = Math.min(x, left - 145 * scale);
      y = Math.max(y, r.hudInset + 90 * scale);
    }
  }
  view.position.set(
    Math.min(r.w - edge, Math.max(edge, x)),
    Math.max(r.hudInset + 49 * scale, y),
  );
}

/** One launch receipt, no timing cursor to watch after takeoff. */
export class SpringMark {
  readonly view = new Container({ label: 'spring-mark', visible: false });
  private readonly score = inkTitle('', 39);
  private readonly name = inkTitle('', 27);
  private readonly burst = new Graphics()
    .star(0, 0, 12, 76, 45, 0.12)
    .fill(0xff3753)
    .stroke({ width: 6, color: INK.plum })
    .star(0, 0, 12, 66, 38, 0.12)
    .fill(0xff8838);
  constructor() {
    this.score.y = 12;
    this.name.y = -21;
    this.burst.scale.x = 1.51;
    this.view.addChild(this.burst, this.name, this.score);
  }

  private headline(s: GameState) {
    if ((s.contentVersion ?? 0) >= 10) {
      const [name, word] = punchline(s);
      this.name.text = name;
      this.score.text = word;
      this.name.tint = INK.cream;
      this.score.tint = INK.lemon;
      this.burst.tint = 0xffffff;
      return;
    }
    const gold = s.quality >= GOLD_QUALITY;
    this.name.text = gold
      ? 'BULLSEYE!'
      : (s.takeoffError ?? 0) < 0
        ? 'EARLY'
        : 'LATE';
    this.name.tint = gold ? INK.lemon : INK.cream;
    this.score.text = launchPercent(s) + '%';
    this.score.tint = gold ? INK.cream : INK.lemon;
    this.burst.tint = gold ? 0xffffff : 0xff98dd;
  }
  draw(r: View, s: GameState) {
    this.view.visible = false;
    if ((s.contentVersion ?? 0) < 9) return;
    const launching = s.phase === 'compression';
    if (!launching && s.phase !== 'flight') return;
    const age = s.phaseTime + (launching ? 0 : TRACK.compressionTime);
    if (age > 0.96) return;
    if (!launching && (s.contentVersion ?? 0) >= 10 && !carriesPunchline(r, s))
      return;

    this.headline(s);
    this.view.alpha = 1 - smoothStep(0.65, 0.96, age);
    const pop = r.reduced
      ? 1
      : smoothStep(0, 0.085, age) *
        (1 + 0.17 * (1 - smoothStep(0.08, 0.21, age)));
    const scale = stampScale(r);
    this.view.scale.set(scale * pop);
    placeStamp(this.view, r, s, age, scale);
    this.view.rotation = -0.1;
    this.view.visible = true;
  }

  restoreGraphics() {
    this.score.unload();
    this.name.unload();
  }
}
