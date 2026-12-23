import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { INK } from '../../crew/ink';
import { phraseAge } from '../../catalogue/encores/chorus';
import { score } from '../../catalogue/encores/aria';
import type { OperaPose } from './blocking';
import { clamp } from '../motion/easing';

// Each point comes out of the same piece of gold leaf. Spin the whole
// illustration slowly behind the hair, with a second register on the downbeat.
function aureole() {
  const rays = new Graphics({ label: 'gold-leaf' });
  for (let i = 0; i < 27; i++) {
    const a = (i * Math.PI * 2) / 27;
    const r = i % 2 === 0 ? 0.81 : 0.68;
    rays
      .moveTo(0, 0)
      .lineTo(Math.cos(a) * r, Math.sin(a) * r)
      .lineTo(Math.cos(a + 0.13) * r, Math.sin(a + 0.13) * r)
      .closePath()
      .fill(i % 2 === 0 ? 0xffe14d : 0xfff3be);
  }
  rays
    .circle(0, 0, 0.51)
    .fill(0xffd741)
    .circle(0, 0, 0.498)
    .fill(0xe14f3f)
    .circle(0, 0, 0.481)
    .fill(0xffeb9b);
  return rays;
}

function glove(p: OperaPose, hand: Sprite, side: number) {
  const { time, motion, voice, gargle, age, size } = p;
  const sweep = motion * Math.sin((time - 10.29) * 5.2);
  const cut = age >= 0 ? clamp(1 - age / 0.38) * motion : 0;
  const beating = (sweep * 0.22 - voice * 0.51 + cut * 0.87) * motion;
  const point = side === 1 ? beating : -0.12 + 0.44 * motion * (voice + gargle);
  hand.rotation = point * side;
  const width = side === 1 ? 0.26 : 0.223;
  hand.setSize(width * size, 0.356 * size);
  const across = 0.464 + sweep * 0.031 - gargle * 0.099;
  const shrug = motion * (voice * 0.15 + gargle * 0.38 + 0.058 * sweep * side);
  hand.position.set(p.x + size * side * across, p.y + size * (0.32 - shrug));
}

// Pixi tessellates each round cap from its radius in drawing units. Work
// smaller, then scale the six strokes together. Keep the original half-pixel
// tolerance along the elbow, even on a large stage.
const SLEEVE_SCALE = 16;
const ELBOW_SMOOTHNESS = 1 - 0.5 / SLEEVE_SCALE;

function sleeve(g: Graphics, pose: OperaPose, hand: Sprite, side: number) {
  const x = pose.x / SLEEVE_SCALE;
  const y = pose.y / SLEEVE_SCALE;
  const size = pose.size / SLEEVE_SCALE;
  const a = x + side * size * 0.095;
  const b = y + size * 0.38;
  const elbow = y + size * (0.64 - 0.08 * pose.voice);
  const edge = x + side * size * 0.43;
  const cuffX = hand.x / SLEEVE_SCALE;
  const cuffY = hand.y / SLEEVE_SCALE;
  for (const [color, width] of cloth) {
    g.moveTo(a, b)
      .quadraticCurveTo(edge, elbow, cuffX, cuffY, ELBOW_SMOOTHNESS)
      .stroke({ color, width: size * width, cap: 'round' });
  }
}

const cloth = [
  [INK.plum, 0.095],
  [0xac1f33, 0.076],
  [0xe44c40, 0.032],
] as const;

function noteInFlight(note: Sprite, i: number, p: OperaPose, density: number) {
  const phrase = score(p.quick)[i % 2];
  if (!phrase) return;
  const n = Math.floor(i / 2);
  const u = (phraseAge(p.time, p.entry, phrase) - 0.117 - n * 0.082) / 0.94;
  note.visible = !p.reduced && n < 4 * density && u > 0 && u < 1;
  if (!note.visible) return;
  const side = n % 2 === 0 ? 1 : -1;
  const hop = 1 - (1 - u) ** 2;
  const dx = 0.79 * hop * side;
  const dy = 0.15 - Math.sin(u * Math.PI * 0.85) * (0.25 + 0.14 * n);
  note.position.set(p.x + p.size * dx, p.y + p.size * dy);
  const width = p.size * (0.079 + 0.092 * Math.sin(u * Math.PI));
  note.setSize(width, width * 0.94);
  note.alpha = clamp((1 - u) * 5);
  note.rotation = side * (0.68 * Math.cos(u * 10 + n) - 0.2);
  note.scale.x = Math.abs(note.scale.x) * side;
}

/** Hinged hands, velvet sleeves and a concertina stretching all the way
 * back to the wagon. The head slots between the arms and the gloves. */
export class Orchestra {
  readonly pit = new Container({ label: 'concertina' });
  readonly hands = new Container({ label: 'conductor' });
  private readonly rays = aureole();
  private readonly arms = new Graphics({ label: 'velvet-sleeves' });
  private readonly music: Sprite[];
  private readonly bellows: Sprite;
  private readonly left: Sprite;
  private readonly right: Sprite;

  constructor(art: Record<string, Texture>) {
    this.arms.scale.set(SLEEVE_SCALE);
    this.arms.context.batchMode = 'batch';
    this.bellows = new Sprite({ texture: art.bellows, anchor: 0.5 });
    this.right = new Sprite({
      texture: art.baton,
      anchor: { x: 0.78, y: 0.89 },
    });
    this.left = new Sprite({
      texture: art.operaPoint,
      anchor: { x: 0.37, y: 0.88 },
    });
    this.pit.addChild(this.rays, this.bellows, this.arms);
    this.hands.addChild(this.left, this.right);
    this.music = Array.from({ length: 8 }, () =>
      this.hands.addChild(new Sprite({ texture: art.quaver, anchor: 0.5 })),
    );
  }

  draw(p: OperaPose, baseX: number, baseY: number, density: number) {
    const { x, y, time, size, motion, voice, gargle } = p;
    const beat = motion * (voice + gargle);
    this.rays.position.set(x, y);
    this.rays.scale.set(size * (0.91 + 0.13 * beat));
    this.rays.rotation = motion * (time * 0.36 + p.angle);
    this.rays.alpha = 0.59 + voice * 0.24;
    const start = y + size * 0.27;
    const dx = baseX - x;
    const dy = Math.max(0.12 * size, baseY - start);
    this.bellows.position.set(x + dx * 0.5, start + dy * 0.5);
    this.bellows.rotation = -Math.atan2(dx, dy);
    this.bellows.setSize(size * (0.43 - 0.086 * beat), Math.hypot(dx, dy));
    glove(p, this.left, -1);
    glove(p, this.right, 1);
    this.arms.clear();
    sleeve(this.arms, p, this.left, -1);
    sleeve(this.arms, p, this.right, 1);
    for (const [i, note] of this.music.entries())
      noteInFlight(note, i, p, density);
  }
}
