import retakes from '../special/retakes.json';
import { quietSheets } from '../special/costumes';
import { WORLDS } from '../content';
import { WILD_FEET, type Foot } from '../catalogue/shoes/footwear';
import accessories from '../effects/viscera/foot-props.json';
import { rivalPart } from '../art/rivals/company';
import { portraits } from '../crew/boss/portrait';
import { GEESE } from '../acts/jury';
import { COMPANY, DRESS_REHEARSAL } from '../catalogue/encores/company';
import { Texture, Rectangle } from 'pixi.js';
import { KITS, type KitWorld, TRACKSIDE_FANS } from '../catalogue/kits';
import { EXPRESSIONS } from '../equipment/expressions';
import passengers from '../art/passengers-frames.json';
import surrender from '../art/surrender-frames.json';
import bandwagon from '../art/bandwagon-frames.json';
import crew from '../art/crew-frames.json';
import gnashers from '../art/gnashers-frames.json';
import weather from '../art/weather-frames.json';
import cargo from '../art/cargo-frames.json';
import propFrames from '../art/prop-frames.json';
import mayhem from '../mayhem/frames.json';
import party from '../mayhem/party/frames.json';
import monsters from '../art/jaws/monsters.json';
import soloists from '../effects/opera/soloist-frames.json';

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
export const faceFrames: Frames = {
  ...costume(EXPRESSIONS, 192),
  nearLid: { left: 6, top: 1926, width: 65, height: 52 },
  farLid: { left: 86, top: 1926, width: 54, height: 39 },
};

/** Common course sheets indexed by their public short name. */
export const sheets: Record<string, Frames> = {
  crew,
  cargo,
  weather,
  gnashers,
  bandwagon,
  faces: faceFrames,
  surrender,
  passengers,
  understudies: previewFrames(),
  'kit-pulp': {
    ...costume(
      ['bloodCrown', 'clot', 'skidmark', 'angrySteak', 'splinter', 'bloodshot'],
      192,
    ),
    flatButtercup: { left: 4, top: 388, width: 344, height: 84 },
  },
  'kit-lens': costume(
    ['heckleFinger', 'fist', 'thumbsup', 'openPalm', 'elbowBone', 'redGlove'],
    88,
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

function venue(key: KitWorld) {
  return costume(Object.values(KITS[key]), 224);
}

const specials: Record<`special-${string}`, Frames> = Object.fromEntries(
  [...WORLDS.map(({ id }) => id), 'air', 'ground'].map((id) => [
    'special-' + id,
    costume(
      Array.from(
        { length: Object.prototype.hasOwnProperty.call(retakes, id) ? 12 : 9 },
        (_, i) => 'special-' + id + '-' + i,
      ),
      128,
    ),
  ]),
);

Object.assign(
  specials,
  Object.fromEntries(
    Object.entries(quietSheets).map(([id, names]) => [id, costume(names, 96)]),
  ),
);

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
  'kit-morgue': venue('morgue'),
  'kit-flume': venue('flume'),
  'kit-aviary': venue('aviary'),
  'kit-crypt': venue('crypt'),
  'kit-noon': venue('noon'),
  'kit-nebula': venue('nebula'),
} satisfies Record<`kit-${KitWorld}`, Frames>;

const challengers: Record<`grudge-${string}`, Frames> = Object.fromEntries(
  WORLDS.map(({ id }) => ['grudge-' + id, costume(portraits(id), 224)]),
);

const rails: Record<`rail-${string}`, Frames> = Object.fromEntries(
  WORLDS.map(({ id }) => [
    'rail-' + id,
    { [id + 'Rail']: { left: 0, top: 0, width: 1024, height: 64 } },
  ]),
);

/** The paintings of what lies under each road. */
const grounds: Record<`ground-${string}`, Frames> = Object.fromEntries(
  WORLDS.map(({ id }) => [
    'ground-' + id,
    { ['ground-' + id]: { left: 0, top: 0, width: 1536, height: 453 } },
  ]),
);

function shoeProps(id: Foot, top: number): Frames {
  return Object.fromEntries(
    accessories[id].map((name, i) => [
      'sole-' + id + '-' + name,
      { left: i * 128, top, width: 128, height: 96 },
    ]),
  );
}

const guests: Record<`stomp-${string}`, Frames> = Object.fromEntries(
  WILD_FEET.map((id) => [
    'stomp-' + id,
    {
      ['stomp-' + id]: { left: 0, top: 0, width: 448, height: 448 },
      ...shoeProps(id, 448),
    },
  ]),
);

// The roadside ambush, the tread and its props share a local texture.
// All regions retire alongside the venue's background.
const offcuts: Record<`offcut-${string}`, Frames> = Object.fromEntries(
  WORLDS.map(({ id }) => [
    'offcut-' + id,
    {
      ['offcut-' + id]: { left: 0, top: 0, width: 256, height: 256 },
      ['joint-' + id]: { left: 0, top: 256, width: 256, height: 160 },
      ...Object.fromEntries(
        Array.from({ length: 6 }, (_, i) => [
          rivalPart(id, i),
          {
            left: 256 + (i % 2) * 128,
            top: Math.floor(i / 2) * 128,
            width: 128,
            height: 128,
          },
        ]),
      ),
      ...shoeProps(id, 416),
    },
  ]),
);

const fans: Record<`fan-${string}`, Frames> = Object.fromEntries(
  TRACKSIDE_FANS.map((name) => ['fan-' + name, costume([name + 'Fan'], 128)]),
);

/** Not in the first-download list. Each of these ensembles has its own call. */
export const guestSheets = Object.assign(
  {
    ...venues,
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
  Object.assign(
    Object.assign({}, challengers, specials),
    Object.assign({}, mayhem, party, monsters),
    soloists,
  ),
  Object.assign(Object.assign({}, rails, grounds, guests), offcuts, fans),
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
