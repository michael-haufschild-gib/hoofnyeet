/**
 * Rig transform for one frame. `xScale`/`yScale` are multipliers around 1,
 * `bob` and `headY` are pixels, every angle is radians, and `legs` holds the
 * four leg angles in rear-far, rear-near, front-far, front-near order.
 */
export interface PonyPose {
  xScale: number;
  yScale: number;
  bob: number;
  bodyAngle: number;
  headAngle: number;
  headX: number;
  headY: number;
  hinged: boolean;
  /** Local curl angles, rib displacement and four knee offsets. */
  bend?: number[];
  /** One bit per hip, set for its bent attachment. */
  folded: number;
  legs: number[];
  tailAngle: number;
  wingAngle: number;
}
