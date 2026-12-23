import { stuntArt } from './aerial';
import { signature } from '../../equipment/second';
import { Container, type Renderer, type Texture } from 'pixi.js';
import type { ArcadeShot } from '../../crew/sightlines';
import type { GameState } from '../../game-state';
import type { GearCue } from '../../equipment/cues';
import { billing, hasPlate, performance, sequence, type Stage } from './motion';
import { Players } from './players';
import { Screen } from './screen';
import { STUNTS } from './signatures';
import { dessert } from './receipts';
import { contraption } from './attachments';
import { Sky } from '../sky/stage';

interface Frame {
  world: { x: number; y: number };
  reduced: boolean;
  gentle: boolean;
  scene: Container;
  budget: { density: number };
}

function cuesFor(s: GameState) {
  return s.wreck ? s.wreck.gearCues : s.gearCues;
}

function companion(list: readonly GearCue[], now: number) {
  for (let i = list.length - 1; i >= 0; i--) {
    const c = list[i];
    if (!c) continue;
    if (now - c.at > 1.33) break;
    if (c.at <= now && hasPlate(c.item)) return c;
  }
  return;
}

/** How often this power has been performed before, from a different first
 * print each run. */
function encores(s: GameState, cue: GearCue) {
  const earlier = cuesFor(s)?.filter(
    (c) => c.item === cue.item && c.at < cue.at,
  );
  return (Math.abs(s.seed) % 4) + (earlier?.length ?? 0);
}

/** Controlled by immutable physical receipts. The live game, GIF/WebM
 * exporter and a scrubbed replay use precisely the same drawing path. */
export class GearShow {
  readonly view = new Container({ label: 'equipment-stage' });
  private readonly actors: Players;
  readonly props: Players;
  private readonly stage = new Screen();
  private readonly sky: Sky;

  constructor(art: Record<string, Texture>) {
    this.actors = new Players(art);
    this.props = new Players(art);
    this.sky = new Sky(art);
    this.view.addChild(this.stage.view, this.actors.view);
  }
  prepare(renderer: Renderer, ability: string) {
    this.stage.prepare(renderer, ability);
  }
  restoreGraphics() {
    this.stage.restoreGraphics();
  }
  draw(r: Frame, s: GameState, shot?: ArcadeShot) {
    this.stage.begin(r.scene);
    if (!shot || shot.cutaway !== undefined || s.wreck?.show?.stomp)
      return this.reset();
    this.props.view.visible = false;
    this.view.visible = false;
    this.paint(
      r,
      s,
      shot,
      s.phase === 'flight' && s.flipActive && !!signature(s),
    );
  }
  private paint(r: Frame, s: GameState, shot: ArcadeShot, active: boolean) {
    const w = s.wreck;
    const cues = cuesFor(s);
    const now = w?.time ?? s.time;
    const last = cues?.[cues.length - 1];
    const lit = last && now - last.at <= 1.34;
    const airborne = this.sky.draw(this.view, r, s, shot);
    if (!active && !lit && !airborne) return;
    this.view.position.set(-r.world.x / shot.zoom, -r.world.y / shot.zoom);
    this.view.scale.set(1 / shot.zoom);
    this.view.visible = true;
    this.actors.begin(r.budget.density, r.gentle);
    if (!active && !lit) return this.actors.end();
    const d = billing(shot, !w);
    if (active) {
      const props = this.props;
      props.view.visible = true;
      props.view.position.copyFrom(this.view.position);
      props.view.scale.copyFrom(this.view.scale);
      props.begin(r.budget.density, r.gentle);
      stuntArt(this.actors, props, d, s, r.reduced, r.world.y);
      props.end();
    }
    if (lit && cues) this.animate(d, cues, s, now, r.reduced);
    this.actors.end();
  }
  private animate(
    d: Stage,
    cues: readonly GearCue[],
    s: GameState,
    now: number,
    reduced: boolean,
  ) {
    const crash = !!s.wreck;
    if (reduced) {
      const last = cues[cues.length - 1];
      if (last) this.still(d, last);
      return;
    }
    const star = crash ? companion(cues, now) : undefined;
    const hasPower = star
      ? this.stunt(d, star, now - star.at, encores(s, star))
      : false;
    sequence(cues, now, (cue, age, rank) => {
      if (!crash) return contraption(this.actors, d, cue, age, rank);
      dessert(this.actors, d, cue, age, rank, hasPower);
    });
  }
  private still(d: Stage, cue: GearCue) {
    this.actors.print('gear/' + cue.item, d.ax, d.ay, d.px * 0.62);
  }
  private stunt(d: Stage, cue: GearCue, age: number, encore: number) {
    const id = cue.item;
    if (!hasPlate(id)) return false;
    const frame = performance(id, age);
    if (!frame) return false;
    const { density, gentle } = this.actors;
    if (density >= 0.52)
      this.stage.show(id, d, frame, cue.intensity, gentle, encore);
    STUNTS[id](this.actors, d, frame, cue.intensity);
    return true;
  }
  reset() {
    this.sky.reset();
    this.props.view.visible = false;
    this.view.visible = false;
  }
  dispose() {
    this.sky.dispose();
    this.stage.dispose();
    this.actors.dispose();
    this.props.dispose();
    this.view.destroy();
  }
}
