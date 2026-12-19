import { WORLDS } from '../content';
import { portraits } from '../crew/boss/portrait';
import { GEESE } from '../acts/jury';
import { COMPANY, DRESS_REHEARSAL } from '../catalogue/encores/company';
import { Texture, Rectangle } from 'pixi.js';
import { KITS, type KitWorld } from '../catalogue/kits';
import { EXPRESSIONS } from '../equipment/expressions';
import measurements from '../art-metrics.json';
import bandwagon from '../art/bandwagon-frames.json';
import crew from '../art/crew-frames.json';
import gnashers from '../art/gnashers-frames.json';
import weather from '../art/weather-frames.json';
import fans from '../art/fans-frames.json';
import cargo from '../art/cargo-frames.json';
import propFrames from '../art/prop-frames.json';

type Frames = Record<
  string,
  {
    left: number;
    top: number;
    width: number;
    height: number;
    logicalWidth?: number;
    logicalHeight?: number;
  }
>;

/** Full grids arrive one at a time while the pony is already running. */
export const companySheets: Record<string, Frames> = Object.fromEntries(
  Object.entries(COMPANY).map(([name, sheet]) => [
    name,
    costume(sheet.cells, sheet.size),
  ]),
);

function previewFrames(): Frames {
  const { size, columns } = DRESS_REHEARSAL;
  const frames: Frames = {};
  for (const [i, sheet] of Object.values(COMPANY).entries()) {
    const x = (i % columns) * size * 3;
    const y = Math.floor(i / columns) * size * 2;
    for (const [n, key] of sheet.cells.entries()) {
      frames[key] = {
        left: x + (n % 3) * size,
        top: y + Math.floor(n / 3) * size,
        width: size,
        height: size,
        logicalWidth: sheet.size,
        logicalHeight: sheet.size,
      };
    }
  }
  return frames;
}

/** The default sheet and each recolour share this physical cell layout. */
export const faceFrames = costume(EXPRESSIONS, 192);

/** Common course sheets indexed by their public short name. */
export const sheets: Record<string, Frames> = {
  crew,
  cargo,
  fans,
  weather,
  gnashers,
  bandwagon,
  faces: faceFrames,
  understudies: previewFrames(),
  'kit-pulp': costume(
    ['bloodCrown', 'clot', 'skidmark', 'angrySteak', 'splinter', 'bloodshot'],
    192,
  ),
  'kit-dental': costume(
    ['upperBite', 'muleBoot', 'madMolar', 'lowerBite', 'muleJet', 'holyMolar'],
    160,
  ),
  'kit-jury': costume(
    [...GEESE.map((j) => j.face), ...GEESE.map((j) => j.delight)],
    128,
  ),
  'kit-heckle': costume(
    [
      'snotRocket',
      'duckHorn',
      'knuckleSandwich',
      'littleShit',
      'hoofsAngel',
      'brainRunner',
    ],
    160,
  ),
  broadside: costume(
    ['panicWool', 'grand', 'pancake', 'piglet', 'heartPilot', 'eyeball'],
    224,
  ),
  ...propFrames,
};
/** Files whose originals are superseded by packed frames at runtime. */
export const packed = new Set(Object.values(propFrames).flatMap(Object.keys));

const localActors = new Set<string>([
  ...Object.values(KITS).flatMap((kit) => Object.values(kit)),
  ...Object.values(COMPANY).flatMap((sheet) => Array.from<string>(sheet.cells)),
]);

/** The original manifest still includes art packed into the course atlases. */
export const requiredSprites = Object.keys(measurements).filter(
  (key) =>
    !(key in crew || key in cargo || key in fans || localActors.has(key)),
);

/** Build the atlas frames only after every download has succeeded. */
export function frameAtlas(
  textures: Record<string, Texture>,
  frames: Frames,
  sheet: Texture,
) {
  for (const [key, rect] of Object.entries(frames)) {
    // UVs address physical texels. Sprite bounds, filters and headwear still
    // see the individual image's logical dimensions through Texture.orig.
    const orig =
      rect.logicalWidth && rect.logicalHeight
        ? new Rectangle(0, 0, rect.logicalWidth, rect.logicalHeight)
        : undefined;
    textures[key] = new Texture({
      source: sheet.source,
      frame: new Rectangle(rect.left, rect.top, rect.width, rect.height),
      orig,
      label: key,
    });
  }
}

/** One optional costume sheet per guest, in rows of three square cells. */
function costume(keys: readonly string[], size = 256): Frames {
  return Object.fromEntries(
    keys.map((k, i) => [
      k,
      {
        left: (i % 3) * size,
        top: Math.floor(i / 3) * size,
        width: size,
        height: size,
      },
    ]),
  );
}

const courses = Object.entries(KITS);
function venue(key: KitWorld) {
  return costume(Object.values(KITS[key]), 224);
}

const venues = {
  'kit-reef': venue('reef'),
  'kit-feast': venue('feast'),
  'kit-jurassic': venue('jurassic'),
  'kit-opera': venue('opera'),
  'kit-gut': venue('gut'),
  'kit-clock': venue('clock'),
  'kit-glue': venue('glue'),
  'kit-chapel': venue('chapel'),
  'kit-vault': venue('vault'),
  'kit-radio': venue('radio'),
  'kit-hatchery': venue('hatchery'),
  'kit-uranus': venue('uranus'),
} satisfies Record<`kit-${KitWorld}`, Frames>;

const challengers: Record<`grudge-${string}`, Frames> = Object.fromEntries(
  WORLDS.map(({ id }) => ['grudge-' + id, costume(portraits(id), 224)]),
);

const rails: Frames = Object.fromEntries(
  courses.map(([key], i) => [
    key + 'Rail',
    { left: 0, top: i * 64, width: 1024, height: 64 },
  ]),
);

/** Not in the first-download list. Each of these ensembles has its own call. */
export const guestSheets = Object.assign(
  {
    ...venues,
    'tour-rails': rails,
    'kit-last-rites': costume(
      ['bossCrown', 'bossHalo', 'bossKO', 'bossWing', 'bossDown', 'bossJet'],
      160,
    ),
    'kit-revenge': costume(
      [
        'bloodyQuill',
        'clawSwitch',
        'yolkEye',
        'henPeek',
        'henPilot',
        'henSalute',
      ],
      192,
    ),
    'kit-solar': costume(
      ['skillet', 'omelette', 'fryup', 'rooster', 'frankfurter', 'ketchup'],
      224,
    ),
    'kit-bubbles': costume(
      ['whale', 'deflated', 'dentures', 'chef', 'sudsy', 'plug'],
      224,
    ),
    'kit-cinema': costume(
      ['lantern', 'reel', 'auteur', 'rotten', 'slate', 'tomato'],
      192,
    ),
    'kit-billiards': costume([
      'gob',
      'chomp',
      'tongue',
      'peeper',
      'molar',
      'ticker',
    ]),
    'kit-rally': costume(
      ['pottyJudge', 'pottyQueen', 'pottySnob', 'throne', 'knickers', 'briefs'],
      192,
    ),
    'kit-saucer': costume(
      ['pilot', 'bloomers', 'saturn', 'vacant', 'slug', 'beef'],
      192,
    ),
    'kit-surgery': costume([
      'surgeon',
      'pincers',
      'snip',
      'bobbin',
      'needle',
      'frank',
    ]),
  },
  challengers,
);

/** Drop frame subscriptions without destroying the shared underlying sources. */
export function releaseAtlases(textures: Record<string, Texture>) {
  for (const frames of [
    ...Object.values(sheets),
    ...Object.values(guestSheets),
  ]) {
    for (const key of Object.keys(frames)) textures[key]?.destroy(false);
  }
}
