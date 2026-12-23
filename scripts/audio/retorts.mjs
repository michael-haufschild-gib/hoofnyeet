// Two reactions per accident. The first transient belongs to the hand.
// The second is a prop contact on the actor's animation in milliseconds.
// Columns are prop time, source speed, pitch slide, impact, level, speed and optional source trim in ms.
const cues = {
  'recoil-squeeze': [211, 1.48, -0.51, 'mobile/teethchomp', 0.77, 1.55, 40],
  'belch-squeeze': [291, 1.37, -0.61, 'mobile/teethchomp', 0.72, 1.24, 40],
  'recoil-peeper': [107, 1.43, -0.46, 'footsteps/sole-suck', 0.91, 1.47, 328],
  'belch-peeper': [202, 0.94, 0.76, 'pit/retina-zap', 0.52, 1.46],
  'recoil-pilot': [159, 1.28, -0.51, 'pit/meat-slap', 0.81, 1.35],
  'belch-pilot': [142, 1.06, 0.66, 'mobile/sproing', 0.65, 1.72, 26],
  'recoil-tongue': [169, 1.28, 0.41, 'pit/kiss', 0.54, 1.33],
  'belch-tongue': [191, 1.17, 0.48, 'mobile/giblet-squeak', 0.59, 1.37],
  'recoil-links': [208, 1.67, -0.66, 'pit/honk', 0.48, 1.83],
  'belch-links': [258, 1.28, -0.46, 'pit/gut-spray', 0.67, 1.26, 56],
  'recoil-escape': [204, 1.46, -0.48, 'mobile/receipt-rip', 0.67, 1.72, 45],
  'belch-escape': [248, 1.24, 0.35, 'footsteps/sole-honk', 0.72, 1.66],
  'recoil-allergy': [158, 1.01, 0.83, 'pit/donkey-punch', 0.85, 1.58],
  'belch-allergy': [185, 1.43, -0.69, 'footsteps/sole-mosquito', 0.81, 1.34],
  'recoil-roast': [133, 1.29, -0.24, 'mobile/boneclatter', 0.44, 1.64, 79],
  'belch-roast': [178, 1.48, -0.62, 'footsteps/sole-hiss', 0.63, 1.54],
  'recoil-dice': [190, 1.5, -0.29, 'mobile/rib-xylophone', 0.79, 1.22, 48],
  'belch-dice': [252, 1.29, 0.36, 'pit/coin', 0.52, 1.52],
  'recoil-bloom': [252, 1.69, -0.91, 'mobile/giblet-pop', 0.57, 1.18, 115],
  'belch-bloom': [245, 1.1, -0.37, 'mobile/bouquet-chomp', 0.72, 1.46, 86],
  'recoil-twins': [126, 1.14, 0.32, 'pit/donkey-punch', 0.74, 1.25],
  'belch-twins': [212, 1.42, -0.6, 'pit/gut-spray', 0.7, 1.65],
  'recoil-pinata': [169, 1.34, 0.16, 'mobile/tissue-stretch', 0.42, 1.84],
  'belch-pinata': [226, 1.07, 0.53, 'footsteps/sole-burst', 0.67, 1.52],
  'recoil-chomper': [129, 1.55, -0.48, 'mobile/tooth-plink', 0.82, 1.23],
  'belch-chomper': [209, 1.14, 0.64, 'mobile/flap', 0.46, 1.68, 32],
  'recoil-burger': [212, 1.42, -0.72, 'pit/meat-slap', 0.73, 1.47],
  'belch-burger': [194, 1.15, 0.68, 'pit/glue-pop', 0.72, 1.21],
  'recoil-ghost': [221, 1.37, -0.59, 'mobile/vacuum-pack', 0.73, 1.64],
  'belch-ghost': [267, 1.07, 0.67, 'mobile/soul-reject', 0.63, 1.7],
};

export function answerScore(id) {
  const cue = cues[id];
  if (!cue) return;
  const [at, speed, bend, sound, weight, rate, trim = 0] = cue;
  return [
    ['*', 0, 1, speed, 418, 0, bend],
    [sound, at, weight, rate, 407 - at, trim],
  ];
}
