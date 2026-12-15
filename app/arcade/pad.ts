import type { CrewId } from '@/lib/game/catalogue/crew';
type Icon =
  | 'boost'
  | 'run'
  | 'jump'
  | 'flap'
  | 'honk'
  | 'roll'
  | 'kick'
  | 'pulse'
  | 'special';

/** A logical pad. Physical taps, keys and canvas presses all use this action. */
export interface PadState {
  icon: Icon;
  label: string;
  detail: string;
  disabled: boolean;
  hot: boolean;
  fill?: number;
  friend?: CrewId;
}

/** Create a fresh control description for one sampled action. */
export function pad(
  icon: Icon,
  label: string,
  detail: string,
  hot = false,
  disabled = false,
): PadState {
  return { icon, label, detail, hot, disabled };
}
