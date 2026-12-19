import type { CrewId } from '@/lib/game/catalogue/crew';
type Icon =
  | 'buck'
  | 'bite'
  | 'bounce'
  | 'punch'
  | 'angel'
  | 'fart'
  | 'boost'
  | 'run'
  | 'jump'
  | 'flap'
  | 'honk'
  | 'roll'
  | 'kick'
  | 'pulse'
  | 'special';

/** Printed verb and matching artwork, even between charges. */
export interface PadMove {
  icon: Icon;
  label: string;
  friend?: CrewId;
}

/** A logical pad. Physical taps, keys and canvas presses all use this action. */
export interface PadState extends PadMove {
  detail: string;
  disabled: boolean;
  hot: boolean;
  fill?: number;
  /** Fixed order. The lit move is always the accessible action name. */
  alternatives?: readonly [PadMove, PadMove];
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
