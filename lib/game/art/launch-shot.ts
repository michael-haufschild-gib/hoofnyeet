import { TRACK, jumpTarget, type GameState } from '../game-state';
import { smoothStep } from '../weather/clock';
import type { CameraFrame, RigBounds } from './framing';

// Clearance above the road for the fully extended launch rig.
function releaseHeight(s: GameState, hat: boolean) {
  const head = 264 + (s.equipment.includes('long') ? 80 : 0) + (hat ? 54 : 0);
  const ring =
    s.ability === 'ghost' && s.equipment.includes('ghostly') ? 324 : 0;
  return Math.max(head, ring, s.equipment.includes('wings') ? 292 : 0);
}

/** Sky in world units above the road for the first airborne pose. Open
 * the lens over the end of compression as the wings and neck unfold.
 * The hat allowance includes tall crowns and the party cone. */
export function releaseCover(s: GameState, hat: boolean) {
  if ((s.contentVersion ?? 0) < 11) return 0;
  const bed = s.phase === 'compression';
  if (!bed && (s.phase !== 'flight' || s.phaseTime >= 0.5)) return 0;
  const height = releaseHeight(s, hat);
  // Let the horse take up the space. Pushing straight back in as the
  // tall silhouette folds would double the apparent spring recoil.
  if (!bed) return height * (1 - smoothStep(0.22, 0.5, s.phaseTime));
  return height * Math.exp(1.55 * (s.phaseTime - TRACK.compressionTime));
}

/** Highest world row the lens should reserve for the first rebound.
 * A shallow descent can otherwise fill the whole phone with the pony. */
export function descentRoom(s: GameState) {
  if ((s.contentVersion ?? 0) < 11) return 0;
  // A missed hop is followed by a short kick even on a still landing.
  const miss = s.phase === 'approach' && s.launchSpan === undefined;
  if ((miss && s.vy > 0) || (s.failed && !s.wreck?.show)) return -240;
  if (s.phase !== 'flight' || !s.crew) return 0;
  return s.vy > 0 ? -200 - Math.min(65, s.vy * 0.1) : 0;
}

/** Last runway position in world units before tracking begins.
 * On a miss, advance the sightline past the bed to follow the rider. */
export function watchRunway(
  s: GameState,
  target: { x: number },
  previous: CameraFrame | null,
) {
  if ((s.contentVersion ?? 0) < 11) return undefined;
  if (s.phase === 'runup' || s.phase === 'compression') return s.x;
  if (s.phase !== 'approach' || s.launchSpan !== undefined) return undefined;
  target.x = Math.max(s.x + s.vx * 0.14, previous?.x ?? s.x);
  return s.x;
}

/** Blends toward the launch framing as the pony closes on the trampoline. */
export function applyLaunchFraming(
  s: GameState,
  width: number,
  available: number,
  target: { zoom: number; x: number },
  rig?: RigBounds,
) {
  const cue = jumpTarget(s);
  const lead = Math.max(0, Math.min(1, (s.x - (cue.start - 500)) / 400));
  const launchLeft = Math.min(s.x + (rig?.left ?? -85) - 25, cue.start - 25);
  const launchRight = TRACK.trampoline + 165;
  const launchZoom = Math.min(
    target.zoom,
    Math.max(1, width - 40) / Math.max(260, launchRight - launchLeft),
    available / 215,
  );
  return {
    zoom: target.zoom * Math.pow(launchZoom / target.zoom, lead),
    x: target.x + ((launchLeft + launchRight) / 2 - target.x) * lead,
  };
}

/** Move the shot from its usual sightline (0) to a centred spring close-up
 * (1). Use the viewport width and usable height in pixels to limit zoom. */
export function spotlight(
  target: { zoom: number; x: number },
  s: GameState,
  amount: number,
  width: number,
  available: number,
) {
  if (!amount) return;
  // Open the lens *before* the neck uncoils. On a short phone the
  // silhouette can grow 45 world units in the final 40 ms alone.
  const rise =
    s.phase === 'compression' ? smoothStep(0.08, 0.36, s.phaseTime) : 0;
  const span = s.phase === 'flight' ? 251 + 179 * s.phaseTime : 194 + 73 * rise;
  const close = Math.min(1.78, width / 350, available / span);
  target.zoom += (close - target.zoom) * amount;
  const centre = s.phase === 'flight' ? s.x : (s.x + TRACK.trampoline) / 2;
  target.x += (centre - target.x) * amount;
}
