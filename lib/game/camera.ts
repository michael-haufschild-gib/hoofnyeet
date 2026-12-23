import {
  companyShot,
  opticalHeadroom,
  smoothShot,
  rollingLead,
  soloistLead,
} from './art/optics';
import type { GameState } from './game-state';
import {
  applyLaunchFraming,
  descentRoom,
  releaseCover,
  spotlight,
  watchRunway,
} from './art/launch-shot';
import { springFocus } from './acts/curtain';
import { GROUND_Y } from './art/geometry';
import { smoothStep } from './weather/clock';
import { ease } from './effects/motion/easing';
import {
  gatherSubjects,
  sceneSpan,
  focusRadii,
  sceneTopOf,
  type SceneSubjects,
} from './art/scene-bounds';
import {
  commentaryDepth,
  flightLead,
  titleFrame,
  type CameraFrame,
  type RigBounds,
} from './art/framing';

export { TITLE_PONY_X, type CameraFrame, type RigBounds } from './art/framing';

function rollingWreck(s: GameState) {
  if ((s.contentVersion ?? 0) < 11 || !s.wreck) return undefined;
  return s.failed || s.wreck.show?.bank?.untimed ? s.wreck : undefined;
}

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
  reduced: boolean,
): number {
  // Look ahead by the lens response time. The reduced-motion camera
  // eases more slowly and needs a longer lead before an upward toss.
  const lead = reduced && rollingWreck(s) ? 1 / 3 : 0.2;
  const velocityY = crash ? (s.wreck?.velocityY ?? 0) : s.vy;
  return Math.min(
    descentRoom(s),
    sceneTopOf(subjects, subjectTop),
    subjectTop -
      Math.max(0, -velocityY) * lead -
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

function crashLead(s: GameState, jaw?: SceneSubjects['jaw']) {
  const roll = rollingWreck(s);
  if (!roll) return rollingLead(s.wreck, jaw);
  // The ballet hands the reins to a nearby face at the bow. Split
  // their lane before the transfer while the pair are still rolling.
  if (jaw && s.landing === 'ballet' && roll.time <= 4.2)
    return (jaw.x - roll.focusX) * smoothStep(3.32, 3.64, roll.time);
  return 0;
}

/** Horizontal lead ahead of the subject, which differs per phase. */
function subjectLead(
  s: GameState,
  crash: boolean,
  portrait: boolean,
  jaw?: SceneSubjects['jaw'],
): number {
  if (s.phase === 'runup') return portrait ? 85 : 160;
  if (crash) return crashLead(s, jaw);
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
    // A rising cloud can widen the field without towing the camera back
    // towards the blast. Leave lateral room only for a performance partner.
    x:
      framed && !rollingWreck(s)
        ? (span.left + span.right) / 2
        : subjects.focusX + subjectLead(s, crash, portrait, subjects.jaw),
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

// Borrow the unused sky of tall phones. Ease the runway back more slowly
// than the zoom to keep the first airborne beat moving upwards.
function launchWindow(
  s: GameState,
  subjects: SceneSubjects,
  width: number,
  height: number,
  reduced: boolean,
  bottomInset: number,
  topInset?: number,
) {
  const short = height < 350;
  const portrait = width < 600 || height > width;
  const safeTop = topInset ?? defaultSafeTop(short, portrait);
  const floor = landingPlane(
    s,
    subjects,
    width,
    height,
    bottomInset,
    safeTop,
    portrait,
  );
  const lead = flightLead(s, height > width, reduced);
  const focus = reduced || !s.special ? 0 : springFocus(s);
  if (!focus) return { ground: floor, close: 0, lead, portrait, safeTop };
  const air = s.phase === 'flight' ? s.phaseTime : 0;
  const close = focus * (1 - smoothStep(0, 0.83, air));
  const space = Math.min(84, Math.max(0, (floor - safeTop - 315) * 0.29));
  return {
    portrait,
    safeTop,
    ground: floor - space * focus * (1 - smoothStep(0.72, 2.21, air)),
    close,
    lead: lead === undefined ? lead : lead * (1 - close),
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

// On compact screens the opening is up to 35px high and vanishes
// one paint after launch. Reserve its 32px clearance through flight.
function runwayDepth(
  width: number,
  height: number,
  live: boolean,
  inset: number,
) {
  if (!live) return height < 350 ? 46 : 74;
  // The sticker drops to a second line below the 480 px layout.
  const story = width < 480 ? 35 : 27;
  return Math.max(story + 32, inset + 32, commentaryDepth(width, height) + 33);
}

// A chin striking the floor overruns the plane at tablet magnification.
function belowPlane(
  s: GameState,
  chin: boolean,
  width: number,
  room: number,
  portrait: boolean,
  bottomInset: number,
) {
  const margin = !s.launched && !s.failed ? 24 : 32;
  const overhang = chin
    ? Math.min(54 * nominalZoom(s, true, portrait, width), room * 0.2)
    : 0;
  return Math.max(overhang, bottomInset + margin);
}

function rollAge(s: GameState, time: number) {
  return s.phase === 'landing' && s.filmTime !== undefined ? s.phaseTime : time;
}

/** Leave the live controls and the feet below the plane. */
function landingPlane(
  s: GameState,
  subjects: SceneSubjects,
  width: number,
  height: number,
  bottomInset: number,
  safeTop: number,
  portrait: boolean,
) {
  const live = (s.contentVersion ?? 0) >= 11;
  const runway = height - runwayDepth(width, height, live, bottomInset);
  if (live && s.phase === 'flight') return runway;
  const roll = !s.failed && rollingWreck(s);
  // The first caption mounts after the landing paint. Keep one line of
  // sight through that layout pass, even on a delayed ResizeObserver.
  const reserve = roll ? commentaryDepth(width, height) : 0;
  const caption = Math.max(bottomInset, reserve);
  const chinDown = !!(subjects.jaw || roll);
  const field = height - safeTop;
  const depth = belowPlane(s, chinDown, width, field, portrait, caption);
  const floor = Math.min(runway, height - depth);
  // Tip the lens toward the road once, keeping the recoil above the
  // captions. Do not chase the head up and down on every bounce.
  const room = field - caption;
  const line = height - caption - room * (portrait ? 0.202 : 0.248);
  const t = s.wreck?.time ?? 0;
  // One continuous tilt from the flight plane. Keep the same sightline
  // when the shoe obscures the jaw, including the last replay frame.
  if (roll) {
    const age = rollAge(s, t);
    return runway + (Math.min(line, floor) - runway) * ease(age / 0.8);
  }
  const feet = footClearance(subjects, width, floor - safeTop, t);
  const chin = subjects.jaw ? (floor - line) * ease(t / 0.52) : 0;
  return floor - Math.max(feet, chin);
}

function trackShot(
  s: GameState,
  subjects: SceneSubjects,
  crash: boolean,
  close: number,
) {
  // Carry the exact release pose into the first fast travelling frame.
  if (close && s.phase === 'compression') return true;
  if (s.failed && rollingWreck(s)) return true;
  return !!subjects.scene?.carriage || !!(crash && s.wreck?.show?.bank);
}

function settlingOnBoot(s: GameState, portrait: boolean) {
  const bank = s.wreck?.show?.bank;
  return !portrait && bank?.untimed === true && bank.closedAt !== undefined;
}

// Leave room for a full swing from first impact. Reading the head's
// changing altitude here would pump the lens on every punch.
function swingTop(
  s: GameState,
  subjects: SceneSubjects,
  top: number,
  hatClearance: number,
) {
  if (!subjects.jaw) return top;
  // A detached face can leap again from the floor after a stationary
  // beat. Reserve the first part of that arc before the rebound.
  if (subjects.jaw === subjects.focusBody && s.landing !== 'dignified')
    return rollingWreck(s) ? Math.min(-176 - hatClearance, top) : top;
  const arc = s.equipment.includes('rubber') ? 252 : 222;
  // The glass over a tiny possessed prop magnifies the nearby head too.
  const glass = s.ability === 'ghost' ? subjects.focusY * 1.78 : top;
  return Math.min(top, glass, subjects.focusY - arc);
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
  const reserve = releaseCover(s, headroom > 120);
  if (rig && !crash) headroom = Math.max(120, -rig.top);
  if (s.phase === 'title') return titleFrame(width, height, headroom, rig);

  const subjects = gatherSubjects(s, crash, reduced);
  const { ground, close, lead, portrait, safeTop } = launchWindow(
    s,
    subjects,
    width,
    height,
    reduced,
    bottomInset,
    topInset,
  );
  const { radiusX, radiusY, hatClearance } = focusRadii(
    subjects.focusBody,
    headroom,
    s.wreck?.headId,
    rig,
  );
  const clearance = crash ? Math.max(100, radiusY + 30) : headroom;
  const crown = Math.min(-110, subjects.focusY - clearance);
  const optics = opticalHeadroom(crash, s.wreck, crown);
  const available = Math.max(45, ground - safeTop);
  const roll = rollingWreck(s);
  const subjectTop = roll ? crown : optics;
  const top = swingTop(s, subjects, optics, hatClearance);
  const target = desiredShot(
    s,
    crash,
    portrait,
    width,
    available,
    anticipatedTopOf(s, crash, subjects, top, hatClearance, reduced),
    subjects,
    sceneSpan(subjects, radiusX),
    rig,
  );
  const recruiting = s.phase === 'flight' && !!s.crew;
  const tracking = recruiting || trackShot(s, subjects, crash, close);
  spotlight(target, s, close, width, available);
  const followX = tracking ? subjects.focusX : watchRunway(s, target, previous);
  const { x, zoom } = smoothShot(previous, target, dt, reduced, {
    available,
    visible: height - safeTop - bottomInset,
    // Widen gradually for a possible swing. Only the real silhouette
    // needs to force the visibility clamp during a roll.
    subjectTop: roll ? subjectTop : Math.min(top, -reserve),
    width,
    radiusX,
    focusX: subjects.focusX,
    jaw: subjects.jaw,
    portrait,
    tracking,
    settling: settlingOnBoot(s, portrait),
    recruiting,
    roll,
    lead,
  });
  return {
    followX,
    driverId: roll?.focusId,
    x,
    y: GROUND_Y - (ground - height * 0.58) / zoom,
    zoom,
    ground,
    subjectTop: ground - (GROUND_Y - subjectTop) * zoom,
    safeTop,
  };
}
