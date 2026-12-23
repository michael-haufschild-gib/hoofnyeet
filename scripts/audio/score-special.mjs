// Studio cue sheet. Every attack and payoff follows the authored Spine
// times, so adjusting an action does not leave its audio a frame behind.
// Entries select a second ElevenLabs take and set its tape speed.
const beats = [
  // Cow, teeth
  ['sole-suck', 0.93, 'jaw-snap', 1.2],
  ['glue-pop', 1.13, 'meat-slap', 0.91],
  ['bent-axle', 1.42, 'giblet-squeak', 0.89],
  ['boneclatter', 1.44, 'teethchomp', 1.4],
  ['tissue-stretch', 1.23, 'tooth-plink', 1.14],
  ['jaw-snap', 1.3, 'coin', 1.41],
  // Tickets, office
  ['receipt-rip', 1.48, 'sole-twang', 1.1],
  ['tissue-stretch', 1.52, 'air-biscuit', 1.29],
  ['lid-knock', 1.22, 'sole-crack', 0.95],
  ['ban-hammer', 1.39, 'receipt-rip', 1.23],
  ['giblet-pop', 1.42, 'teethchomp', 1.08],
  ['baler', 1.1, 'sole-snap', 0.82],
  // Moon, afterlife
  ['sole-hiss', 1.29, 'squish', 0.83],
  ['sole-suck', 1.34, 'udder-zap', 1.32],
  ['bent-axle', 1.53, 'warning', 1.65],
  ['death-bell', 1.58, 'last-straw', 1.53],
  ['sole-honk', 1.61, 'sole-hiss', 1.53],
  ['bell-hammer', 1.56, 'lid-knock', 0.86],
  // Plungers, carving
  ['sole-suck', 0.91, 'sole-snap', 1.27],
  ['water', 1.6, 'coin', 1.37],
  ['sole-twang', 0.89, 'donkey-punch', 1.34],
  ['metalcrash', 1.6, 'giblet-squeak', 1.62],
  ['last-straw', 1.45, 'tooth-plink', 1.62],
  ['bone-kebab', 1.39, 'gallop', 1.61],
  // Fossils, opera
  ['ufo-sneeze', 1.27, 'meat-slap', 1.15],
  ['porcelain-smile', 1.67, 'lid-knock', 1.37],
  ['hide-scrape', 1.27, 'gobble-shot', 1.63],
  ['kick', 1.33, 'mule-bell', 1.14],
  ['contralto', 1.3, 'glassbreak', 1.32],
  ['crowd', 1.86, 'teethchomp', 0.83],
  // Gut, clocks
  ['gut-bomb', 1.19, 'glue-pop', 1.26],
  ['bowl-movement', 1.41, 'last-straw', 1.67],
  ['sole-snap', 1.34, 'lid-knock', 1.09],
  ['wringer', 1.41, 'tooth-plink', 0.97],
  ['peck-it', 1.58, 'donkey-punch', 1.71],
  ['bell-hammer', 1.67, 'boing', 1.03],
  // Glue, wedding
  ['pull-out', 1.38, 'meat-slap', 0.93],
  ['glue-pop', 1.28, 'woodbreak', 1.66],
  ['sole-snap', 1.53, 'jaw-snap', 1.08],
  ['lid-knock', 1.58, 'giblet-burp', 1.32],
  ['death-bell', 1.4, 'glassbreak', 1.64],
  ['pull-out', 1.53, 'ban-hammer', 1.13],
  // Money, radio
  ['boneclatter', 1.6, 'wringer', 1.35],
  ['retina-zap', 1.53, 'warning', 1.33],
  ['bent-axle', 1.65, 'blood-bag', 1.43],
  ['tooth-plink', 1.2, 'jaw-snap', 1.39],
  ['dead-air', 1.62, 'giblet-squeak', 1.11],
  ['mule-bell', 1.68, 'lid-knock', 1.23],
  // Hatchery, planet
  ['last-crack', 1.27, 'ufo-sneeze', 1.34],
  ['boot-cluck', 1.41, 'squish', 1.04],
  ['boot-birth', 1.23, 'hen-riot', 1.73],
  ['planet-fart', 1.05, 'tooth-plink', 1.52],
  ['air-biscuit', 1.2, 'hell-burp', 1.5],
  ['udder-zap', 1.49, 'giblet-pop', 0.68],
  // Air encores, ground encores
  ['sole-hiss', 1.55, 'glue-pop', 1.43],
  ['pan-seared', 1.45, 'coin', 0.87],
  ['equip', 1.18, 'vacuum-pack', 1.52],
  ['donkey-punch', 1.2, 'meat-slap', 0.77],
  ['lid-knock', 1.19, 'planet-fart', 1.28],
  ['boneclatter', 1.48, 'sole-crack', 1.43],
  // Mountains, water park
  ['crack-apart', 1.47, 'sole-twang', 1.63],
  ['udder-zap', 1.23, 'thaw', 1.31],
  ['bent-axle', 1.34, 'squish', 0.72],
  ['royal-flush', 1.52, 'sole-honk', 1.21],
  ['sole-hiss', 1.43, 'air-biscuit', 1.13],
  ['boing', 1.12, 'sunny-side', 1.39],
  // Birds, cemetery
  ['last-crack', 1.21, 'boot-cluck', 1.12],
  ['flap', 1.27, 'meat-slap', 1.34],
  ['jaw-snap', 1.56, 'peck-it', 1.3],
  ['woodbreak', 1.32, 'ribs-rise', 1.46],
  ['teethchomp', 1.48, 'giblet-squeak', 1.38],
  ['mule-bell', 1.41, 'last-straw', 1.32],
  // Saloon, outer space
  ['sole-snap', 0.88, 'sole-twang', 1.51],
  ['tumbleweed', 1.66, 'planet-fart', 1.15],
  ['glassbreak', 1.5, 'hell-burp', 1.28],
  ['world-cracks', 1.39, 'omelette', 1.49],
  ['meat-slap', 1.54, 'squish', 1.47],
  ['baler', 1.59, 'key-crash', 1.34],
];

const extra = {
  1: [88, 167, 249],
  7: [91, 178],
  8: [414, 562],
  9: [508, 711],
  10: [172, 306],
  15: [405, 644],
  19: [51, 101, 149, 197, 245, 293, 340],
  21: [798],
  28: [93, 189, 278, 351],
  32: [417, 674],
  36: [428, 681],
  39: [511],
  40: [167],
  48: [428],
  51: [404, 561],
  58: [403],
  66: [469],
  67: [141],
  72: [442],
  73: [194],
  77: [277, 352],
  78: [529, 706],
};

function pickup(move, source, turn) {
  const name = [7, 8, 15, 19, 32, 73].includes(move) ? 'self' : source;
  const direction = move === 32 || move === 15 ? -1 : 1;
  const rate = name === 'self' ? 0.85 : turn;
  return { name, direction, rate };
}

export function accents({ move, hit, kick }) {
  const [a, turn, b, pitch] = beats[move - 1];
  const notes = [
    { at: hit, name: a, pitch: turn, length: 191, gain: 0.74 },
    { at: kick, name: b, pitch, length: 259, gain: 1.06 },
  ];
  for (const [i, at] of (extra[move] ?? []).entries()) {
    const { name, direction, rate } = pickup(move, a, turn);
    notes.push({
      at,
      name,
      pitch: rate * 2 ** (direction * (i + 1) * 0.17),
      length: move === 19 ? 61 : 106,
      gain: 0.56 + 0.11 * (i % 3),
    });
  }
  return notes;
}
