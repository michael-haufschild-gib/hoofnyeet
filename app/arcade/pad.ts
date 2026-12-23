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

/** The action currently under a fingertip, mouse button or key. */
export interface PadState {
  icon: Icon;
  label: string;
  friend?: CrewId;
  detail: string;
  disabled: boolean;
  hot: boolean;
  fill?: number;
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
