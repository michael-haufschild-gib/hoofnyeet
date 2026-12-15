import { SpringMark } from '../effects/gallop/grade';
import { Container, type Texture } from 'pixi.js';
import type { Eyewitness } from '../effects/eyewitness/stage';
import type { XraySubject } from '../effects/radiology';
import type { GameState } from '../simulation';
import type { Invasion } from '../effects/invasion/stage';
import type { OperaTheatre } from '../effects/opera/stage';
import type { OperatingTheatre } from '../effects/surgery/stage';
import { PinballStage } from '../effects/pinball/stage';
import type { ArcadeShot, TouchZones } from './sightlines';
import { BossCam, bossScreen } from './boss-cam';
import { Encore } from './encore';
import { BigFinish } from './stomp';
import { Parade } from './parade';

interface Theater extends XraySubject {
  w: number;
  h: number;
  hudInset: number;
  captionInset: number;
  zoom: number;
  framing: { subjectZoom?: number; loupe?: number } | null;
  world: Container;
}

function castCeiling(r: Theater, buttons?: TouchZones) {
  const edge = Math.min(r.h * 0.45, r.hudInset);
  if (!buttons || r.w >= r.h) return edge;
  return Math.max(edge, Math.min(buttons.bottom + 3, r.h * 0.51));
}

function stageShot(
  r: Theater,
  s: GameState,
  active: TouchZones | undefined,
  cutaway?: number,
): ArcadeShot {
  const { world, zoom } = r;
  const buttons = s.wreck ? active : undefined;
  return {
    w: r.w,
    h: r.h,
    top: castCeiling(r, buttons),
    cutaway,
    buttons,
    bottom: r.h - r.captionInset - 8,
    x: world.x + (s.wreck?.focusX ?? r.pony.x) * zoom,
    y: world.y + (s.wreck?.focusY ?? r.pony.y) * zoom,
    zoom,
    subjectZoom: r.framing?.subjectZoom,
    loupe: r.framing?.loupe,
  };
}

/** The crew reads only the actual shot and recorded game state, including in exports. */
export class ArcadeCast {
  buttons?: TouchZones;
  gauge?: (s: GameState) => void;
  follow?: (shot: ArcadeShot, s: GameState) => void;
  lastShot?: ArcadeShot;
  invasion?: Invasion;
  opera?: OperaTheatre;
  surgery?: OperatingTheatre;
  witness?: Eyewitness;
  readonly overlay = new Container({ label: 'crew' });
  readonly finish: BigFinish;
  readonly boss: BossCam;
  readonly encore = new Encore();
  readonly parade: Parade;
  private readonly table: PinballStage;
  private readonly launch = new SpringMark();
  constructor(art: Record<string, Texture>) {
    this.table = new PinballStage(art);
    this.parade = new Parade(art);
    this.boss = new BossCam(art);
    this.finish = new BigFinish(art);
    this.overlay.addChild(
      this.table.view,
      this.parade.front,
      this.encore.view,
      this.boss.view,
      this.boss.stamp,
      this.finish.view,
      this.launch.view,
    );
    this.reset();
  }

  /** The wake lives inside the world, in front of props but behind the pony. */
  draw(r: Theater, s: GameState, cutaway?: number) {
    this.invasion?.firstPaint(s.bill);
    this.gauge?.(s);
    const ready = !!(s.crew || s.wreck?.show || s.wreck?.bossHit);
    if (!ready) this.reset();
    this.launch.draw(r, s);
    if (!ready && !(this.follow && s.phase === 'runup')) return;
    const shot = stageShot(r, s, this.buttons, cutaway);
    this.lastShot = shot;
    this.follow?.(shot, s);
    if (ready) this.perform(r, s, shot);
  }

  private perform(r: Theater, s: GameState, shot: ArcadeShot) {
    const { world, zoom, budget, reduced } = r;
    const wake = this.parade.wake;
    wake.position.set(-world.x / zoom, -world.y / zoom);
    wake.scale.set(1 / zoom);
    if (this.witness) {
      this.witness.leash.position.copyFrom(wake.position);
      this.witness.leash.scale.copyFrom(wake.scale);
      this.witness.draw(shot, s, r);
    }
    this.parade.draw(shot, s, reduced, budget.density);
    this.opera?.draw(shot, s.wreck, world.y, reduced, budget.density);
    const edge = this.pinball(shot, s, r);
    this.encore.draw(shot, s.wreck, reduced, budget.density, edge);
    this.finish.draw(shot, s.world, s.wreck, reduced, budget.density);
    if (s.wreck && s.boss)
      this.boss.draw(
        shot,
        s.wreck,
        reduced,
        s.world,
        r.gentle,
        s.contentVersion,
      );
    else this.boss.reset();
    this.invasion?.draw(shot, s, r, this.boss);
    if (this.surgery) this.operate(shot, s, reduced, this.surgery);
  }

  private pinball(shot: ArcadeShot, s: GameState, r: Theater) {
    const table = s.wreck?.show?.pinball;
    return this.table.draw(
      shot,
      table,
      s.wreck?.time ?? 0,
      r.reduced,
      r.gentle,
      table && s.boss ? bossScreen(shot) : undefined,
    );
  }

  private operate(
    shot: ArcadeShot,
    s: GameState,
    reduced: boolean,
    stage: OperatingTheatre,
  ) {
    if (!s.wreck?.show?.surgery) return stage.reset();
    stage.view.position.copyFrom(this.parade.wake.position);
    stage.view.scale.copyFrom(this.parade.wake.scale);
    const tv = this.boss.view;
    const below = tv.visible && tv.x < shot.x ? tv.y + tv.scale.y * 88 : 0;
    stage.draw(shot, s.wreck, reduced, below);
  }

  /** Invalidate old lettering after context loss. */
  restoreGraphics() {
    this.launch.restoreGraphics();
    this.table.restoreGraphics();
    this.parade.restoreGraphics();
    this.invasion?.restoreGraphics();
    this.opera?.restoreGraphics();
    this.encore.restoreGraphics();
    this.boss.restoreGraphics();
    this.finish.award.unload();
  }

  /** Hide every stage before a rerun or a jump in the timeline. */
  reset() {
    this.launch.view.visible = false;
    this.lastShot = undefined;
    this.table.reset();
    this.surgery?.reset();
    this.invasion?.reset();
    this.witness?.reset();
    this.opera?.reset();
    this.parade.reset();
    this.boss.reset();
    this.encore.view.visible = this.finish.view.visible = false;
  }
}
