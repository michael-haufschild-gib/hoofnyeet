import { noise } from '../../catalogue/escalation';

const passengers = [
  ['piglet', 'piglet'],
  ['panicWool', 'panicWool'],
  ['eyeball', 'beachBall'],
  ['panicEgg', 'panicEgg'],
  ['angrySteak', 'wedge'],
  ['madMolar', 'madMolar'],
  ['snotRocket', 'frosty'],
  ['wreckEcstatic', 'wreckEcstatic'],
] as const;

/** The face strapped to the flying fuse survives the crash. Seed alone
 * identifies the passenger even when seeking straight into a later act. */
export function survivor(seed: number, gentle: boolean): string {
  const seat = Math.floor(noise(seed, 827) * passengers.length);
  return passengers[seat]?.[gentle ? 1 : 0] ?? 'panicEgg';
}
