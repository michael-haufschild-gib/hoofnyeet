import type { Act } from './act';

/** Stage conditions at which a particular number reads well. */
export type Moment = 'sprint' | 'air' | 'roll' | 'skid' | 'stop';
/** A single entry point which may schedule further beats on the wreck clock. */
export type Routine = (act: Act) => void;
/** A billed routine, suitable moments for it, and a pause in seconds. */
export interface Bit {
  name: string;
  play: Routine;
  moments: readonly Moment[];
  pause: number;
}

/** Acts that cross quickly or meet a high bounce. */
export const fast: readonly Moment[] = ['sprint', 'air'];
/** Traffic that can also catch up with a normal roll. */
export const lane: readonly Moment[] = ['sprint', 'roll'];
/** Acts that depend on a fairly low horizontal velocity. */
export const low: readonly Moment[] = ['roll', 'skid'];
/** Entrances that need a stationary audience. */
export const floor: readonly Moment[] = ['skid', 'stop'];
/** Acts that rely on the horse tumbling through the air or on the road. */
export const tumble: readonly Moment[] = ['air', 'roll'];
/** Crossings with a short lead time that can land in any moving shot. */
export const anywhere: readonly Moment[] = ['sprint', 'air', 'roll', 'skid'];

/** Time to leave the lead comedian before inviting a fresh interruption. */
export function bit(
  name: string,
  moments: readonly Moment[],
  play: Routine,
  pause = 0.64,
): Bit {
  return { name, moments, play, pause };
}
