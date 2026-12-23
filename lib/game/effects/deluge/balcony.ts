import type { Container, Renderer, Texture } from 'pixi.js';
import type { CrashFrame } from '../../catalogue/wreck';
import type { ArcadeShot } from '../../crew/sightlines';
import type { GameState } from '../../game-state';
import { ActLayer } from '../act-layer';
import { Players } from '../gear/players';
import { secondHelpings } from './ambush/encore';
import { Ambush } from './ambush/bite';
import { BloodJet } from './jet';
import { Sling } from './sling';
import { beforeLanding, bedShot, type LaunchLens } from './prefall';
import { bloodbath } from './bloodbath';
import { castaway } from './turn';
import { Playhouse } from './print';
import { Splatter } from '../splatter/splatter';
import { FluidPool } from '../splatter/pool';

/** Minimum camera and display state shared by the landing layers. */
export interface DelugeFrame extends Partial<LaunchLens> {
  reduced: boolean;
  gentle: boolean;
  world: { x: number; y: number };
  budget: { density: number };
  anatomy?: { readonly ribs?: Container };
}

function socket(shot: ArcadeShot, w: CrashFrame, r: DelugeFrame) {
  const z = shot.zoom;
  const body = w.tumble && r.anatomy?.ribs;
  const x = body ? r.world.x + body.x * z : shot.x;
  const y = body ? r.world.y + body.y * z : shot.y;
  const size = body ? body.scale.x * z : Math.max(0.72, z);
  return { x, y, scale: size, floor: r.world.y };
}

/** Backstage and the lens share a clock but sit on opposite sides of the
 * rig. Everything on the lens peels off before the foot crosses the frame. */
export class Balcony {
  readonly stock: Playhouse;
  readonly jet = new BloodJet();
  readonly splatter = new Splatter();
  private readonly mouth = new Ambush();
  readonly sling = new Sling();
  readonly stage: Players;
  readonly lens = new ActLayer({ label: 'splash-zone', visible: false });
  private readonly near: Players;
  private readonly stains = new FluidPool(3);
  constructor(art: Record<string, Texture>) {
    this.stock = new Playhouse(art);
    this.stage = new Players(this.stock.art);
    this.near = new Players(this.stock.art);
    this.stage.view.label = 'hecklers';
    this.near.view.label = 'flying-sauces';
    this.lens.addChild(this.stains.view, this.near.view, this.mouth.view);
  }
  prepare(renderer: Renderer) {
    this.sling.prepare(renderer);
    this.splatter.prepare(renderer);
  }
  approach(r: DelugeFrame, s: GameState, shot?: ArcadeShot) {
    const { pony, w, h, zoom } = r;
    if (!pony || !w || !h || !zoom) return false;
    this.lens.show();
    this.lens.alpha = 1;
    this.lens.position.set(-r.world.x / zoom, -r.world.y / zoom);
    this.lens.scale.set(1 / zoom);
    this.stage.view.visible = true;
    this.sling.view.visible = false;
    const frame = { pony, w, h, zoom, world: r.world };
    this.splatter.bed(s, bedShot(frame));
    this.stage.begin(r.budget.density, r.gentle, 0, frame);
    this.near.begin(r.budget.density, r.gentle, 0, frame);
    this.stains.begin();
    beforeLanding(
      this.stage,
      this.near,
      this.stains,
      this.jet,
      this.mouth,
      frame,
      s,
      shot,
    );
    this.near.end();
    this.stains.end();
    this.stage.end();
    return true;
  }
  /** Returns how far both sides of the stage have dropped by now. */
  mark(shot: ArcadeShot, w: CrashFrame, r: DelugeFrame) {
    const { density } = r.budget;
    this.mouth.view.visible = false;
    this.splatter.hide();
    const close = w.show?.stomp;
    const age = close ? w.time - close.at : 0;
    this.lens.show();
    // The boot shakes everybody off.
    const drop = (age * age * 26 * shot.h) / shot.zoom;
    this.lens.alpha = 1;
    this.stage.begin(density, r.gentle, 0, shot);
    this.near.begin(density, r.gentle, 0, shot);
    this.stains.begin();
    this.lens.position.set(
      -r.world.x / shot.zoom,
      drop - r.world.y / shot.zoom,
    );
    this.lens.scale.set(1 / shot.zoom);
    this.stage.view.visible = true;
    return drop;
  }
  draw(shot: ArcadeShot, s: GameState, w: CrashFrame, r: DelugeFrame) {
    const b = socket(shot, w, r);
    this.jet.draw(this.stage, shot, b, w, s.seed);
    this.sling.draw(this.stage, s, b);
    bloodbath(this.stage, this.near, this.stains, this.splatter, shot, b, w, s);
    castaway(this.near, shot, w, s.seed);
    secondHelpings(this.near, shot, s, w, this.mouth);
    this.near.end();
    this.stains.end();
    this.stage.end();
  }
  park() {
    this.lens.park();
    this.stage.view.visible = false;
    this.sling.view.visible = false;
    this.jet.view.visible = false;
    this.splatter.hide();
    this.mouth.view.visible = false;
  }
  dispose() {
    this.sling.dispose();
    this.splatter.dispose();
    this.jet.dispose();
    this.mouth.view.destroy();
    this.stage.dispose();
    this.near.dispose();
    this.stains.dispose();
    this.lens.destroy();
    this.stock.dispose();
  }
}
