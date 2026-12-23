import { Container, Sprite, Texture } from 'pixi.js';
import cast from '../../../../assets/source-art/fury/cast.json';
import type { WorldId } from '../../content';
import { ROADSIDE } from '../../data/roadshow';
import { ActLayer } from '../../effects/act-layer';
import { TRACK, type GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import { touchesView, type WorldView } from '../visibility';
import { Regions } from '../spine/regions';
import { rivalPart, rivalRig } from './company';

type Artwork = Readonly<Record<string, Texture>>;
type Camera = WorldView & {
  reduced: boolean;
  gentle: boolean;
  budget: { density: number };
};

// Give every act its own ammunition. A number uses its own contact sheet.
type Prop = string | number;
const ammo: Record<WorldId, [Prop, Prop]> = {
  farm: [5, 'angrySteak'],
  candy: [5, 'madMolar'],
  carnival: ['eye', 'bloodshot'],
  office: ['knuckleSandwich', 'brain'],
  moon: ['cheese', 5],
  afterlife: [5, 'ghost-head'],
  reef: [5, 'littleShit'],
  feast: [5, 'sausage'],
  jurassic: [4, 'tooth'],
  opera: [5, 'heart'],
  gut: ['madMolar', 'holyMolar'],
  clock: [3, 'duckHorn'],
  glue: [5, 'thumbsup'],
  chapel: [5, 'splinter'],
  vault: [5, 'bone'],
  radio: [5, 'heartPilot'],
  hatchery: [5, 'eyeball-right'],
  uranus: [5, 'snotRocket'],
  morgue: [2, 4],
  flume: [5, 'duckfloat'],
  aviary: [5, 3],
  crypt: [4, 'goldTooth'],
  noon: [5, 0],
  nebula: [4, 'eggatha'],
};
const scraps = ['droplet', 'bone', 'droplet', 'clot', 'tooth', 'droplet'];
const clean = [
  'donut',
  'cheese',
  'pastry',
  'cheese',
  'donut',
  'pastry',
  'cheese',
];
function picture(id: WorldId, prop: Prop) {
  return typeof prop === 'number' ? rivalPart(id, prop) : prop;
}
const first = TRACK.trampoline + ROADSIDE.first;
const step = ROADSIDE.spacing;
const release = 0.65;

function centered(label: string) {
  return new Sprite({ label, anchor: 0.5, visible: false });
}

/** The projectile begins at the hand, turns back on itself, then hits the
 * animated cheek. No clock, tweens, or stored particles to unwind on seek. */
class Backfire extends Container {
  private readonly ball = this.addChild(centered('return-to-sender'));
  private readonly pieces;
  private readonly wet;
  private readonly wound;
  private readonly art;
  private readonly ammunition;
  private readonly firingPoint;
  private readonly cheek;

  constructor(world: WorldId, art: Artwork, actor: Regions) {
    super();
    this.art = art;
    const [shot, payoff] = ammo[world];
    this.ammunition = picture(world, shot);
    this.wet = [picture(world, payoff), ...scraps];
    this.pieces = this.wet.map((_, i) => this.addChild(centered('spray-' + i)));
    actor.pose.apply('struck', 0);
    const impact = actor.pose.bone('impact');
    this.wound = { x: impact.x * actor.scale.x, y: impact.y * actor.scale.y };
    actor.pose.apply('pitch', release);
    const { x, y } = actor.pose.bone('release');
    this.firingPoint = { x, y };
    this.cheek = actor.pose.bone('impact');
  }

  toss(pitch: number, actor: Regions, gentle: boolean) {
    const shot = this.ball;
    shot.visible = pitch > 0.21 && pitch < 1;
    if (!shot.visible) return;
    const hand = actor.pose.bone('release');
    const u = Math.max(0, (pitch - release) / (1 - release));
    const arc = 4 * u * (1 - u);
    const start = u > 0 ? this.firingPoint : hand;
    const sign = Math.sign(actor.scale.x);
    shot.texture =
      this.art[gentle ? 'donut' : this.ammunition] ?? Texture.EMPTY;
    const size = (52 + arc * 33) * smoothStep(0.21, 0.39, pitch);
    shot.setSize(size, size);
    shot.x = (start.x * (1 - u) + this.cheek.x * u) * actor.scale.x - arc * 76;
    shot.y = (start.y * (1 - u) + this.cheek.y * u) * actor.scale.y - arc * 70;
    shot.scale.x = sign * Math.abs(shot.scale.x);
    shot.rotation = u * -Math.PI * 2.2;
  }

  burst(age: number, gentle: boolean, density: number) {
    const pieces = gentle ? clean : this.wet;
    for (let i = 0; i < this.pieces.length; i++) {
      const p = this.pieces[i];
      if (!p) continue;
      p.visible = age >= 0 && age < 0.94 && (density === 1 || i < 3);
      if (p.visible) this.scatter(p, age, i, pieces[i]);
    }
  }

  private scatter(p: Sprite, age: number, i: number, key?: string) {
    const spin = i % 2 === 0 ? 1 : -1;
    const u = Math.min(1, age * (1 + i * 0.035));
    const size = (i === 0 ? 62 : 32 - i) * (1 - smoothStep(0.54, 0.96, u));
    p.texture = this.art[key ?? ''] ?? Texture.EMPTY;
    p.setSize(size, size);
    p.x = this.wound.x + (spin * (145 - i * 12) + 25) * u;
    p.y = this.wound.y - (372 - i * 37) * u + 357 * u * u;
    p.rotation = u * spin * (i === 0 ? 6.28 : 7 + i * 0.5);
  }
}

class Heckler extends ActLayer {
  private readonly actor;
  private readonly gag;
  private readonly period;

  constructor(
    world: WorldId,
    art: Artwork,
    rig: ConstructorParameters<typeof Regions>[0],
  ) {
    super({ label: 'heckler-' + world, visible: false });
    this.period = cast[world].period;
    const actor = this.addChild(new Regions(rig));
    actor.dress(art);
    actor.scale.set(-cast[world].front * 0.6, 0.6);
    this.actor = actor;
    this.gag = this.addChild(new Backfire(world, art, actor));
  }

  perform(time: number, distance: number, camera: Camera) {
    const idle = (time / this.period) % 1;
    const offset = distance - ROADSIDE.contact;
    const pitch = 1 + offset / 600;
    const hit = offset / 430;
    const { actor, gag } = this;
    const wind = smoothStep(0, 0.32, pitch) * (1 - smoothStep(0.72, 1, hit));
    actor.pose.apply('idle', idle, 1 - wind);
    if (wind > 0) {
      const recoil = hit >= 0;
      const cue = recoil ? 'struck' : 'pitch';
      const frame = recoil ? hit : pitch;
      actor.pose.apply(cue, frame, wind, true);
      actor.costume(cue, frame);
    } else actor.costume('idle', idle);
    actor.resolve();
    gag.toss(pitch, actor, camera.gentle);
    gag.burst(hit, camera.gentle, camera.budget.density);
    this.y = -Math.max(0, 4 * hit * (1 - hit)) * 21;
    this.rotation = -this.y * 0.008;
  }
}

/** Stage just the nearest stop. Hidden rigs own no ticker, GPU resources
 * or simulation state and keep their frame handles on a venue return. */
export class Roadshow extends Container {
  private readonly cast = new Map<WorldId, Heckler>();
  private last?: Heckler;
  private standby?: Heckler;

  constructor() {
    super({ label: 'roadshow', visible: false, eventMode: 'none' });
  }

  prepare(world: WorldId, art: Artwork) {
    let show = this.cast.get(world);
    if (!show) {
      const rig = rivalRig(world);
      if (!rig || !art[rivalPart(world, 0)]) return;
      show = this.addChild(new Heckler(world, art, rig));
      this.cast.set(world, show);
    }
    // A venue can finish loading while a different act is still performing.
    if (show === this.last || show === this.standby) return;
    this.standby?.park();
    this.standby = show;
    show.resume();
  }

  /** A roadside act owns the same marker as its prop. Keep the mark
   * chosen on arrival through the fade. The arm follows the actual rider
   * even if the landing stops them or knocks them back past the thrower. */
  draw(r: Camera, s: GameState, time: number, title: boolean) {
    const show = this.cast.get(s.world);
    const version = s.contentVersion ?? 0;
    if (!show || title || r.reduced || version < 10) return this.hide(-1);
    const age = s.wreck?.time ?? 0;
    const anchored = version >= 11;
    const x = anchored ? s.x : s.x + Math.min(0.35, age) * 860;
    const index = Math.max(0, Math.min(3, Math.round((x - first) / step)));
    const mark = first + step * index;
    const distance = this.stageAt(s, mark, x, anchored);
    if (age >= 0.35 || !touchesView(r, this.x, -132, 230, 203))
      return this.hide(index * 3);
    if (this.last !== show) {
      this.last?.park();
      if (this.standby === show) this.standby = undefined;
      this.last = show;
      show.show();
    }
    this.visible = true;
    this.alpha = 1 - smoothStep(0, 0.35, age);
    show.perform(time, distance, r);
    return index * 3;
  }

  private stageAt(s: GameState, mark: number, x: number, anchored: boolean) {
    if (anchored) {
      this.x = mark;
      return (s.wreck?.focusX ?? x) - mark;
    }
    const distance = x - mark;
    this.x = mark + Math.min(220, Math.max(-330, distance * 0.47));
    return distance;
  }

  private hide(index: number) {
    if (this.last) {
      this.last.park();
      this.last = undefined;
    }
    // Older films and reduced motion can skip the entire prepared act.
    if (this.standby) {
      this.standby.park();
      this.standby = undefined;
    }
    this.visible = false;
    return index;
  }
}
