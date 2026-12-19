import type { ContactLoad } from '../../catalogue/escalation';
import { CHEAP_SHOT_SPAN, type Antics } from '../../catalogue/encores/antics';

const skid = {
  idle: [
    'THERE GOES THE TOP COAT.',
    'THE ROAD HAS A MANE NOW.',
    'LEAVE A LITTLE SKIN FOR LATER.',
  ],
  glove: [
    'PUNCHED A SKID MARK IN THE ROAD.',
    'KNUCKLES DOWN TO THE PINK BITS.',
    'LOOK, MA. NO FINGERPRINTS.',
  ],
  gas: [
    'SKID MARK FROM THE INSIDE.',
    'A LITTLE WET FOR A FART.',
    'THAT STRIPE WAS BROWN A SECOND AGO.',
  ],
};
const slam = {
  idle: [
    'THAT WAS A LOAD-BEARING RIB.',
    'OOPS. SAT ON HIS OWN TEETH.',
    'YOUR SPINE HAS FILED FOR SEPARATION.',
  ],
  glove: [
    'THE GLOVE WENT IN UP TO THE ELBOW.',
    'PUNCHED THE SHIT BACK IN.',
    'ONE FIST. TWO DENTAL RECORDS.',
  ],
  gas: [
    'THAT ONE HAD A KICK TO IT.',
    'FARTED SO HARD IT LEFT A DENT.',
    'SOMETHING SOLID CAME OUT.',
  ],
};
const burst = {
  idle: [
    'WELL, THE INSIDE’S OUT.',
    'THAT’S MY SPLEEN ON YOUR SHIRT.',
    'FETCH A BUCKET. THAT’S THE HORSE.',
  ],
  glove: [
    'PUNCHED A HOLE RIGHT THROUGH HIM.',
    'THE GLOVE’S STILL IN THERE.',
    'THERE’S A PULSE IN THAT FIST.',
  ],
  gas: [
    'FARTED THROUGH THE EXIT WOUND.',
    'THAT ONE HAD BONES IN IT.',
    'BLOWN A SECOND ARSEHOLE.',
  ],
};

// Only a visible glove or demon gets the credit. A spent boost, a queued
// action and an idle player can all arrive at the same bloody patch of road.
function hand(hands: Antics, at: number) {
  const jab = at - hands.gloveAt;
  const gas = at - hands.devilAt;
  if (jab >= 0 && jab < CHEAP_SHOT_SPAN.glove && jab < gas) return 'glove';
  if (gas >= 0 && gas < CHEAP_SHOT_SPAN.devil) return 'gas';
  return 'idle';
}

/** Pick a line for this blow from the recorded force and recent free move.
 * No draw from the physics stream, no callback if this gag ran dry. */
export function heckle(
  grade: ContactLoad['grade'],
  hands: Antics,
  at: number,
  seed: number,
  used: ReadonlySet<string>,
) {
  const scale = grade === 1 ? skid : grade === 2 ? slam : burst;
  const lines = scale[hand(hands, at)];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[((seed >>> 0) + i) % lines.length];
    if (line && !used.has(line)) return line;
  }
  return undefined;
}
