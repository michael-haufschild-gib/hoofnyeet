import { openingRule } from './openings';

interface Programme {
  opening: string;
  apex: string;
  stunt?: string;
}

/** Some acts mail their own sunset to the crash site. The timetable is
 * part of the bill, so graphics, audio and physics agree before launch. */
export function deliveryAt(bill?: Programme) {
  if (bill?.apex === 'cannon') return 4.75;
  if (openingRule(bill) === 'solar') return 6.1;
  return undefined;
}

/** A carried power always takes precedence over a guest detonation. */
export function booksCloud(ability: string, bill?: Programme) {
  return ability === 'dynamite' || deliveryAt(bill) !== undefined;
}
