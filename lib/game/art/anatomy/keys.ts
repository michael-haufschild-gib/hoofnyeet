type Point = [number, number, number];
/** Time in seconds and angle in degrees. */
export type TiltKey = [number, number];
/** Convert timed XY points into paired translation or scale keys in authoring order. */
export const anatomyPair = (...p: Point[]) =>
  p.map(([time, x, y]) => ({ time, x, y }));
/** Convert time and angle pairs into Spine rotation keys. */
export const anatomyTwist = (...p: TiltKey[]) =>
  p.map(([time, value]) => ({ time, value }));
