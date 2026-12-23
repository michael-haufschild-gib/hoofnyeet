/** A row of places, then the same places one horse later. */
function ruins(names) {
  return [...names, ...names.map((name) => name + '-ruin')];
}

/** The same places, one second before the horse. They share the frame of the
 * intact drawing, so one can replace the other without a jump. */
function fears(names) {
  return names.map((name) => name + '-fear');
}

/** Eight consecutive drawings of one effect. */
function reel(name) {
  return Array.from({ length: 8 }, (_, i) => name + '-' + i);
}

/** Grid, frame size and drawings of every painted sheet, in reading order. */
export const sheets = {
  casualties: {
    smoke: true,
    columns: 4,
    rows: 3,
    size: 236,
    names: [
      'boots',
      'skeleton',
      'fountain',
      'rocket',
      'puddle',
      'ash',
      'kebab',
      'halves',
      'soul',
      'inside-out',
      'burst',
      'ablaze',
    ],
  },
  sun: {
    columns: 3,
    rows: 2,
    size: 420,
    names: [
      'sun',
      'sun-nervous',
      'sun-scream',
      'sun-melting',
      'sun-burnt',
      'sun-egg',
    ],
  },
  sweet: {
    columns: 4,
    rows: 2,
    size: 232,
    // The first sun of each row was painted again on its own sheet.
    names: [
      '',
      'bird',
      'butterfly',
      'daisy',
      '',
      'bird-hell',
      'butterfly-hell',
      'daisy-hell',
    ],
  },
  'sites-1': {
    columns: 3,
    rows: 2,
    size: 480,
    smoke: true,
    names: ruins(['lemonade', 'petting', 'wedding']),
  },
  'sites-2': {
    columns: 3,
    rows: 2,
    size: 480,
    smoke: false,
    names: ruins(['hospital', 'vegan', 'nursery']),
  },
  'sites-3': {
    columns: 3,
    rows: 2,
    size: 480,
    smoke: true,
    names: ruins(['fireworks', 'church', 'reactor']),
  },
  'sky-1': {
    columns: 3,
    rows: 2,
    size: 480,
    smoke: true,
    names: ruins(['balloon', 'airliner', 'stork']),
  },
  'sky-2': {
    columns: 3,
    rows: 2,
    size: 480,
    smoke: true,
    names: ruins(['geese', 'sleigh', 'angels']),
  },
  'xmas-1': {
    columns: 3,
    rows: 2,
    size: 480,
    smoke: true,
    names: ruins(['grotto', 'gingerbread', 'snowmen']),
  },
  'xmas-2': {
    columns: 3,
    rows: 2,
    size: 480,
    smoke: true,
    names: ruins(['tree', 'dinner', 'workshop']),
  },
  'xmas-fear': {
    columns: 3,
    rows: 2,
    size: 480,
    smoke: true,
    names: fears([
      'grotto',
      'gingerbread',
      'snowmen',
      'tree',
      'dinner',
      'workshop',
    ]),
  },
  'xmas-props': {
    columns: 4,
    rows: 3,
    size: 260,
    smoke: false,
    names: [
      'santa-hat',
      'cane-lamp',
      'fir',
      'gifts',
      'drift',
      'snowchild',
      'nutcracker',
      'bauble',
      'cane-bits',
      'pudding',
      'gingerhalf',
      'antlers',
    ],
  },
  'xmas-headwear': {
    columns: 2,
    rows: 1,
    size: 400,
    smoke: false,
    names: ['santa-worn', 'santa-worn-ears'],
  },
  dust: {
    columns: 4,
    rows: 2,
    size: 400,
    smoke: false,
    names: reel('dust'),
    centres: [
      [168, 312],
      [490, 296],
      [862, 280],
      [1270, 278],
      [214, 722],
      [612, 726],
      [976, 726],
      [1324, 716],
    ],
  },
  gush: {
    columns: 4,
    rows: 2,
    size: 400,
    smoke: false,
    names: reel('gush'),
    centres: [
      [209, 256],
      [535, 246],
      [911, 238],
      [1300, 262],
      [205, 716],
      [576, 722],
      [930, 728],
      [1291, 748],
    ],
  },
  'fear-1': {
    columns: 3,
    rows: 2,
    size: 480,
    smoke: false,
    names: fears([
      'lemonade',
      'petting',
      'wedding',
      'hospital',
      'vegan',
      'nursery',
    ]),
  },
  'fear-2': {
    columns: 3,
    rows: 2,
    size: 480,
    smoke: true,
    names: fears([
      'fireworks',
      'church',
      'reactor',
      'balloon',
      'airliner',
      'stork',
    ]),
  },
  'fear-3': {
    columns: 3,
    rows: 2,
    size: 480,
    smoke: true,
    names: fears(['geese', 'sleigh', 'angels']),
  },
};
