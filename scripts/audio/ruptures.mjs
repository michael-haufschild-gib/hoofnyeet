// The wet layers are the dry ElevenLabs takes, before the level masters.
// '*' is a new performance for the sound the organ makes as it springs free.
// Each row is [take, onset ms, weight, speed, length ms, trim ms, pitch slide].
const cues = {
  'rupture-ribs': [
    ['pit/bone-pop', 0, 0.92, 0.82, 130],
    ['footsteps/sole-burst', 2, 1.03, 1.26, 141],
    ['mobile/tissue-stretch', 32, 0.56, 1.62, 102],
    ['*', 126, 1.16, 1.14, 292, 0, 0.27],
  ],
  'rupture-sling': [
    ['mobile/tissue-stretch', 0, 0.93, 0.94, 158, 0, 0.62],
    ['footsteps/sole-suck', 0, 1.07, 1.76, 146, 204],
    ['pit/glue-pop', 138, 0.68, 0.78, 97],
    ['*', 146, 1.23, 1.13, 272, 0, -0.37],
  ],
  'rupture-links': [
    ['mobile/blood-bag', 0, 0.96, 0.87, 92],
    ['mobile/giblet-pop', 4, 0.96, 1.43, 161, 64],
    ['pit/glue-pop', 65, 0.82, 1.08, 58],
    ['pit/glue-pop', 108, 0.84, 1.44, 59],
    ['*', 123, 1.12, 0.91, 295, 18, 0.33],
  ],
  'rupture-spray': [
    ['footsteps/sole-burst', 0, 0.75, 1.06, 164, 25],
    ['pit/gut-spray', 3, 1.19, 1.41, 205, 135, 0.33],
    ['*', 164, 0.99, 1.22, 254, 110, 0.53],
  ],
  'rupture-lunch': [
    ['pit/last-straw', 0, 0.93, 1.38, 134],
    ['pit/meat-slap', 80, 0.73, 0.94, 113],
    ['footsteps/sole-burst', 87, 0.81, 1.72, 127],
    ['*', 179, 1.12, 1.03, 239, 39, 0.15],
    ['pit/glue-pop', 336, 0.48, 1.47, 81],
  ],
  'rupture-zip': [
    ['mobile/receipt-rip', 0, 0.55, 1.6, 156, 947],
    ['wipeouts/wipeout-pilot', 2, 0.8, 1.19, 167, 50, 0.32],
    ['pit/gut-bomb', 12, 1.03, 1.51, 151],
    ['*', 165, 1.21, 0.86, 253, 0, 0.28],
  ],
};

/** Each sweet answer starts clear of the loudest part of the contact. */
export function ruptureScore(id) {
  const parts = cues[id];
  if (!parts) return;
  const [, hit] = parts.find(([name]) => name === '*');
  return { parts, frames: 16, hit };
}
