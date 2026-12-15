import { PONY_BODY_Y } from '../../art/geometry';
import {
  PHYSICS,
  TRACK,
  trampolineDip,
  type GameState,
} from '../../game-state';

/** Logical canvas and final world transform, including any camera kick. */
export interface SceneryCamera {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
}

function project(
  target: Float32Array,
  camera: SceneryCamera,
  span: number,
  x: number,
  y: number,
) {
  target[0] = (camera.world.x + x * camera.zoom) / span;
  target[1] = (camera.world.y + y * camera.zoom) / span;
}

// A recording keeps the exact distance off centre but not which side.
// Use the short stretch travelled since release to recover the side. Bound
// the estimate to that strike range even when the player flaps immediately.
function bedX(s: GameState) {
  const extent = (1 - s.quality) * (TRACK.width / 2);
  const offset = s.x - s.vx * s.phaseTime - TRACK.trampoline;
  return TRACK.trampoline + Math.max(-extent, Math.min(extent, offset));
}

function guestLift(s: GameState) {
  const pass = s.crew?.last;
  if (!pass?.points) return 0;
  const age = s.phaseTime - pass.at;
  if (age < 0 || age > 0.55) return 0;
  const gain = pass.stampede ? 0.64 : pass.perfect ? 0.38 : 0.2;
  return gain * Math.sin((Math.PI * age) / 0.55);
}

/**
 * Positions the pressure front and the pony's wake in a common isotropic
 * space. One unit spans the shorter side, enlarged for extreme aspect ratios.
 * Both vectors are borrowed directly by WebGL. Sampling is independent of
 * the last rendered frame, including when a recording seeks across a strike.
 */
export class SceneryMotion {
  readonly pulse = new Float32Array(4);
  readonly wake = new Float32Array(4);
  span = 1;

  /** Return whether this exact frame needs anything beyond the original art. */
  sample(camera: SceneryCamera, s: GameState) {
    const { w, h } = camera;
    this.span = Math.max(1, Math.min(w, h), Math.max(w, h) * 0.55);
    this.pulse.fill(0);
    this.wake.fill(0);
    if (s.phase === 'compression') {
      const load = trampolineDip(s) / TRACK.compressionDepth;
      project(this.pulse, camera, this.span, s.x, s.y);
      this.pulse[2] = 0.18 + 0.075 * load;
      this.pulse[3] = -0.33 * load;
      return load > 0.001;
    }
    if (s.phase === 'flight') return this.airborne(camera, s);
    if (s.phase === 'landing' || s.phase === 'replay')
      return this.impact(camera, s);
    return false;
  }

  private airborne(camera: SceneryCamera, s: GameState) {
    const altitude = Math.max(
      0,
      (-s.y - 200) / (-PHYSICS.jetstreamAltitude - 200),
    );
    const speed = Math.min(1, Math.max(0, s.vx / 900));
    const drag = altitude * (0.44 + 0.28 * speed + s.flapPose + guestLift(s));
    if (drag > 0.001) {
      project(this.wake, camera, this.span, s.x, s.y + PONY_BODY_Y);
      this.wake[2] = (s.phaseTime * 9) % (2 * Math.PI);
      this.wake[3] = Math.min(1.5, drag);
    }
    const launch = this.strike(
      camera,
      bedX(s),
      TRACK.surface,
      s.phaseTime / 0.86,
      0.62 + 0.32 * s.quality,
    );
    return launch || drag > 0.001;
  }

  private impact(camera: SceneryCamera, s: GameState) {
    const time = s.wreck?.time ?? s.phaseTime;
    const show = s.wreck?.show;
    const hit = show?.stomp?.strike;
    if (hit)
      return this.strike(
        camera,
        hit.x,
        hit.y,
        (time - hit.at) / 1.12,
        0.78 + 0.47 * hit.energy,
      );
    const tap = show?.lastTap;
    if (tap && !show?.bank?.untimed && tap.grade !== 'early')
      return this.strike(
        camera,
        tap.x,
        tap.y,
        (time - tap.at) / 0.75,
        tap.grade === 'perfect' ? 0.94 : 0.56,
      );
    const weight = Math.min(1.1, 0.25 + s.impactSpeed / 1330);
    return this.strike(camera, s.impactX, 0, time / 0.96, weight);
  }

  private strike(
    camera: SceneryCamera,
    x: number,
    y: number,
    progress: number,
    weight: number,
  ) {
    if (progress <= 0 || progress >= 1) return false;
    // The player may run the contact out of shot within a quarter second.
    // Let the nearer arc keep rolling over the flat until a hard camera cut.
    const px = camera.world.x + x * camera.zoom;
    const travel =
      Math.max(0, camera.w * 0.12 - Math.min(px, camera.w - px)) / this.span;
    if (travel >= 1.8) return false;
    project(this.pulse, camera, this.span, x, y);
    this.pulse[2] = 0.055 + progress * 1.72 + travel;
    const decay = Math.max(0, (progress - 0.4) / 0.6);
    const release = 1 - decay * decay * (3 - 2 * decay);
    this.pulse[3] =
      weight * Math.min(1, progress * 13, (1.8 - travel) * 2) * release;
    return true;
  }
}
