/** Shared by the atlas slicer and the offline collider builder. */
export const COMPANY = {
  riot: {
    size: 256,
    cells: [
      'fireWagon',
      'pieClown',
      'cake',
      'haymaker',
      'banshee',
      'fireGoose',
    ],
  },
  'organ-recital': {
    size: 192,
    cells: ['bass', 'lungs', 'kidney', 'noodles', 'professor', 'breaker'],
  },
  discotheque: {
    size: 160,
    cells: ['bling', 'boomBox', 'sneaker', 'glitterBall', 'horns', 'vinyl'],
  },
  workshop: {
    size: 224,
    cells: ['chipper', 'bathtub', 'officer', 'prawn', 'hamper', 'anvil'],
  },
  vaudeville: {
    size: 224,
    cells: [
      'footlights',
      'magicRabbit',
      'topHat',
      'tuba',
      'ballerina',
      'tricep',
    ],
  },
  giblets: {
    size: 192,
    cells: [
      'intestines',
      'strayEye',
      'pianist',
      'carnivore',
      'pulse',
      'goatDoc',
    ],
  },
  laundry: {
    size: 192,
    cells: ['washer', 'pantaloons', 'highTea', 'hoover', 'flatIron', 'poodle'],
  },
  diner: {
    size: 192,
    cells: ['octoChef', 'hotcakes', 'grinder', 'cheddar', 'toaster', 'pickle'],
  },
  menagerie: {
    size: 192,
    cells: ['wiener', 'flamingo', 'walrus', 'bumble', 'pelican', 'cardShark'],
  },
  ceremony: {
    size: 192,
    cells: ['judgeEgg', 'casket', 'bride', 'groom', 'undertaker', 'pram'],
  },
  haberdashery: {
    size: 192,
    cells: ['tailor', 'proud', 'alarmed', 'cleanBones', 'gutSpool', 'ribbon'],
  },
  streetlight: {
    size: 256,
    cells: ['flirt', 'pucker', 'smooch', 'gasLamp', 'smitten', 'keyHeart'],
  },
  airsick: {
    size: 192,
    cells: [
      'captain',
      'queasy',
      'screaming',
      'aceLiver',
      'platelet',
      'parasol',
    ],
  },
  'blood-drive': {
    size: 224,
    cells: ['nurse', 'glutton', 'burntBug', 'flexPig', 'palePig', 'flatPig'],
  },
  dentition: {
    size: 224,
    cells: [
      'buck',
      'twinge',
      'squirrelSuit',
      'toothFairyBones',
      'dentist',
      'extract',
    ],
  },
  'house-calls': {
    size: 192,
    cells: [
      'airliner',
      'tennisDoc',
      'dachshund',
      'stork',
      'countKidney',
      'footPump',
    ],
  },
  supper: {
    size: 192,
    cells: [
      'breakfastPan',
      'platter',
      'sourTrio',
      'banquetFork',
      'toast',
      'ketchupQueen',
    ],
  },
  birdbrain: {
    size: 192,
    cells: ['aquaPenguin', 'sneezer', 'exposed', 'peacock', 'quill', 'plucked'],
  },
  pantomime: {
    size: 224,
    cells: [
      'costume',
      'hindMan',
      'foreMan',
      'gutPlunger',
      'seesaw',
      'propeller',
    ],
  },
  honours: {
    size: 192,
    cells: [
      'tapeworm',
      'portraitist',
      'giltFrame',
      'gavel',
      'agreement',
      'organist',
    ],
  },
  specimens: {
    size: 192,
    cells: ['overEasy', 'diamond', 'brainJar', 'blender', 'mutation', 'guinea'],
  },
  laboratory: {
    size: 192,
    cells: [
      'timeMachine',
      'dentalMagnet',
      'rubberGlove',
      'astroCow',
      'milkBlob',
      'printer',
    ],
  },
} as const;

/** These actors can enter before a reactive download would finish.
 * Every other grid is selected by the opening act or on first use. */
export const LAUNCH_SHEETS = [
  'airsick',
  'giblets',
  'riot',
] as const satisfies readonly (keyof typeof COMPANY)[];

/** A compact 4-across grid of whole sheets. Each cell uses the same
 * transparent gutter as the final illustration. */
export const DRESS_REHEARSAL = { size: 48, columns: 4 } as const;
