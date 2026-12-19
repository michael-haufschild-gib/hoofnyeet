import { Container, Graphics, type Mesh, Sprite, type Texture } from 'pixi.js';
import { GoldRush } from '../effects/gallop/jackpot';
import { TRACK, type GameState } from '../game-state';
import { smoothStep } from '../weather/clock';
import { drawTrampoline, PLATE_HALF, type TrampolineBed } from './trampoline';
import { strip } from './ribbon';
import { JawSign } from './jaw-sign';
import type { WorldView } from './visibility';

const LINKS = 14;
const SURFACE = TRACK.surface;
const BRASS = 0xffc044;
const INK = 0x43132c;

/** Slide the knots, preserving the painted tooth spacing. The rubber tongue
 * keeps its depth while the row under it squashes flat against the springs. */
function loadPlate(plate: Mesh, bed: TrampolineBed, tongue: boolean) {
  const { positions, uvs } = plate.geometry;
  for (let k = -LINKS; k <= LINKS; k++) {
    const reach = k < 0 ? PLATE_HALF + bed.load : PLATE_HALF - bed.load;
    const x = bed.load + (k * reach) / LINKS;
    const y = bed.top(x);
    const i = (k + LINKS) * 4;
    positions[i] = positions[i + 2] = x;
    positions[i + 1] = tongue ? y : y + 6;
    positions[i + 3] = tongue ? y + bed.depth : bed.springFoot + 2;
    uvs[i] = uvs[i + 2] = 0.5 + x / (PLATE_HALF * 2);
    uvs[i + 1] = 0;
    uvs[i + 3] = 1;
  }
  plate.geometry.getBuffer('aPosition').update();
  plate.geometry.getBuffer('aUV').update();
}

/** Lower the jaw for a clack, throw it back for the tenor, then blow its
 * filling clean out. A failed jump plays the bellows instead. */
function jawGap(s: GameState, distanceToGreen: number, pulse: number) {
  const idle = 3 + pulse * 8;
  switch (s.phase) {
    case 'runup':
      return idle + 46 * (1 - smoothStep(0, 88, distanceToGreen));
    case 'approach':
      return 55 + 12 * smoothStep(0, 0.35, s.phaseTime);
    case 'compression':
      return (
        67 - 17 * Math.sin((Math.PI * s.phaseTime) / TRACK.compressionTime)
      );
    case 'flight':
      return (
        67 +
        20 * Math.sin(16 * Math.min(0.2, s.phaseTime)) -
        63 * smoothStep(0.12, 0.29, s.phaseTime) +
        pulse * 6
      );
    default:
      if (!s.failed) return idle;
      return (
        5 +
        56 * (1 - smoothStep(0.08, 0.29, s.phaseTime)) +
        32 * pulse * (1 - smoothStep(0.58, 1.2, s.phaseTime))
      );
  }
}

/** Hinged brass braces and the concertina tucked inside the mouth. */
function bellows(g: Graphics, x: number, y: number, gape: number) {
  const base = SURFACE + 7;
  const roof = y - 13;
  g.poly([-84, base, x - 83, roof, x + 83, roof, 84, base])
    .fill(0x92273c)
    .stroke({ color: INK, width: 5, join: 'round' });
  for (const side of [-1, 1]) {
    const edge = 83 * side;
    for (let i = 0; i < 6; i++) {
      const v = i / 6;
      const row = roof + (base - roof) * v;
      const a = edge + x * (1 - v);
      g.poly([
        a,
        row,
        a + 5 * side,
        row + 4,
        a - 17 * side,
        row + 8,
        a - 18 * side,
        row,
      ]).fill(i % 2 ? 0xdc4550 : 0xff7964);
    }
    const joint = edge + side * (21 - gape * 0.11);
    const mid = (base + roof) / 2;
    const path = () =>
      g
        .moveTo(edge, base)
        .lineTo(joint, mid)
        .lineTo(edge + x, roof);
    path().stroke({ color: INK, width: 12, join: 'round' });
    path().stroke({ color: BRASS, width: 6, join: 'round' });
    g.circle(joint, mid, 8).fill(BRASS).stroke({ color: INK, width: 3 });
    g.circle(joint - 1, mid - 1, 3).fill(0xfff8ca);
  }
}

/** A dangling uvula swings clear of the tongue as the singer takes a breath. */
function throat(g: Graphics, upper: Sprite, gap: number, wobble: number) {
  const { x, y } = upper;
  bellows(g, x, y, gap);
  const base = SURFACE + 8;
  g.moveTo(x - 73, y - 13)
    .quadraticCurveTo(x - 88, base - 7, -59, base)
    .lineTo(59, base)
    .quadraticCurveTo(x + 87, base - 8, x + 73, y - 13)
    .closePath()
    .fill(0x3c1029);
  if (gap < 14) return;
  const tip = x + wobble * 11;
  const bottom = y + gap * 0.42;
  g.moveTo(x - 4, y - 19)
    .lineTo(x + 10, y - 19)
    .quadraticCurveTo(x - 1, y + 5, tip + 5, bottom - 1)
    .lineTo(tip - 7, bottom - 2)
    .closePath()
    .fill(0xda3156);
  g.ellipse(tip, bottom, 10, 13)
    .fill(0xff4662)
    .stroke({ color: 0xae183d, width: 3 });
  g.ellipse(tip - 3, bottom - 4, 3, 5).fill(0xffbc9e);
  for (const side of [-1, 1]) {
    const px = x + side * 64;
    g.moveTo(px, y - 5)
      .quadraticCurveTo(px + wobble * 6, y + gap * 0.63, side * 64, base)
      .stroke({ color: 0xc2eefd, width: 2, alpha: 0.89 });
    g.ellipse(px + wobble * 2, y + gap * 0.51, 2, 5).fill(0xffffff);
  }
}

function toothTime(s: GameState, failure: boolean) {
  if (failure) return s.phaseTime - 0.28;
  return s.phase === 'flight' ? s.phaseTime : -1;
}

function spit(g: Graphics, t: number, backwards: boolean) {
  const dir = backwards ? -1 : 1;
  for (let i = 0; i < 9; i++) {
    const x = 49 + dir * t * (103 + i * 34);
    const y = -91 - t * (175 + ((i * 135) % 261)) + 525 * t * t;
    if (y > 0) continue;
    const radius = (3 + (i % 3) * 2) * (1 - smoothStep(0.29, 0.57, t));
    g.circle(x, y, radius)
      .fill(i % 2 === 0 ? 0xb5f6ff : 0xff6982)
      .stroke({ color: INK, width: 1.5 });
    g.circle(x - 1, y - 2, radius * 0.46).fill(0xfffdf2);
  }
}

/** The travelling set of false teeth is also the actual trampoline. Its
 * owner retains the atlas. Only the deforming geometry belongs to the act. */
export class Gnashers {
  readonly view = new Container({
    label: 'wind-up-teeth',
    x: TRACK.trampoline,
    visible: false,
  });
  readonly sign = new JawSign();
  private readonly jackpot: GoldRush;
  private readonly throat = new Graphics();
  private readonly upper: Sprite;
  private readonly lower: Mesh;
  private readonly tongue: Mesh;
  private readonly shine = new Graphics();
  private readonly molar = new Sprite({
    label: 'loose-molar',
    anchor: 0.5,
    visible: false,
  });
  private readonly art: Record<string, Texture>;
  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.jackpot = new GoldRush(art);
    const { upperPlate, lowerPlate, tongueBed } = art;
    if (!upperPlate || !lowerPlate || !tongueBed)
      throw new Error('Missing trampoline plates.');
    this.upper = new Sprite({
      label: 'upper-plate',
      texture: upperPlate,
      anchor: { x: 0.5, y: 1 },
    });
    this.upper.setSize(2 * PLATE_HALF, 45);
    this.lower = strip('lower-plate', lowerPlate, LINKS * 2);
    this.tongue = strip('tongue-bed', tongueBed, LINKS * 2);
    this.throat.context.batchMode = 'batch';
    this.shine.context.batchMode = 'batch';
    this.view.addChild(
      this.jackpot.view,
      this.sign.view,
      this.throat,
      this.lower,
      this.tongue,
      this.molar,
      this.upper,
      this.shine,
    );
  }

  private filling(s: GameState, time: number, reduced: boolean) {
    const tooth = this.art.tooth;
    const m = this.molar;
    const failure = s.failed && s.phase === 'landing';
    const t = toothTime(s, failure);
    const ejected = t >= 0;
    m.visible = !!tooth && (!ejected || (!reduced && t < 0.72));
    if (!m.visible || !tooth) return;
    m.texture = tooth;
    if (!ejected) {
      m.setSize(16, 21);
      m.position.set(
        this.upper.x + 56,
        this.upper.y - 9 + 56 * this.upper.rotation,
      );
      m.rotation = Math.PI + (reduced ? 0 : 0.06 * Math.sin(21 * time));
      return;
    }
    this.eject(s, t, failure);
  }

  private eject(s: GameState, t: number, failure: boolean) {
    const m = this.molar;
    const side = failure ? -1 : 1;
    const lift = failure ? 340 : 405 + 173 * s.quality;
    const size = 17 + 20 * smoothStep(0, 0.11, t);
    m.setSize(size, 1.2 * size);
    m.position.set(
      56 + side * t * 255,
      (failure ? -58 : -122) - t * lift + t * t * 690,
    );
    m.rotation = Math.PI + side * t * 14;
    m.visible = m.y < -6;
    if (t < 0.57) spit(this.shine, t, failure);
  }

  draw(g: Graphics, s: GameState, reduced: boolean, view: WorldView) {
    const surface = drawTrampoline(g, s, reduced, view);
    this.view.visible = !!surface;
    if (!surface) return;
    const { bed, distance: distanceToGreen } = surface;
    const time = s.sceneTime ?? s.time;
    const flutter = reduced ? 0 : Math.sin(17 * time);
    const gape = jawGap(s, distanceToGreen, flutter * flutter);
    const shake = reduced ? 0 : Math.sin(22 * time);
    const top = this.upper;
    top.position.set(shake * 3, SURFACE + 3 - gape);
    top.rotation = 0.035 * flutter;
    this.sign.draw(s, top, reduced);
    this.jackpot.draw(s, reduced);
    this.throat.clear();
    throat(this.throat, top, gape, shake);
    loadPlate(this.lower, bed, false);
    loadPlate(this.tongue, bed, true);
    this.shine.clear();
    this.filling(s, time, reduced);
    const size = reduced
      ? 4
      : 4 + 9 * Math.pow(0.5 + 0.5 * Math.cos(time * 9), 6);
    this.shine
      .star(top.x + 29, top.y - 16, 4, size, size * 0.26, 0.27)
      .fill(0xfffcab);
    this.shine.circle(top.x + 29, top.y - 16, size * 0.3).fill(0xffffff);
  }

  dispose() {
    this.tongue.geometry.destroy(true);
    this.lower.geometry.destroy(true);
  }
}
