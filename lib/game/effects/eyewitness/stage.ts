import { Container, Sprite, type Texture } from 'pixi.js';
import type { GameState } from '../../game-state';
import type { ArcadeShot } from '../../crew/staging';
import type { XraySubject } from '../radiology';
import { centreShot, pickupTime } from '../../crew/flight';
import { lookAt, portraitMesh } from './eye';
import { Reflection } from './mirror';
import { dress, elastic, stretch } from './nerve';
import { eyePose, freeEye, crashCord } from './projection';
import { Tears } from './tears';

/** A photographer appears during the third catch. A perfect pirouette
 * takes his eye. After touchdown the same cord follows two real bodies. */
export class Eyewitness {
  readonly sky = new Container({ label: 'camera-obscura' });
  readonly leash = new Container({ label: 'yo-yo' });
  readonly globe = new Sprite({ label: 'liberated-eye', anchor: 0.5 });
  readonly iris: ReturnType<typeof portraitMesh>;
  private readonly cable: ReturnType<typeof elastic>;
  private readonly film = new Reflection();
  private readonly tears: Tears;
  private readonly nerve: Texture;
  private readonly eye: Texture;
  private readonly toy: Texture;
  constructor(art: Record<string, Texture>) {
    const { eyewitness, tongueBed, beachBall, 'eyeball-right': eye } = art;
    if (!eyewitness || !tongueBed || !eye || !beachBall)
      throw new Error('Missing eyewitness portraits.');
    this.nerve = tongueBed;
    this.eye = eye;
    this.toy = beachBall;
    this.iris = portraitMesh(eyewitness);
    this.cable = elastic(tongueBed);
    this.tears = new Tears(art);
    this.sky.addChild(this.iris, this.film, this.tears.view);
    this.leash.addChild(this.cable, this.globe);
    this.reset();
  }

  private pose(shot: ArcadeShot, s: GameState, r: XraySubject) {
    const p = eyePose(shot, s, r.reduced);
    this.sky.visible = this.iris.visible = !!p;
    if (!p) return;
    this.sky.alpha = r.reduced ? p.open : 1;
    const onCue = p.result < 0 && centreShot(s, pickupTime(s));
    lookAt(this.iris, p, onCue, r.reduced);
    this.film.reflect(r, p);
    this.tears.draw(shot, p, r.reduced, r.gentle, r.budget.density);
  }

  private flight(shot: ArcadeShot, s: GameState, r: XraySubject) {
    const ball = freeEye(shot, s, r.reduced);
    this.leash.visible = this.globe.visible = !!ball;
    if (!ball) return;
    const { x, y, size, angle, alpha } = ball;
    this.globe.texture = r.gentle ? this.toy : this.eye;
    this.globe.position.set(x, y);
    this.globe.rotation = angle;
    this.globe.setSize(size, size);
    this.leash.alpha = alpha;
    stretch(
      this.cable,
      ball,
      s.phaseTime,
      0,
      Math.min(8, size * 0.096),
      r.reduced,
    );
  }

  private crash(shot: ArcadeShot, s: GameState, r: XraySubject) {
    const w = s.wreck;
    if (!w?.eye) return this.reset();
    const cord = crashCord(shot, w);
    this.leash.visible = !!cord;
    this.globe.visible = this.sky.visible = false;
    if (!cord) return;
    this.leash.alpha = 1;
    const width = Math.min(11, Math.max(3.5, 10 * shot.zoom));
    stretch(this.cable, cord, w.time, w.eye.winds, width, r.reduced);
  }

  /** The cable stage is already in screen coordinates inside the world. */
  draw(shot: ArcadeShot, s: GameState, r: XraySubject) {
    if (!s.crew?.witness) return this.reset();
    dress(this.cable, this.nerve, r.gentle);
    if (s.phase !== 'flight') return this.crash(shot, s, r);
    this.pose(shot, s, r);
    this.flight(shot, s, r);
  }

  reset() {
    this.sky.visible =
      this.leash.visible =
      this.iris.visible =
      this.globe.visible =
        false;
  }

  /** WeatherStage owns the warmed shader and Sky mesh, this strip is ours. */
  dispose() {
    this.cable.geometry.destroy(true);
  }
}
