import { Road } from './road';
import type { Renderer, Texture } from 'pixi.js';
import { actAt, paradeSlot, STORM, stormTime } from '../../acts/deluge';
import type { CrashFrame } from '../../catalogue/wreck';
import type { ArcadeShot } from '../../crew/sightlines';
import type { GameState } from '../../simulation';
import { ActLayer } from '../act-layer';
import { Props, accident } from './props';
import { acts } from './theatre';
import { crosswind, shrapnel, kickTime, wreckTrail } from './crosswind';
import { Balcony, type DelugeFrame } from './balcony';
import { catchMe, promenade } from './turn';

function entering(r: DelugeFrame, s: GameState) {
  if (r.gentle || r.reduced || s.failed || (s.contentVersion ?? 0) < 11)
    return false;
  return (
    s.phase === 'runup' ||
    s.phase === 'approach' ||
    s.phase === 'compression' ||
    s.phase === 'flight'
  );
}

function departed(w: CrashFrame, shot: ArcadeShot) {
  if (!w.show?.rolling) return w.time > 13.56;
  const shoe = w.show.stomp;
  return shot.cutaway !== undefined || (!!shoe && w.time - shoe.at >= 0.21);
}

/** Each approach gets a new chapter. The loupe, boss and prompts all
 * sit above the falling debris. */
export class Deluge {
  readonly view = new ActLayer({
    label: 'unlikely-precipitation',
    visible: false,
  });
  readonly balcony: Balcony;
  readonly road: Road;
  private readonly props: Props;
  constructor(art: Record<string, Texture>) {
    this.props = new Props(art);
    this.balcony = new Balcony(art);
    this.road = new Road(this.balcony.stock.art);
    this.view.addChild(
      this.props.view,
      this.balcony.splatter.view,
      this.balcony.jet.view,
      this.balcony.sling.view,
      this.balcony.stage.view,
    );
  }
  prepare(renderer: Renderer) {
    this.props.prepare(renderer);
    this.balcony.prepare(renderer);
  }
  draw(r: DelugeFrame, s: GameState, shot?: ArcadeShot) {
    this.road.draw(r, s.wreck, shot, s.seed);
    if (entering(r, s) && this.balcony.approach(r, s, shot)) {
      this.view.show();
      this.view.position.copyFrom(this.balcony.lens.position);
      this.view.scale.copyFrom(this.balcony.lens.scale);
      this.props.view.visible = false;
      this.view.alpha = 1;
      return;
    }
    this.props.view.visible = true;
    const w = s.wreck;
    if (!shot || !w?.show?.bank?.untimed || r.reduced || departed(w, shot)) {
      this.balcony.park();
      return this.view.park();
    }
    const density = r.budget.density;
    this.view.position.set(-r.world.x / shot.zoom, -r.world.y / shot.zoom);
    this.view.scale.set(1 / shot.zoom);
    this.view.show();
    this.paint(r, shot, s, w, density);
  }
  private paint(
    r: DelugeFrame,
    shot: ArcadeShot,
    s: GameState,
    w: CrashFrame,
    density: number,
  ) {
    const live = (s.contentVersion ?? 0) >= 10;
    if (w.show?.rolling) {
      this.view.alpha = 1;
      this.view.y += this.balcony.mark(shot, w, r);
    } else {
      this.balcony.park();
      this.view.alpha = live && w.time < STORM.start ? 1 : kickTime(w.time);
    }
    this.props.begin(shot, r.gentle, density, live);
    if (live) wreckTrail(this.props, shot, w, density, r.gentle);
    if (w.road) this.audience(r, shot, s, w);
    else this.visitors(shot, s, w.time, live, density);
    this.tap(shot, s, w, density);
    this.props.end();
    if (w.show?.rolling) this.balcony.draw(shot, s, w, r);
  }
  private audience(
    r: DelugeFrame,
    shot: ArcadeShot,
    s: GameState,
    w: CrashFrame,
  ) {
    const g = w.road?.guest;
    if (!g) return;
    const h = g.hit;
    if (h && h.victim === undefined) return;
    const age = h
      ? STORM.hit + w.time - h.at
      : Math.min(STORM.hit - 0.01, (w.time - g.at) * 1.39);
    const a = accident(shot, s.seed, g.index, age, g.index >= 3, true);
    promenade(a, shot, s, g.index);
    if (h) {
      a.x = r.world.x + (h.x + h.drift * a.t * 0.83) * shot.zoom;
      a.y = r.world.y + h.y * shot.zoom;
    }
    catchMe(this.balcony.stage, shot, a, s.seed, g.index);
  }

  private tap(shot: ArcadeShot, s: GameState, w: CrashFrame, density: number) {
    const tap = w.show?.lastTap;
    const version = s.contentVersion ?? 0;
    if (tap && (version < 9 || version >= 11))
      shrapnel(this.props, shot, tap.index, w.time - tap.at, density);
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
    if (s.wreck?.show?.rolling) {
      promenade(a, shot, s, beat.index);
      catchMe(this.balcony.stage, shot, a, s.seed, beat.index);
    }
    if (!live || (s.contentVersion ?? 0) >= 11)
      crosswind(this.props, a, density);
    if (booked) acts[actAt(s.seed, beat.index)[0]](this.props, a);
  }
  dispose() {
    this.road.dispose();
    this.props.dispose();
    this.balcony.dispose();
    this.view.destroy();
  }
}
