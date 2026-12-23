/** Pixel address and flight clock of the first scenery the horse will hit. */
export interface WaitingWave {
  x: number;
  disaster: number;
  raised: number;
  due: number;
}

/** A last-moment flap can clear one trap while a second is still unfolding. */
export interface LandingWave {
  next?: WaitingWave;
  missed?: WaitingWave;
  dropped: number;
}

/** Seconds for a missed set to fold back into the track. */
export const RETRACT = 0.134;

/** Every full hundred metres moves the starting cast one place along. */
export function disasterAt(first: number, distance: number) {
  return (first + Math.floor(distance / 100)) % 4;
}
