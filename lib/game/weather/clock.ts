/** Absolute scene times, captured with each pose. Player decisions change the
 * consequences of the strike. Nothing here runs on wall time or render FPS. */
export interface Squall {
  readonly since: number;
  readonly burning?: number;
  readonly strike?: number;
  readonly reversal?: number;
  readonly rumble?: number;
  readonly soaked?: number;
  readonly wheeze?: number;
  readonly snub?: number;
}

/** Age since a cue on the recorded clock. Negative means it hasn't happened. */
export function elapsed(now: number, cue?: number) {
  return cue === undefined ? -1 : now - cue;
}

/** Soft onset or fall between two scene coordinates. */
export function smoothStep(a: number, b: number, n: number) {
  const t = Math.max(0, Math.min(1, (n - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Strength of the local front, independent of device quality and frame rate. */
export function weatherLight(sky: Squall | undefined, now: number) {
  if (!sky) return 0;
  const arrival = smoothStep(0.12, 2.1, now - sky.since);
  const gathering = smoothStep(0, 1.6, elapsed(now, sky.burning));
  const charged = Number(elapsed(now, sky.strike) >= 0);
  const clearing = smoothStep(0.16, 2.22, elapsed(now, sky.soaked));
  return (
    Math.max(charged, arrival * (0.55 + 0.45 * gathering)) * (1 - clearing)
  );
}
