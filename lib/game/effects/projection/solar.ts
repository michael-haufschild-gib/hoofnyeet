import { Container, Sprite, type Renderer, type Texture } from 'pixi.js';
import { openingFade, shareSky } from '../../acts/curtain';
import { TRACK, type GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import { shrink, solid } from '../motion/exit';
import { FILTER_VERTEX } from '../shaders/filter-vertex';
import { FIRE_HASH } from '../shaders/fire-noise';
import { prepareMesh } from '../shaders/prepare-pipelines';
import { proceduralProgram, SceneFilter } from '../shaders/procedural-program';
import { MIRAGE } from './mirage';
import { sun } from './sun';
import { projecting, type Picture } from './picture';

function serve(s: GameState) {
  if (s.phase === 'flight') return 1;
  if (s.phase === 'compression') return smoothStep(0, 0.29, s.phaseTime);
  return 0;
}

function breakfast(s: GameState, still: boolean) {
  const running = s.phase === 'runup';
  const flying = s.phase === 'flight';
  if (!projecting(s.phase)) return;
  const age = flying ? s.phaseTime : -1;
  if (age >= 1.84) return;
  const light = 1 - openingFade(s);
  if (!light) return;
  const eclipse = running ? smoothStep(0.19, 0.74, s.x / TRACK.trampoline) : 1;
  const arrival = running ? smoothStep(0.0, 0.59, s.phaseTime) : 1;
  const fade = 1 - smoothStep(1.12, 1.84, age);
  const flip = still ? 0 : smoothStep(0, 0.806, age);
  const out = still ? 0 : 1 - fade;
  const dinner = serve(s);
  const night =
    smoothStep(0.3, 0.99, eclipse) * (1 - smoothStep(0.0, 0.77, age));
  const won = s.quality > 0.68;
  const heat =
    won && !still
      ? smoothStep(0.0, 0.13, age) * (1 - smoothStep(0.14, 0.68, age))
      : 0;
  const coat =
    smoothStep(0.053, 0.514, age) * (1 - smoothStep(0.723, 1.21, age));
  return {
    age,
    eclipse,
    fade: fade * light,
    flip,
    out,
    dinner,
    night: night * light,
    won,
    heat: heat * light,
    coat,
    arrival,
  };
}

type Timing = NonNullable<ReturnType<typeof breakfast>>;

function position(r: Picture, p: Timing, t: number, room: number) {
  const tall = r.h > r.w * 1.06;
  const min = Math.min(r.w, r.h);
  const size = Math.min(
    r.w * (tall ? 0.219 - room * 0.058 : 0.129),
    r.h * 0.186,
  );
  const x =
    r.w * (tall ? 0.393 - room * 0.117 : 0.255) -
    size * (0.54 * p.flip + 1.7 * p.out);
  const y =
    Math.min(r.h * 0.39, r.hudInset + size * (tall ? 2.29 : 1.31)) +
    size * 0.041 * Math.sin(t * 3.7);
  const seen = p.fade * p.arrival;
  const radius =
    size *
    (0.75 + 0.25 * p.arrival) *
    (1 - 0.292 * p.flip) *
    (r.reduced ? 1 : shrink(seen));
  const tilt =
    0.072 * Math.cos(4.2 * t) +
    p.flip * 0.28 -
    0.59 * Math.sin(3.14159 * p.flip);
  return { x, y, radius, tilt, min, seen };
}

type Pose = ReturnType<typeof position>;

function cast(art: Record<string, Texture>, name: string) {
  return new Sprite({ label: name, anchor: 0.5, texture: art[name] });
}

/** An eclipse is a pan passing between a planet and its breakfast.
 * A dead-centre jump flips the whole thing into next Tuesday. */
export class Solar {
  readonly view = new Container({ label: 'continental-breakfast' });
  readonly filter = new SceneFilter({
    gl: proceduralProgram(FILTER_VERTEX, MIRAGE, FIRE_HASH),
    padding: 0,
    resolution: 'inherit',
    resources: {
      exposure: {
        uSun: {
          value: new Float32Array([0.5, 0.5, 0.175, 0]),
          type: 'vec4<f32>',
        },
        uOccult: { value: new Float32Array(4), type: 'vec4<f32>' },
        uGlare: { value: new Float32Array(4), type: 'vec4<f32>' },
      },
    },
  });
  private readonly star = sun();
  private readonly art: Record<string, Texture>;
  private readonly skillet: Sprite;
  private readonly egg: Sprite;
  private readonly chef: Sprite;
  private readonly sauce: Sprite;

  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.chef = cast(art, 'rooster');
    this.skillet = cast(art, 'skillet');
    this.skillet.anchor.set(0.382, 0.5);
    this.egg = cast(art, 'omelette');
    this.sauce = cast(art, 'ketchup');
    this.view.addChild(
      this.star,
      this.chef,
      this.skillet,
      this.egg,
      this.sauce,
    );
  }

  prepare(renderer: Renderer) {
    prepareMesh(renderer, this.star);
  }

  dispose() {
    this.star.shader?.destroy();
    this.star.geometry.destroy(true);
    this.star.destroy();
  }

  draw(r: Picture, s: GameState, now: number) {
    const p = breakfast(s, r.reduced);
    if (!p) return;
    const t = r.reduced ? 0 : now;
    const b = position(r, p, t, shareSky(s, r.reduced));
    this.view.visible = true;
    this.view.alpha = r.reduced ? b.seen : solid(b.seen);
    this.stove(b, p, t, r.budget.density);
    this.fry(b, p, t, r.reduced);
    this.serve(b, p, t, r.gentle, s.seed, r.reduced);
    this.expose(b, p, t, r);
  }

  private expose(b: Pose, p: Timing, t: number, r: Picture) {
    const { x, y, radius, min, seen } = b;
    const u = this.filter.resources.exposure.uniforms;
    const density = r.budget.density;
    u.uSun.set([x / min, y / min, radius / min, t]);
    u.uOccult.set([p.night, p.age, Number(r.reduced), seen]);
    const flare = 0.36 * seen * (1 - p.night) + p.heat;
    u.uGlare.set([Number(p.won && p.age >= 0), density, flare, 0]);
    this.filter.resolution = density < 0.9 ? 1 : 'inherit';
    this.filter.enabled = true;
  }

  private stove(b: Pose, p: Timing, t: number, density: number) {
    this.star.position.set(b.x, b.y);
    this.star.scale.set(3.84 * b.radius);
    const u = this.star.shader?.resources.star.uniforms;
    if (!u) return;
    u.uConvection = density;
    const a = 0.52 * t;
    u.uSpot.set([t, p.heat, Math.cos(a), Math.sin(a)]);
  }

  private fry(b: Pose, p: Timing, t: number, still: boolean) {
    const { x, y, radius, tilt } = b;
    const { eclipse, flip, dinner, out } = p;
    const from = still ? 0 : 1 - eclipse;
    const pan = still ? eclipse : smoothStep(0.01, 0.213, eclipse);
    this.skillet.alpha = still ? pan : solid(pan);
    this.skillet.position.set(
      x - radius * (from * 3.2 + 0.646 * flip),
      y + radius * (from * 1.1 + flip * 1.13 + 0.1 * dinner + 0.79 * out),
    );
    this.skillet.rotation = tilt + from * 1.59;
    this.skillet.setSize(radius * 2.76 * (still ? 1 : shrink(pan)));
    const entry = still ? 1 : smoothStep(0.2, 0.87, eclipse);
    this.chef.position.set(
      x - radius * (2.89 - entry * 1.649 + 0.26 * flip),
      y + radius * (0.74 + 0.16 * Math.cos(t * 4) + flip * 0.6),
    );
    this.chef.rotation = 0.47 + 0.074 * Math.sin(t * 5.3) - flip * 0.72;
    this.chef.alpha = still ? eclipse : solid(entry);
    this.chef.setSize(radius * (1.26 + 0.32 * dinner) * shrink(entry));
  }

  private serve(
    b: Pose,
    p: Timing,
    t: number,
    gentle: boolean,
    seed: number,
    still: boolean,
  ) {
    const { x, y, radius } = b;
    const { age, won, dinner, out, flip, coat } = p;
    const key = gentle || seed % 2 === 0 ? 'frankfurter' : 'fryup';
    const result = won && age > 0.216;
    const food = this.art[result ? key : 'omelette'];
    if (food) this.egg.texture = food;
    this.egg.visible = dinner > 0.0;
    const jump = still ? 0 : Math.sin(flip * Math.PI);
    const quake = 0.052 * Math.cos(t * 26);
    this.egg.position.set(
      x + radius * (0.37 * flip + out * 1.67),
      y + radius * (0.117 - 1.02 * jump + 0.38 * flip - out * 0.96),
    );
    const size = radius * (1.58 + 0.43 * flip - 0.16 * jump) * dinner;
    this.egg.setSize(size * (1 + quake), size * (1 - quake));
    this.egg.rotation =
      flip * Math.PI * 2 + 0.068 * Math.sin(t * 12) + 3.2 * out;
    this.sauce.visible = coat > 0;
    this.sauce.position.set(
      this.egg.x + radius * 1.06,
      this.egg.y - radius * 0.957,
    );
    this.sauce.rotation = 1.35 + 0.141 * Math.cos(t * 14);
    this.sauce.setSize(1.38 * radius * coat);
  }
}
