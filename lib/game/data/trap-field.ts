import { smoothStep } from '../weather/clock';

/** A single machine's area of effect, in world pixels. The pulse travels
 * with its physical source. A dislodged or expired machine has no field. */
export interface TrapField {
  id: number;
  at: number;
  kind: 'tractor' | 'portal';
}

/** Seconds of wind-up before the portal releases a forward impulse. */
export const PORTAL_RELEASE = 0.6;

/** Maximum arm's reach of the inward spiral and the portal pulse. */
export const FIELD_RADIUS = 210;

/** Fade force to zero at the outside of the last visible ring. */
export function fieldStrength(distance: number) {
  return 1 - smoothStep(85, FIELD_RADIUS, distance);
}

/** Match the strength of the air column to the moving bands of light. */
export function fieldPressure(kind: TrapField['kind'], age: number) {
  const end = kind === 'tractor' ? 1.52 : PORTAL_RELEASE + 0.36;
  const fade = kind === 'tractor' ? 0.9 : PORTAL_RELEASE + 0.06;
  return smoothStep(0, 0.16, age) * (1 - smoothStep(fade, end, age));
}
