import { nuclearPose } from '../effects/motion/nuclear-motion';
import { ENCORE_LIFE } from '../effects/motion/encore-motion';
import {
  controlledBody,
  type BodyPose,
  type CrashFrame,
} from '../catalogue/wreck';
import { landingStage } from '../catalogue/encores/procession';
import type { CarnageCue } from '../catalogue/escalation';

import type { GameState } from '../game-state';
import type { RigBounds } from './framing';
/** Everything the shot must contain besides the tracked subject. */
export interface SceneSubjects {
  focusX: number;
  focusY: number;
  focusBody?: BodyPose;
  jaw?: BodyPose;
  afterProp?: BodyPose;
  scene?: CarnageCue;
  showScene: boolean;
  showEncore: boolean;
  blast: ReturnType<typeof nuclearPose>;
  showBlast: boolean;
}

// A ghost can take over before the neck breaks. Include the real head
// from touchdown so severance cannot reverse the camera for one frame.
function rollingFace(s: GameState, w: CrashFrame) {
  if (
    (s.contentVersion ?? 0) < 10 ||
    !w.show?.bank?.untimed ||
    w.headId === undefined
  )
    return;
  const head = w.bodies.find((b) => b.id === w.headId);
  return head && head.alpha > 0 ? head : undefined;
}

/** The landing set, and whether it is close enough to belong in the shot. */
function sceneInShot(wreck: CrashFrame, focusX: number) {
  const scene = landingStage(wreck);
  const showScene = !!scene && Math.abs(scene.x - focusX) < 600;
  // Reserve the supporting cast's final positions as they enter from outside
  // the shot. Incoming travel itself never forces a distant object into view.
  const showEncore =
    showScene && !!scene.encore && wreck.time - scene.at < ENCORE_LIFE + 0.4;
  return { scene, showScene, showEncore };
}

/** The nuclear cloud pose, and whether it is bright and close enough to frame. */
function blastInShot(wreck: CrashFrame, focusX: number, reduced: boolean) {
  const cue = wreck.carnage?.cues.find((c) => c.kind === 'nuclear');
  const blast =
    cue && !cue.airmail ? nuclearPose(cue, wreck.time, reduced) : null;
  const showBlast =
    !!blast && Math.abs(blast.x - focusX) < 950 && blast.alpha > 0.08;
  return { blast, showBlast };
}

/** Collects the subject and every extra the lens has to reserve room for. */
export function gatherSubjects(
  s: GameState,
  crash: boolean,
  reduced: boolean,
): SceneSubjects {
  const wreck = s.wreck;
  if (!crash || !wreck) {
    return {
      focusX: s.x,
      focusY: s.y,
      showScene: false,
      showEncore: false,
      blast: null,
      showBlast: false,
    };
  }
  const { focusX, focusY } = wreck;
  return {
    focusX,
    focusY,
    focusBody: controlledBody(wreck),
    jaw: rollingFace(s, wreck),
    afterProp: wreck.bodies.find((body) => body.id === wreck.aftermath?.propId),
    ...sceneInShot(wreck, focusX),
    ...blastInShot(wreck, focusX, reduced),
  };
}

/** Half-extents of the tracked subject, rotated into screen axes. */
export function focusRadii(
  focusBody: BodyPose | undefined,
  headroom: number,
  headId?: number,
  rig?: RigBounds,
) {
  const hatClearance = headroom > 120 ? 60 : 0;
  if (!focusBody) {
    return {
      radiusX: rig ? Math.max(Math.abs(rig.left), Math.abs(rig.right)) : 50,
      radiusY: 70,
      hatClearance,
    };
  }
  const cos = Math.abs(Math.cos(focusBody.angle));
  const sin = Math.abs(Math.sin(focusBody.angle));
  const radiusY = (sin * focusBody.w + cos * focusBody.h) / 2;
  return {
    radiusX: (cos * focusBody.w + sin * focusBody.h) / 2,
    radiusY: focusBody.id === headId ? radiusY + hatClearance : radiusY,
    hatClearance,
  };
}

/** Horizontal span the shot must cover, in world units. */
export function sceneSpan(subjects: SceneSubjects, radiusX: number) {
  const { focusX, scene, showScene, showEncore, blast, showBlast } = subjects;
  let left =
    showScene && scene
      ? Math.min(focusX - radiusX, scene.x - (showEncore ? 335 : 230))
      : focusX - radiusX;
  let right =
    showScene && scene
      ? Math.max(focusX + radiusX, scene.x + (showEncore ? 335 : 240))
      : focusX + radiusX;
  if (showBlast && blast) {
    left = Math.min(left, blast.x - blast.width / 2);
    right = Math.max(right, blast.x + blast.width / 2);
  }
  return { left, right };
}

/** Top of the desired shot: the subject, the set, the blast and any incoming prop. */
export function sceneTopOf(
  subjects: SceneSubjects,
  subjectTop: number,
): number {
  const { blast, showBlast, showScene, afterProp, focusX, focusY } = subjects;
  // Incoming machinery may begin above the frame. It influences the desired
  // shot, never the immediate visibility clamp: forcing a newly spawned piano
  // into view used to shrink the entire scene by almost half in one frame.
  const propTop =
    afterProp &&
    Math.abs(afterProp.x - focusX) < 900 &&
    afterProp.y > focusY - 420
      ? afterProp.y - Math.hypot(afterProp.w, afterProp.h) * 0.5 - 20
      : 0;
  return Math.min(
    subjectTop,
    showScene ? -250 : -110,
    showBlast && blast ? blast.cloudY - Math.max(blast.height, 650) - 20 : 0,
    propTop,
  );
}
