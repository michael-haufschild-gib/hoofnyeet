import { portraits } from '../crew/boss/portrait';
import { MOVES } from '../equipment/second';
import { EXTRA_RELICS } from '../equipment/catalogue';
import { booksCloud } from '../acts/delivery';
import type { Texture } from 'pixi.js';
import { hatById } from '../catalogue/cosmetics';
import { looseHats } from '../data/sprite-list';
import { isKitWorld, KITS } from '../catalogue/kits';
import type { WorldId } from '../content';
import type { Playbill } from '../acts/casting';
import { SIDESHOW_ART } from '../effects/motion/spectator-motion';
import { frameAtlas, guestSheets } from './atlas';
import { fanSheets } from './grandstand';

interface Stage {
  disposed: boolean;
  textures: Record<string, Texture>;
  artwork: { load: (path: string) => Promise<Texture> };
}

/** Only one unwitting neighbour appears through the hole. The selected
 * illustration follows the same act into recordings, cuts and links. */
export function room(bill?: Playbill) {
  switch (bill?.apex) {
    case 'cannon':
      return 'lodger-1';
    case 'rally':
      return 'lodger-2';
    case 'vortex':
      return 'lodger-3';
    default:
      return 'lodger-0';
  }
}

async function visit(stage: Stage, key: string) {
  if (stage.textures[key]) return;
  const illustration = await stage.artwork.load('/arcade/' + key + '.webp');
  if (!stage.disposed) stage.textures[key] = illustration;
}

function framesFor(sheet: Sheet) {
  const frames = guestSheets[sheet];
  if (!frames) throw new Error('Missing illustration grid for ' + sheet);
  return frames;
}

async function dress(stage: Stage, sheet: keyof typeof guestSheets) {
  const frames = framesFor(sheet);
  const key = Object.keys(frames)[0];
  if (!key || stage.textures[key]) return;
  const art = await stage.artwork.load('/arcade/' + sheet + '.webp');
  if (!stage.disposed && !stage.textures[key])
    frameAtlas(stage.textures, frames, art);
}

type Sheet = keyof typeof guestSheets;

function venue(id: WorldId): Sheet[] {
  const art: Sheet[] = [`rail-${id}`, ...fanSheets(id)];
  if (isKitWorld(id)) art.push(`kit-${id}`);
  return art;
}

// Downloads and GPU uploads must choose the same casts, even on a retry.
function bookings(bill?: Playbill) {
  const cast: Sheet[] = [];
  if (!bill) return cast;
  const { opening, apex, finale } = bill;
  if (bill.boot) cast.push('kit-revenge', 'kit-last-rites');
  if (opening === 'cinema' || opening === 'bubbles' || opening === 'solar')
    cast.push(`kit-${opening}`);
  if (finale === 'billiards') cast.push('kit-billiards');
  if (apex === 'rally') cast.push('kit-rally');
  if (opening === 'saucer' || finale === 'invasion') cast.push('kit-saucer');
  if (finale === 'surgery') cast.push('kit-surgery');
  return cast;
}

interface VenuePicture {
  key: string;
  path: string;
  sheet?: Sheet;
  boss?: boolean;
}

/** The rail, shoe, prop and six-cell cast follow the backdrop's lifetime.
 * Fans, guest acts and equipment can appear on other courses. */
export function venuePictures(id: WorldId) {
  const pictures: VenuePicture[] = [
    {
      key: portraits(id)[0],
      sheet: `grudge-${id}`,
      path: `/arcade/grudge-${id}.webp`,
      boss: true,
    },
    { key: id + 'Rail', sheet: `rail-${id}`, path: `/arcade/rail-${id}.webp` },
    { key: 'stomp-' + id, path: '/arcade/stomp-' + id + '.webp' },
    ...SIDESHOW_ART[id].map((key) => ({
      key,
      path: '/art/carnage/' + key + '.webp',
    })),
  ];
  if (isKitWorld(id)) {
    const sheet = `kit-${id}` as const;
    pictures.push({
      key: KITS[id].boss,
      path: '/arcade/' + sheet + '.webp',
      sheet,
    });
  }
  return pictures;
}

async function arrive(
  stage: Stage,
  { key, path, sheet }: VenuePicture,
  restore: boolean,
  retain: () => () => void,
) {
  if (!restore && stage.textures[key]) return;
  const release = retain();
  try {
    const image = await stage.artwork.load(path);
    // A returned sheet's original frames still belong to the same rig.
    if (stage.disposed || stage.textures[key]) return;
    if (sheet) frameAtlas(stage.textures, framesFor(sheet), image);
    else stage.textures[key] = image;
  } finally {
    release();
  }
}

/** Keep normal and challenge bookings independent. A retry on the same
 * backdrop can ask for the opponent while a regular event still loads.
 * Always reclaim an archived damage strip, even on a warm backdrop. */
export function loadVenue(
  stage: Stage,
  id: WorldId,
  booking: 'opening' | 'return' | 'opponent',
  retain: () => () => void,
) {
  const opponent = booking === 'opponent';
  const cast = venuePictures(id)
    .filter((p) => !!p.boss === opponent)
    .map((p) => arrive(stage, p, booking !== 'opening', retain));
  if (!opponent)
    for (const sheet of fanSheets(id)) cast.push(dress(stage, sheet));
  return Promise.all(cast);
}

const wardrobe = new Set<string>(EXTRA_RELICS.map((row) => row[0]));

// Never interpolate arbitrary save or invitation text into a media URL.
function luggage(ability: string, gear: readonly string[] = []) {
  const request = new Set([ability, ...gear]);
  if (request.has('fridge')) request.add('cod');
  return [...request]
    .filter(
      (id) =>
        wardrobe.has(id) ||
        (id === ability &&
          gear.includes(id) &&
          Object.prototype.hasOwnProperty.call(MOVES, id)),
    )
    .map((id) => 'gear/' + id);
}

function singles(
  ability: string,
  bill?: Playbill,
  equipment?: readonly string[],
) {
  const keys = luggage(ability, equipment);
  if (!bill?.boot && booksCloud(ability, bill)) keys.push(room(bill));
  return keys;
}

/** Load only guests booked for this outing. The renderer shares and cancels
 * image requests on the same terms as ordinary course illustrations. */
export async function loadGuests(
  stage: Stage,
  ability: string,
  bill?: Playbill,
  equipment?: readonly string[],
) {
  await Promise.all([
    ...singles(ability, bill, equipment).map((key) => visit(stage, key)),
    ...bookings(bill).map((sheet) => dress(stage, sheet)),
  ]);
}

const local = new Set([
  'nuclear-cloud',
  // The wardrobe and each recorded outfit prepare their own extras.
  ...looseHats,
  ...Object.values(SIDESHOW_ART).flat(),
  ...Object.values(guestSheets).flatMap(Object.keys),
]);

function visiting(key: string) {
  return (
    local.has(key) ||
    key.startsWith('gear/') ||
    key.startsWith('stomp-') ||
    key.startsWith('lodger-')
  );
}

/** Upload only the booked cast. Distant venues keep their framed texture
 * handles, but may have neither GPU allocations nor decoded pixels. */
export function courseCast(
  stage: Stage,
  id: WorldId,
  ability: string,
  bill?: Playbill,
  equipment?: readonly string[],
) {
  const active = new Set([
    'stomp-' + id,
    ...SIDESHOW_ART[id],
    ...singles(ability, bill, equipment),
    ...(bill?.boot ? portraits(id) : []),
  ]);
  if (id === 'moon') active.add(hatById('space').art);
  if (booksCloud(ability, bill)) active.add('nuclear-cloud');
  for (const sheet of [...venue(id), ...bookings(bill)])
    for (const frame of Object.keys(framesFor(sheet))) active.add(frame);
  const cast: Texture[] = [];
  for (const [key, texture] of Object.entries(stage.textures)) {
    if (!visiting(key) || active.has(key)) cast.push(texture);
  }
  return cast;
}
