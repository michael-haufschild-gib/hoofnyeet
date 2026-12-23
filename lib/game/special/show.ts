import { StandIns } from './booking';
import { Container, type Texture } from 'pixi.js';
import type { GameState } from '../game-state';
import type { WorldId } from '../content';
import { Puppet } from './puppet';
import {
  performanceAt,
  scoreFor,
  type Sample,
  type Booking,
} from './repertory';
import { Splash } from './spray';
import { leave } from '../effects/motion/exit';

interface Scene {
  textures: Readonly<Record<string, Texture>>;
  pony: Container;
  bodySprites?: ReadonlyMap<number, Container>;
  gentle: boolean;
  reduced: boolean;
  zoom: number;
  w: number;
  h: number;
  budget: { density: number };
}

function followThrough(s: GameState, act: Sample) {
  const m = s.special;
  const since = m?.lastAt;
  const ground = act.row.cue.stage === 'ground';
  const now = ground ? s.wreck?.time : (s.sceneTime ?? s.time);
  const elapsed = since === undefined ? 1 : (now ?? 0) - since;
  // A full follow-through on the next real press, independent of attack rate.
  return elapsed < 0 || elapsed > 0.32
    ? 0
    : Math.sin((elapsed * Math.PI) / 0.32);
}

function steer(s: GameState, act: Sample) {
  const tug = followThrough(s, act);
  const forward = act.row.cue.stage === 'spring' ? 'primary' : 'secondary';
  // A flap half way through a roll pulls on the line. It cannot rewind
  // the cast to vertical. Follow the same equipment-specific turn.
  const rotation = act.row.cue.orbit && s.flipActive ? s.rotation : 0;
  const side = act.side;
  const delta = act.ms < 0 ? 0.42 : 1;
  if (!side) return { x: 0, y: 0, roll: rotation };
  if (side === forward)
    return {
      x: -(14 + 26 * tug) * delta,
      y: -5 * tug,
      roll: rotation - 0.12 * tug,
    };
  return {
    x: 6 * tug,
    y: -(17 + 31 * tug) * delta,
    roll: rotation + 0.19 * tug,
  };
}

function anchor(s: GameState, act: Sample, pony: Container) {
  const w = s.wreck;
  if (!w) return pony.position;
  if (act.row.cue.stage !== 'ground') {
    return {
      x: s.impactX - 89 * w.time,
      y: -41 - 111 * w.time + 242 * w.time * w.time,
    };
  }
  const body = w.bodies.find((b) => b.id === act.body);
  return { x: body?.x ?? w.focusX, y: Math.min(-35, body?.y ?? w.focusY) };
}

function stageSize(r: Scene, act: Sample) {
  if (act.row.cue.stage === 'ground') {
    const target = Math.min(1.1, r.w / 408, r.h / 398);
    return Math.max(0.8, Math.min(1.92, target / r.zoom));
  }
  const w = r.w / (r.zoom * 397),
    h = r.h / (r.zoom * 343);
  // The lens already brings Buttercup forward on a long arc. Keep a
  // hand-sized prop at about 52 pixels in that distant shot, while
  // reserving the rider's approach lane and staying inside the frame.
  const reach =
    act.row.cue.stage === 'air'
      ? Math.max(1.13, Math.min(1.9, 0.52 / r.zoom))
      : 1.13;
  return Math.max(0.76, Math.min(reach, w, h));
}

/** No effect queue or wall clock. The selected course and two encore
 * sets are kept beside the pony for the life of its venue. */
export class SpecialShow {
  readonly standIns = new StandIns();
  readonly back = new Container({ label: 'special-base' });
  readonly front = new Container({ label: 'special-payoff' });
  private readonly splash = this.back.addChild(new Splash());
  private readonly cast = new Map<Booking, Puppet>();
  private active?: Puppet;
  private current?: WorldId;

  prepare(world: WorldId) {
    if (this.current && this.current !== world) {
      const old = this.cast.get(this.current);
      if (this.active === old) this.active = undefined;
      old?.destroy();
      this.cast.delete(this.current);
    }
    this.current = world;
    this.dress(world);
    this.dress('air');
    this.dress('ground');
  }

  private dress(page: Booking) {
    const sheet = scoreFor(page);
    if (!sheet || this.cast.has(page)) return;
    const cast = new Puppet(sheet);
    this.back.addChild(cast.back);
    this.front.addChild(cast.front);
    cast.back.visible = cast.front.visible = false;
    this.cast.set(page, cast);
  }

  private select(p: Puppet) {
    if (this.active === p) return;
    if (this.active)
      this.active.front.visible = this.active.back.visible = false;
    p.back.visible = p.front.visible = true;
    this.active = p;
  }

  draw(r: Scene, s: GameState) {
    const act = performanceAt(s);
    // A prefetched return trip may finish after a live launch. The state
    // on screen always wins, including an export seeking to another venue.
    if (act && this.current !== s.world) this.prepare(s.world);
    // The rig can finish loading after the optional artwork deadline.
    if (act && !this.cast.has(act.row.page)) this.dress(act.row.page);
    const puppet = act && this.cast.get(act.row.page);
    this.front.visible = this.back.visible = !!puppet;
    if (!act || !puppet) return;
    this.select(puppet);
    puppet.draw(r.textures, act, r.gentle);
    this.splash.update(
      act,
      puppet,
      r.reduced,
      r.gentle,
      r.budget.density,
      s.special?.cue?.seed ?? s.seed,
    );
    this.place(r, s, act);
  }

  private place(r: Scene, s: GameState, act: Sample) {
    const point = anchor(s, act, r.pony);
    const pull = r.reduced ? undefined : steer(s, act);
    let scale = stageSize(r, act);
    let x = point.x + (pull?.x ?? 0);
    let y = point.y + (pull?.y ?? 0);
    const w = s.wreck;
    const head =
      w?.show?.rolling && act.row.cue.stage === 'ground' ? w.headId : undefined;
    const face = head === undefined ? undefined : r.bodySprites?.get(head);
    if (face?.visible) {
      // Swing over the shoulder. Ease across the centre when the
      // muzzle swings past so a somersault never flips the prop.
      const dx = (x - face.x) / scale;
      const dy = (y - face.y) / scale;
      x += (Math.tanh(dx / 90) * 21 - 14) * scale;
      y -= (41 + Math.min(62, Math.max(0, dy + 13))) * scale;
      scale *= 0.88;
    }
    const alpha = Math.min(1, (act.row.cue.end - act.ms) / 115);
    for (const group of [this.back, this.front]) {
      group.position.set(x, y);
      group.rotation = pull?.roll ?? 0;
      leave(group, scale, alpha);
    }
  }
}
