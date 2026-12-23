import type { JumpMiss } from './jump-miss';
import type { CrashShow } from './crash-show';
import type { CarnageFrame } from './escalation';
import type { CombinationCue } from './combinations';
import type { LandingId } from './landing-timeline';

/**
 * One painted body in a wreck frame. `x`/`y` are world pixels with `y` growing
 * downward, `angle` is radians, `w`/`h` are the painted size in pixels, `tint`
 * is 0xRRGGBB multiplied over the art, `alpha` runs 0-1, `injury` counts
 * accumulated gore stages 0-3, and `arriving` marks a prop still travelling in
 * on its scripted entrance rather than under physics.
 */
export interface BodyPose {
  id: number;
  part: string;
  x: number;
  y: number;
  angle: number;
  w: number;
  h: number;
  tint: number;
  alpha: number;
  boss: boolean;
  injury?: number;
  charred?: boolean;
  arriving?: boolean;
}

/** The two real ends of one optic nerve on the crash clock. */
export interface EyeYoYo {
  bodyId: number;
  leadId: number;
  winds: number;
  snapped?: number;
}

/**
 * One published tick of the post-landing simulation: every painted body, the
 * comedy log, the score so far, and the point the camera should follow. Times
 * are seconds since impact and positions are world pixels. Consumers treat it
 * as immutable; the world hands out a fresh frame per call.
 */
export interface CrashFrame {
  road?: import('./encores/road').RoadFrame;
  tumble?: import('../crash/injury/coat').TumblePose;
  field?: import('../data/trap-field').TrapField;
  sketches?: readonly import('./encores/riot').Direction[];
  gearCues?: readonly import('../equipment/cues').GearCue[];
  combinations?: CombinationCue[];
  settled?: boolean;
  /** Stable attachment socket, retained when the head separates or changes expression. */
  headId?: number;
  carnage?: CarnageFrame;
  bodies: BodyPose[];
  time: number;
  kicks: number;
  jumpMiss?: JumpMiss;
  show?: CrashShow;
  eye?: EyeYoYo;
  kickAge?: number;
  abilityReady: boolean;
  abilityPending?: boolean;
  abilityAge: number;
  focusX: number;
  focusY: number;
  focusId?: number;
  /** Recorded controlled-body velocity supports camera anticipation after kicks. */
  velocityX?: number;
  velocityY?: number;
  havoc: number;
  bossHits: number;
  /** Latest distinct contact on the crash clock. Absent until hit and on old films. */
  bossHit?: Readonly<{ at: number; id: number; hits: number }>;
  caption: string;
  synergy: string;
  aftermath?: {
    id: LandingId;
    anchorX: number;
    propId?: number;
    active: boolean;
  };
}

/** IDs survive rotation, overlap and possession. Only legacy frames need
 * the coordinate match, and a retired ID must never pick a bystander. */
export function controlledBody(wreck: CrashFrame) {
  for (const b of wreck.bodies) {
    if (wreck.focusId !== undefined) {
      if (b.id === wreck.focusId) return b;
    } else if (b.x === wreck.focusX && b.y === wreck.focusY) return b;
  }
  return undefined;
}

/** The same solver receipt drives the wet stomp and the brief recoil.
 * A cut from a later shot must never borrow an unrelated contact. */
export function supportedStomp(w: CrashFrame) {
  const strike = w.show?.stomp?.strike;
  const cues = w.carnage?.cues;
  if (!strike || !cues) return;
  for (let i = cues.length - 1; i >= 0; i--) {
    const cue = cues[i];
    if (cue?.contact?.boot && cue.at === strike.at) return cue;
  }
  return;
}
