import { Container, Sprite, type Texture } from 'pixi.js';
import { openingFade, shareSky } from '../../acts/curtain';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import { shrink, solid } from '../motion/exit';
import { FILTER_VERTEX } from '../shaders/filter-vertex';
import { FIRE_HASH } from '../shaders/fire-noise';
import { proceduralProgram, SceneFilter } from '../shaders/procedural-program';
import { NITRATE } from './strip';
import { splice } from './cutting';
import type { Picture } from './picture';

function drawing(art: Record<string, Texture>, key: string) {
  return new Sprite({ label: key, texture: art[key], anchor: 0.5 });
}

type Strip = NonNullable<ReturnType<typeof splice>>;

// Only a slipped reel needs a live cutout. The flying rig can be
// magnified independently of the background as it reaches the ceiling.
function aperture(r: Picture, s: GameState, strip: Strip) {
  if (strip.slip <= 0 || (s.contentVersion ?? 0) < 10) return 0;
  const zoom = r.framing?.subjectZoom ?? r.world.scale.x;
  return (113 * zoom) / Math.min(r.w, r.h);
}

function lens(r: Picture, p: Strip, clock: number, room: number) {
  const tall = r.h > r.w * 1.09;
  const span = Math.min(
    tall ? r.w * (0.56 - 0.156 * room) : r.w * 0.243,
    r.h * 0.358,
  );
  const { arrival, aloft } = p;
  const inFrame = r.reduced ? 1 : arrival;
  const size =
    span *
    (0.46 + 0.54 * inFrame) *
    (1 - 0.24 * aloft) *
    (r.reduced ? 1 : shrink(p.exit));
  const x =
    (tall
      ? r.w * (0.39 - 0.19 * aloft - 0.139 * room * (1 - aloft))
      : r.w * (0.225 - 0.068 * aloft)) -
    size * (1 - inFrame);
  const y =
    Math.min(r.h * 0.427, r.hudInset + size * (tall ? 1.02 : 0.63)) +
    size * 0.03 * Math.cos(clock * 4.4);
  const shoot = p.returned >= 0 ? smoothStep(0.02, 0.42, p.returned) : 0;
  const sink = r.reduced ? 0 : smoothStep(0.0, 0.77, p.failed);
  return { size, x, y, shoot, sink };
}

/** Silver emulsion, a crank-operated contraption, and an irate walrus
 * who's about to find out what the audience thinks of his picture. */
export class Cinema {
  readonly filter = new SceneFilter({
    gl: proceduralProgram(FILTER_VERTEX, NITRATE, FIRE_HASH),
    resolution: 'inherit',
    padding: 0,
    resources: {
      nitrate: {
        uStock: { value: new Float32Array([0, 1, 0, 0]), type: 'vec4<f32>' },
        uLamp: { value: new Float32Array([0, 0, 0.6, 0]), type: 'vec4<f32>' },
        uPicture: {
          value: new Float32Array([0.5, 0.5, 0, 0]),
          type: 'vec4<f32>',
        },
        uDetail: { value: 1, type: 'f32' },
        uReduced: { value: 0, type: 'f32' },
      },
    },
  });
  readonly view = new Container({ label: 'nickelodeon' });
  private readonly base: Sprite;
  private readonly small: Sprite;
  private readonly large: Sprite;
  private readonly walrus: Sprite;
  private readonly fruit: Sprite;
  private readonly slate: Sprite;
  private readonly art: Record<string, Texture>;

  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.base = drawing(art, 'lantern');
    this.large = drawing(art, 'reel');
    this.small = drawing(art, 'reel');
    this.walrus = drawing(art, 'auteur');
    this.fruit = drawing(art, 'tomato');
    this.slate = drawing(art, 'slate');
    this.view.addChild(
      this.base,
      this.large,
      this.small,
      this.walrus,
      this.slate,
      this.fruit,
    );
  }

  draw(r: Picture, s: GameState, now: number) {
    const light = 1 - openingFade(s);
    if (!light) return;
    const strip = splice(s, r.reduced);
    if (!strip || strip.exit <= 0) return;
    const clock = r.reduced ? 0 : now;
    const { size, x, y, shoot, sink } = lens(
      r,
      strip,
      clock,
      shareSky(s, r.reduced),
    );
    this.view.visible = true;
    const shown = strip.arrival * strip.exit * light;
    this.view.alpha = r.reduced ? shown : solid(shown);
    const headX = r.world.x + r.pony.x * r.world.scale.x;
    const headY = r.world.y + r.pony.y * r.world.scale.y;
    const turn = r.reduced ? 0 : smoothStep(0.32, 0.97, strip.returned);
    this.projector(x, y, size, clock, Math.max(turn, sink));
    this.director(strip, x, y, size, clock, turn);
    this.throwTomato(strip, x, y, size, headX, headY, shoot, r.reduced);
    if (strip.fade <= 0 || strip.cover <= 0) return;
    const fx = this.filter;
    const controls = fx.resources.nitrate.uniforms;
    controls.uStock.set([clock, strip.cover, strip.fade * light, s.seed % 2]);
    controls.uLamp.set([
      (x + size * 0.4) / r.w,
      (y + size * 0.036) / r.h,
      0.26 + strip.cover,
      aperture(r, s, strip),
    ]);
    controls.uPicture.set([headX / r.w, headY / r.h, strip.punch, strip.slip]);
    controls.uDetail = r.budget.density;
    controls.uReduced = Number(r.reduced);
    fx.resolution = r.budget.density < 0.9 ? 1 : 'inherit';
    fx.enabled = true;
  }

  private projector(
    x: number,
    y: number,
    size: number,
    t: number,
    fall: number,
  ) {
    const length = size * 0.61;
    this.base.position.set(x + size * 0.12, y + size * fall * 1.68);
    this.base.setSize(length);
    this.base.rotation = 4 * fall;
    this.large.position.set(
      x + size * (0.042 - fall * 0.62),
      y - size * (0.266 + fall * 0.51),
    );
    this.small.position.set(
      x + size * (0.293 + fall * 0.39),
      y - size * (0.198 + fall * 0.61),
    );
    this.large.setSize(size * 0.334);
    this.small.setSize(size * 0.213);
    this.small.rotation = t * 9.7;
    this.large.rotation = t * 6.2;
  }

  private director(
    strip: Strip,
    x: number,
    y: number,
    size: number,
    t: number,
    fall: number,
  ) {
    const ouch = strip.returned > 0.342;
    const print = this.art[ouch ? 'rotten' : 'auteur'];
    if (print) this.walrus.texture = print;
    const kick = Math.sin(Math.PI * smoothStep(0.36, 0.74, strip.returned));
    this.walrus.setSize(size * (0.69 + 0.21 * kick));
    this.walrus.position.set(
      x - size * (0.236 + 0.09 * fall),
      y + size * (0.029 * Math.sin(t * 13) - 0.18 * kick + fall * 0.52),
    );
    this.walrus.rotation = -fall * 4 + 0.056 * Math.sin(t * 7);
    this.slate.visible = strip.failed > 0;
    this.slate.position.set(x + size * 0.19, y - size * 0.056);
    this.slate.rotation = Math.cos(t * 11) * 0.26;
    this.slate.setSize(size * 0.64 * smoothStep(0.0, 0.186, strip.failed));
  }

  private throwTomato(
    strip: Strip,
    x: number,
    y: number,
    width: number,
    sourceX: number,
    sourceY: number,
    t: number,
    quiet: boolean,
  ) {
    const seen = strip.returned >= 0 && strip.returned <= 0.342 && !quiet;
    this.fruit.visible = seen;
    if (!seen) return;
    this.fruit.setSize(width * (0.169 + 0.153 * Math.sin(Math.PI * t)));
    const dx = x - width * 0.28 - sourceX;
    this.fruit.position.set(
      sourceX + dx * t,
      sourceY + (y - sourceY) * t - width * 0.54 * Math.sin(Math.PI * t),
    );
    this.fruit.rotation = t * 8;
  }
}
