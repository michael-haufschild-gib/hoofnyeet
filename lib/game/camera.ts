import { companyShot, opticalHeadroom, soloistLead } from './art/optics';
import { TRACK, jumpTarget, type GameState } from './simulation';
import { GROUND_Y } from './art/geometry';
import { ease } from './effects/motion/easing';
import {
  gatherSubjects,
  sceneSpan,
  focusRadii,
  sceneTopOf,
  type SceneSubjects,
} from './art/scene-bounds';
import {
  flightLead,
  titleFrame,
  type CameraFrame,
  type RigBounds,
} from './art/framing';

export { TITLE_PONY_X, type CameraFrame, type RigBounds } from './art/framing';

/**
 * Room reserved for the physical handoff and headwear while a displacement
 * ability is ready. Without it the visibility clamp snaps on the ejection tick.
 */
function handoffRoom(
  s: GameState,
  crash: boolean,
  hatClearance: number,
): number {
  if (!crash || !s.wreck?.abilityReady) return 0;
  if (!['eject', 'ghost'].includes(s.ability)) return 0;
  return 64 + (s.ability === 'eject' ? hatClearance : 0);
}

/** Top of the shot once upward motion and a pending handoff are allowed for. */
function anticipatedTopOf(
  s: GameState,
  crash: boolean,
  subjects: SceneSubjects,
  subjectTop: number,
  hatClearance: number,
): number {
  // Anticipate upward motion so a flap does not push the pony into the HUD.
  const velocityY = crash ? (s.wreck?.velocityY ?? 0) : s.vy;
  return Math.min(
    sceneTopOf(subjects, subjectTop),
    subjectTop -
      Math.max(0, -velocityY) * 0.2 -
      handoffRoom(s, crash, hatClearance),
  );
}

/** Base zoom for the phase, before any visibility clamp. */
function nominalZoom(
  s: GameState,
  crash: boolean,
  portrait: boolean,
  width: number,
): number {
  if (crash) {
    // A little more roadway on narrow screens lets a vehicle enter
    // the frame before it reaches the player.
    if (portrait && s.wreck?.show?.bank && (s.contentVersion ?? 0) >= 9)
      return Math.min(2.8, width / 350);
    return portrait ? Math.min(2.8, width / 260) : Math.min(1.65, width / 460);
  }
  if (s.phase === 'flight') return Math.min(1.15, width / 620);
  return Math.min(1.45, width / 520);
}

/** Horizontal lead ahead of the subject, which differs per phase. */
function subjectLead(s: GameState, crash: boolean, portrait: boolean): number {
  if (s.phase === 'runup') return portrait ? 85 : 160;
  if (crash) return 60;
  // Portrait needs room behind the pony for the weather companion and fart
  // plume. Reserve it for the whole flight to avoid panning on every tap.
  const rearPerks =
    portrait &&
    s.phase === 'flight' &&
    (s.equipment.includes('beans') || s.equipment.includes('tailwind'));
  return rearPerks ? -45 : 110;
}

/** The shot the lens is heading toward this frame, before smoothing. */
function desiredShot(
  s: GameState,
  crash: boolean,
  portrait: boolean,
  width: number,
  available: number,
  top: number,
  subjects: SceneSubjects,
  span: { left: number; right: number },
  rig?: RigBounds,
) {
  const framed = subjects.showScene || subjects.showBlast;
  const target = {
    zoom: Math.min(
      nominalZoom(s, crash, portrait, width),
      available / (GROUND_Y - top),
      framed ? Math.max(1, width - 36) / (span.right - span.left) : Infinity,
    ),
    x: framed
      ? (span.left + span.right) / 2
      : subjects.focusX + subjectLead(s, crash, portrait),
  };
  if (crash && s.wreck) {
    target.x = soloistLead(s.wreck, target.x, width / target.zoom);
    if ((s.contentVersion ?? 0) >= 9)
      return companyShot(s.wreck, target, width, available);
  }
  if (['runup', 'approach', 'compression'].includes(s.phase))
    return applyLaunchFraming(s, width, available, target, rig);
  return target;
}

/** Blends toward the launch framing as the pony closes on the trampoline. */
function applyLaunchFraming(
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

/**
 * Zooms perceptually — a percentage of the current scale — with a bounded lens
 * speed. A departing UFO must not cause a rapid push-in onto the ground.
 */
function easeZoom(
  previous: CameraFrame | null,
  targetZoom: number,
  blend: number,
  dt: number,
  reduced: boolean,
): number {
  if (!previous) return targetZoom;
  const delta = Math.log(targetZoom / previous.zoom) * blend;
  const step = Math.max(
    -dt * 1.8,
    Math.min(dt * (reduced ? 0.75 : 1.15), delta),
  );
  return previous.zoom * Math.exp(step);
}

/** Eases toward the desired shot, then clamps so the subject stays visible. */
function smoothShot(
  previous: CameraFrame | null,
  target: { zoom: number; x: number },
  dt: number,
  reduced: boolean,
  limits: {
    available: number;
    subjectTop: number;
    width: number;
    radiusX: number;
    focusX: number;
    portrait: boolean;
    tracking: boolean;
    recruiting: boolean;
    lead?: number;
  },
) {
  const rate = reduced ? 3 : 5;
  const blend = previous ? 1 - Math.exp(-dt * rate) : 1;
  // Smoothing must never override visibility, including after a resize or ejection.
  const zoom = Math.min(
    easeZoom(previous, target.zoom, blend, dt, reduced),
    limits.available / (GROUND_Y - limits.subjectTop),
    Math.max(1, limits.width - 36) / (limits.radiusX * 2),
  );
  // Follow travelled distance exactly. Smoothing the entire world x left fast
  // ponies glued to the right edge on phones, hiding incoming friends.
  const lastX = previous?.x ?? target.x;
  const carry = limits.tracking
    ? limits.focusX - (previous?.followX ?? limits.focusX)
    : 0;
  const lead = limits.lead ?? (limits.portrait ? 0.035 : 0.093);
  const goalX = limits.recruiting
    ? limits.focusX + (limits.width * lead) / zoom
    : target.x;
  const panned = previous
    ? lastX + carry + (goalX - lastX - carry) * blend
    : goalX;
  // Possession and ejection can change the subject in a single tick.
  const margin = Math.max(
    limits.portrait ? 55 : 80,
    limits.radiusX * zoom + 18,
  );
  const reach = Math.max(0, (limits.width / 2 - margin) / zoom);
  return {
    zoom,
    x: Math.max(limits.focusX - reach, Math.min(limits.focusX + reach, panned)),
  };
}

/** Top inset the HUD occupies when the caller does not supply one. */
function defaultSafeTop(short: boolean, portrait: boolean): number {
  if (short) return 96;
  return portrait ? 174 : 148;
}

/** Allow room below the track for the running feet as the orchestra arrives.
 * Distant shots already have that space above the caption. */
function footClearance(
  subjects: SceneSubjects,
  width: number,
  available: number,
  time: number,
) {
  const { scene } = subjects;
  if (!scene?.carriage || (scene.runout !== undefined && !subjects.showScene))
    return 0;
  const fit = Math.min(1.65, width / 670, available / 290);
  return Math.max(0, fit * 58 - 28) * ease((time - scene.at) * 2);
}

/** Leave the live controls and the feet below the plane. */
function landingPlane(
  s: GameState,
  subjects: SceneSubjects,
  width: number,
  height: number,
  short: boolean,
  bottomInset: number,
  safeTop: number,
) {
  const floor = height - Math.max(short ? 46 : 74, bottomInset + 32);
  return (
    floor - footClearance(subjects, width, floor - safeTop, s.wreck?.time ?? 0)
  );
}

function trackWreck(s: GameState, subjects: SceneSubjects, crash: boolean) {
  return !!subjects.scene?.carriage || !!(crash && s.wreck?.show?.bank);
}

/** Keep the landing plane in view. Flight height changes scale, not the horizon. */
export function frameGame(
  s: GameState,
  width: number,
  height: number,
  previous: CameraFrame | null,
  dt: number,
  reduced = false,
  bottomInset = 0,
  topInset?: number,
  headroom = 120,
  rig?: RigBounds,
): CameraFrame {
  const crash = !!s.wreck && ['landing', 'results', 'replay'].includes(s.phase);
  const short = height < 350;
  const portrait = width < 600 || height > width;
  if (rig && !crash) headroom = Math.max(120, -rig.top);
  if (s.phase === 'title') return titleFrame(width, height, headroom, rig);

  const safeTop = topInset ?? defaultSafeTop(short, portrait);
  const subjects = gatherSubjects(s, crash, reduced);
  const ground = landingPlane(
    s,
    subjects,
    width,
    height,
    short,
    bottomInset,
    safeTop,
  );
  const { radiusX, radiusY, hatClearance } = focusRadii(
    subjects.focusBody,
    headroom,
    s.wreck?.headId,
    rig,
  );
  const subjectTop = opticalHeadroom(
    crash,
    s.wreck,
    Math.min(
      -110,
      subjects.focusY - (crash ? Math.max(100, radiusY + 30) : headroom),
    ),
  );
  const available = Math.max(45, ground - safeTop);
  const target = desiredShot(
    s,
    crash,
    portrait,
    width,
    available,
    anticipatedTopOf(s, crash, subjects, subjectTop, hatClearance),
    subjects,
    sceneSpan(subjects, radiusX),
    rig,
  );
  const recruiting = s.phase === 'flight' && !!s.crew;
  const tracking = recruiting || trackWreck(s, subjects, crash);
  const { x, zoom } = smoothShot(previous, target, dt, reduced, {
    available,
    subjectTop,
    width,
    radiusX,
    focusX: subjects.focusX,
    portrait,
    tracking,
    recruiting,
    lead: flightLead(s, height > width, reduced),
  });
  return {
    followX: tracking ? subjects.focusX : undefined,
    x,
    y: GROUND_Y - (ground - height * 0.58) / zoom,
    zoom,
    ground,
    subjectTop: ground - (GROUND_Y - subjectTop) * zoom,
    safeTop,
  };
}
