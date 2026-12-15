import type { EXTRA_RELICS } from './catalogue';

/** Identifier shared by a physical perk, its drawing and the recorded gag. */
export type Oddity = (typeof EXTRA_RELICS)[number][0];

/** A receipt on the appropriate flight or crash clock. No rendering randomness. */
export interface GearCue {
  item: Oddity;
  at: number;
  intensity: number;
  points: number;
}

/** Live state and previously recorded poses must never share a mutable list.
 * The whole run has fewer than 64 triggers even with every tax rebate paid. */
export function trigger(
  record: { gearCues?: readonly GearCue[] },
  item: Oddity,
  at: number,
  intensity = 1,
  points = 0,
) {
  const prior = record.gearCues ?? [];
  record.gearCues = [...prior.slice(-63), { item, at, intensity, points }];
}
