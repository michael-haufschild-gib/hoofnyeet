import { frameGame, type RigBounds } from '../camera';
import { synergies } from '../content';
import { GROUND_Y } from '../art/geometry';
import { flightLens } from '../art/framing';
import { elapsed } from '../weather/clock';
import { dressesHorse } from '../weather/windfall';
import { roadLift } from './wreck/entry';
import { poseHorse } from './pony-rig';
import type { GameState } from '../simulation';
import type { RenderStage } from './layers';

/**
 * Poses the pony and measures the painted rig in world units around `ponyX`.
 *
 * Returns nothing during a wreck, where loose body parts rather than the rig
 * decide the shot. The title pose is taken at a fixed spot so the menu can
 * share the width.
 */
export function poseSubject(
  r: RenderStage,
  s: GameState,
  time: number,
  crash: boolean,
  title: boolean,
  ponyX: number,
): Required<RigBounds> | undefined {
  // A wreck has its own head and costume. Only the airborne bowler and
  // whiskers can still need the old rig's hinge angles on a replay seek.
  if (crash && !dressesHorse(false, elapsed(time, s.weather?.reversal))) return;
  poseHorse(r, title ? { ...s, x: ponyX, y: 0 } : s, time);
  if (crash) return undefined;
  // Read the posed artwork, including wing tips and hat rims. Converting
  // back through the world cancels the previous frame's camera transform.
  const bounds = r.pony.getBounds();
  const topLeft = r.world.toLocal({ x: bounds.minX, y: bounds.minY });
  const bottomRight = r.world.toLocal({
    x: bounds.maxX,
    y: bounds.maxY,
  });
  // Inverting the preceding camera introduces sub-pixel floating-point
  // noise. Canonicalize the world-space bounds before fitting the next
  // camera so paused/replayed hats cannot toggle a rasterization edge.
  const stable = (value: number) => Math.round(value * 10000) / 10000;
  const bottom = stable(bottomRight.y - (title ? 0 : s.y));
  const lift = Math.max(0, roadLift(s, bottom));
  return {
    left: stable(topLeft.x - ponyX),
    right: stable(bottomRight.x - ponyX),
    top: stable(topLeft.y - (title ? 0 : s.y) - lift),
    bottom,
  };
}

function xrayAge(r: RenderStage, s: GameState, time: number) {
  if (r.gentle || !r.textures['xray-head'] || !r.textures.heart) return -1;
  return elapsed(time, s.weather?.strike);
}

function headRoom(r: RenderStage, s: GameState) {
  if (r.outfit.hat !== 'helmet') return 175;
  return synergies(s.equipment).some((c) => c.id === 'party') ? 175 : 120;
}

/**
 * Fits the next shot and applies it to the world container, in pixels.
 *
 * `dt` is scene-clock seconds since the previous frame and drives the camera's
 * easing, so a paused or replayed frame must pass its own elapsed time. Shake
 * is skipped entirely under reduced motion. Returns the bottom edge in
 * world units for the contact pass, including any optical enlargement.
 */
export function frameShot(
  r: RenderStage,
  s: GameState,
  dt: number,
  time: number,
  rig: Required<RigBounds> | undefined,
) {
  const previous = r.initialized ? r.framing : null;
  r.framing = frameGame(
    s,
    r.w,
    r.h,
    previous,
    dt,
    r.reduced,
    r.captionInset,
    r.hudInset || undefined,
    headRoom(r, s),
    rig,
  );
  r.cameraX = r.framing.x;
  r.cameraY = r.framing.y;
  r.zoom = r.framing.zoom;
  r.initialized = true;
  const shake = r.reduced ? 0 : r.impactEffects.shakeAt(time);
  r.world.position.set(
    r.w * 0.5 - r.cameraX * r.zoom + Math.sin(time * 91) * shake,
    r.h * 0.58 - r.cameraY * r.zoom + Math.cos(time * 73) * shake * 0.5,
  );
  r.world.scale.set(r.zoom);
  const bottom = rig ? s.y + rig.bottom : 0;
  if (s.phase === 'flight' && (s.bill || s.weather) && rig && !r.reduced) {
    const { pony, zoom, world } = r;
    const { gain, drop } = flightLens(s, rig, r.framing, {
      width: r.w,
      x: world.x + pony.x * zoom,
      y: world.y + pony.y * zoom,
      dt,
      last: previous?.subjectZoom,
      age: xrayAge(r, s, time),
    });
    const reach = bottom - pony.y;
    pony.y += drop;
    pony.scale.set(pony.scale.x * gain, pony.scale.y * gain);
    return pony.y + reach * gain;
  }
  return bottom;
}

// The landscape is a single print. Sweep across it once, saving space
// for a long skid. On a short run the nearer fields fall away first.
// Never read the camera shake or chase an airborne body back up the road.
function country(travel: number, spare: number, r: RenderStage) {
  if (r.reduced) return 0;
  const centre = travel - 10000;
  const far = (0.47 * centre) / Math.hypot(13400, centre);
  const near = 0.083 * Math.exp(-Math.max(0, travel) / 2200);
  return Math.min(spare, r.w * 2.2) * (far - near);
}

function mileage(s: GameState, r: RenderStage, live: boolean) {
  if (!live) return s.wreck ? s.impactX : r.cameraX;
  if (r.reduced) return 0;
  if (!s.wreck) return s.x;
  return s.impactX + 10 * Math.max(0, s.distance - s.flightDistance);
}

/**
 * Places the world illustration and the weather layer behind everything, then
 * returns the screen row, in pixels, where the ground meets the backdrop.
 *
 * Keep the last picture in place until a new one is available. A storm
 * strength of one shades the whole print, leaving the nearby characters
 * and controls in their original colours.
 */
export function paintBackdrop(
  r: RenderStage,
  s: GameState,
  time: number,
  title: boolean,
  stormStrength = 0,
) {
  const horizon = s.world === 'farm' ? 0.84 : 0.73;
  const bw = Math.max(r.w * 1.22, (r.h / horizon) * 1.5),
    bh = bw / 1.5;
  const groundY = r.h * 0.58 - r.cameraY * r.zoom + GROUND_Y * r.zoom;
  const p = r.bgSprites[0];
  const print = r.backgrounds.get(s.world);
  if (print && print !== r.scenery?.print) p.texture = print;
  p.width = bw;
  p.height = bh;
  const live = (s.contentVersion ?? 0) >= 10 && !title;
  const horizonX = mileage(s, r, live);
  const spare = bw - r.w;
  const drift = live
    ? country(horizonX, spare, r)
    : Math.sin(horizonX / 4200 + (title && !r.reduced ? time * 0.025 : 0)) *
      spare *
      0.28;
  p.position.set(-spare / 2 - drift, Math.min(0, groundY - bh * horizon));
  r.scenery?.draw(s, stormStrength);
  // Keep animated light behind every course object and the entire HUD.
  if (r.atmosphere.view.parent !== r.background)
    r.background.addChild(r.atmosphere.view);
  r.atmosphere.update(
    s.world,
    time,
    r.w,
    groundY,
    horizonX,
    r.reduced,
    r.budget.density,
    p,
  );
  return groundY;
}
