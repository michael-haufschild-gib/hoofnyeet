import { Container, type Texture } from 'pixi.js';
import { actAt, paradeSlot, STORM, stormTime } from '../../acts/deluge';
import type { ArcadeShot } from '../../crew/sightlines';
import type { GameState } from '../../simulation';
import { Props, accident } from './props';
import { acts } from './theatre';
import { crosswind, shrapnel, kickTime, wreckTrail } from './crosswind';

interface Frame {
  reduced: boolean;
  world: { x: number; y: number };
  gentle: boolean;
  budget: { density: number };
}

/** Each approach gets a new chapter. The loupe, boss and prompts all
 * sit above the falling debris. */
export class Deluge {
  readonly view = new Container({
    label: 'unlikely-precipitation',
    visible: false,
  });
  private readonly props: Props;
  constructor(art: Record<string, Texture>) {
    this.props = new Props(art);
    this.view.addChild(this.props.view);
  }
  draw(r: Frame, s: GameState, shot?: ArcadeShot) {
    this.view.visible = false;
    const w = s.wreck;
    if (!shot || !w?.show?.bank?.untimed || r.reduced || w.time > 13.56) return;
    const density = r.budget.density;
    this.view.position.set(-r.world.x / shot.zoom, -r.world.y / shot.zoom);
    this.view.scale.set(1 / shot.zoom);
    this.view.visible = true;
    const live = (s.contentVersion ?? 0) >= 10;
    this.view.alpha = live && w.time < STORM.start ? 1 : kickTime(w.time);
    this.props.begin(shot, r.gentle, density, live);
    if (live) wreckTrail(this.props, shot, w, density, r.gentle);
    this.visitors(shot, s, w.time, live, density);
    const tap = w.show.lastTap;
    if (tap && (s.contentVersion ?? 0) < 9)
      shrapnel(this.props, shot, tap.index, w.time - tap.at, density);
    this.props.end();
  }
  private visitors(
    shot: ArcadeShot,
    s: GameState,
    time: number,
    live: boolean,
    density: number,
  ) {
    const beat = stormTime(time);
    if (!beat) return;
    const booked = paradeSlot(s.seed, beat.index, s.contentVersion);
    if (live && !booked) return;
    const clash = beat.index >= 3 && s.bill?.finale !== 'carriage';
    const a = accident(shot, s.seed, beat.index, beat.age, clash, live);
    if (!live) crosswind(this.props, a, density);
    if (booked) acts[actAt(s.seed, beat.index)[0]](this.props, a);
  }
  dispose() {
    this.props.dispose();
    this.view.destroy();
  }
}
