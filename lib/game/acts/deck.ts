/** Where a seed opens a deck. Decks with different salts have nothing to do
 * with each other, so some seed can always bring one new card from each. */
export function cut(seed: number, salt: number, size: number) {
  let mixed = Math.imul(seed ^ salt, 0x85ebca6b);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35);
  return ((mixed ^ (mixed >>> 16)) >>> 0) % size;
}

/** Deal on until a card turns up that nobody remembers. */
export function unseen<T>(
  deal: (attempt: number) => T,
  attempt: number,
  size: number,
  remembered: (card: T) => boolean,
) {
  for (let i = 0; i < size; i++) {
    const card = deal(attempt + i);
    if (!remembered(card)) return card;
  }
  return deal(attempt);
}
