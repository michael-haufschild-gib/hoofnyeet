import { bankCue, canBank } from '../../lib/game/catalogue/encores/banking.ts';

// Use actual charge times. An early spend, a linked spend, and a late spend
// buy the same points. Differences in travel can only come from the physics.
const timing = { early: 0.17, late: 0.86, good: 0.58 };

/** Choose one legal input from the same receipts as the live buttons. */
export function landingInput(wreck, mode = 'aim') {
  const bank = wreck.show?.bank;
  if (!bank || bank.state !== 'live' || wreck.carnage?.grab) return;
  if (mode !== 'coast' && canBank(bank, wreck.time)) {
    const age = wreck.time - bank.last.at;
    if (age >= (timing[mode] ?? 0.41)) return 'secondary';
  }
  if (bankCue(bank, wreck.time)?.ready) return 'primary';
}

/** Count substantial pieces around the controlled body at the actual shoe cue. */
export function heapSize(wreck) {
  return wreck.bodies.filter(
    (b) =>
      Math.abs(b.x - wreck.focusX) < 243 &&
      b.y > -440 &&
      b.y < 40 &&
      Math.max(b.w, b.h) > 45,
  ).length;
}
