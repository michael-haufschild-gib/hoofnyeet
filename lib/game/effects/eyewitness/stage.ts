import { Container, Sprite, type Texture } from 'pixi.js';
import type { GameState } from '../../game-state';
import type { ArcadeShot } from '../../crew/staging';
import { descentProgress } from '../motion/descent';
import { smoothStep } from '../../weather/clock';
import type { XraySubject } from '../radiology';
import { centreShot, pickupTime } from '../../crew/flight';
import { lookAt, portraitMesh } from './eye';
import { Reflection } from './mirror';
import { dress, elastic, stretch } from './nerve';
import { eyePose, freeEye, crashCord, type EyePose } from './projection';
import { Tears } from './tears';

// On a short flight a miss can leave only half a second for the
// duck to appear. Bring the tear to its crest in the remaining space.
// The catch, its verdict and the surrounding blink stay on their marks.
function lastLook(p: EyePose, descent: number, reduced: boolean) {
  if (!p.won && p.result > 0 && p.result < 0.43 && descent > 0.3) {
    const rush = smoothStep(0.3, 0.63, descent);
    const crest = 0.43 * (1 - (1 - p.result / 0.43) ** 3);
    p.result += (crest - p.result) * rush;
    p.tear = smoothStep(0.071, 0.43, p.result);
  }
  const exit = smoothStep(0.68, 0.96, descent);
  p.open *= 1 - exit;
  if (!reduced) p.blink += (1 - p.blink) * exit;
  return exit;
}

// The spring takes over 120 units behind the driver and 112 above
// it (trailingEye in crash/optic-nerve). Pull the balloon down to that
// socket while the pony is still airborne, including on a backwards seek.
function reel(
  shot: ArcadeShot,
  ball: NonNullable<ReturnType<typeof freeEye>>,
  descent: number,
) {
  const pull = smoothStep(0.37, 0.99, descent);
  if (!pull) return;
  const { x, y, zoom } = shot;
  // The pupil watches its tether as the rider finishes the last roll.
  const gaze = Math.atan2(y - ball.y, x - ball.x);
  ball.angle += (gaze - ball.angle) * smoothStep(0.37, 0.68, descent);
  ball.x += (x - 120 * zoom - ball.x) * pull;
  ball.y += (y - 112 * zoom - ball.y) * pull;
  ball.root.x += (x - ball.root.x) * pull;
  ball.root.y += (y - ball.root.y) * pull;
  ball.size += (106 * zoom - ball.size) * pull;
  ball.angle *= 1 - pull;
}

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

  private pose(
    shot: ArcadeShot,
    s: GameState,
    r: XraySubject,
    descent: number,
  ) {
    const p = eyePose(shot, s, r.reduced);
    const exit = p ? lastLook(p, descent, r.reduced) : 1;
    this.sky.visible = this.iris.visible = exit < 1;
    if (!p || !this.sky.visible) return;
    this.sky.alpha = r.reduced ? p.open : 1 - exit;
    const onCue = p.result < 0 && centreShot(s, pickupTime(s));
    lookAt(this.iris, p, onCue, r.reduced);
    this.film.reflect(r, p);
    this.tears.draw(shot, p, r.reduced, r.gentle, r.budget.density);
  }

  private flight(
    shot: ArcadeShot,
    s: GameState,
    r: XraySubject,
    descent: number,
  ) {
    const ball = freeEye(shot, s, r.reduced);
    this.leash.visible = this.globe.visible = !!ball;
    if (!ball) return;
    reel(shot, ball, descent);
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
    const descent = descentProgress(s);
    this.pose(shot, s, r, descent);
    this.flight(shot, s, r, descent);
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
