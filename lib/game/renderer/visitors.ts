import { MOVES } from '../equipment/second';
import { EXTRA_RELICS } from '../equipment/catalogue';
import { booksCloud } from '../acts/delivery';
import type { Texture } from 'pixi.js';
import { isKitWorld } from '../catalogue/kits';
import type { WorldId } from '../content';
import type { Playbill } from '../acts/casting';
import { SIDESHOW_ART } from '../effects/motion/spectator-motion';
import { frameAtlas, guestSheets } from './atlas';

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

async function dress(stage: Stage, sheet: keyof typeof guestSheets) {
  const frames = guestSheets[sheet];
  const key = Object.keys(frames)[0];
  if (!key || stage.textures[key]) return;
  const art = await stage.artwork.load('/arcade/' + sheet + '.webp');
  if (!stage.disposed && !stage.textures[key])
    frameAtlas(stage.textures, frames, art);
}

type Sheet = keyof typeof guestSheets;

function venue(id: WorldId): Sheet[] {
  return isKitWorld(id) ? ['tour-rails', `kit-${id}`] : [];
}

// Downloads and GPU uploads must choose the same casts, even on a retry.
function bookings(bill?: Playbill) {
  const cast: Sheet[] = [];
  if (!bill) return cast;
  const { opening, apex, finale } = bill;
  if (opening === 'cinema' || opening === 'bubbles' || opening === 'solar')
    cast.push(`kit-${opening}`);
  if (finale === 'billiards') cast.push('kit-billiards');
  if (apex === 'rally') cast.push('kit-rally');
  if (opening === 'saucer' || finale === 'invasion') cast.push('kit-saucer');
  if (finale === 'surgery') cast.push('kit-surgery');
  return cast;
}

/** Local crew, machines and rails must all be present before an act can
 * cache its sprites. Old venues don't reference any of the new sheets. */
export function loadVenue(stage: Stage, id: WorldId) {
  return Promise.all(venue(id).map((sheet) => dress(stage, sheet)));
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

/** Load only guests booked for this outing. The renderer shares and cancels
 * image requests on the same terms as ordinary course illustrations. */
export async function loadGuests(
  stage: Stage,
  ability: string,
  bill?: Playbill,
  equipment?: readonly string[],
) {
  await Promise.all([
    ...luggage(ability, equipment).map((key) => visit(stage, key)),
    booksCloud(ability, bill) && visit(stage, room(bill)),
    ...bookings(bill).map((sheet) => dress(stage, sheet)),
  ]);
}

const local = new Set([
  'nuclear-cloud',
  ...Object.values(SIDESHOW_ART).flat(),
  ...Object.values(guestSheets).flatMap(Object.keys),
]);

/** Keep cold characters decoded without making Pixi re-upload every guest
 * and every place we've visited when it collects idle image textures. */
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
    ...luggage(ability, equipment),
  ]);
  if (booksCloud(ability, bill)) {
    active.add(room(bill));
    active.add('nuclear-cloud');
  }
  for (const sheet of [...venue(id), ...bookings(bill)])
    for (const frame of Object.keys(guestSheets[sheet])) active.add(frame);
  const cast: Texture[] = [];
  for (const [key, texture] of Object.entries(stage.textures)) {
    const guest =
      local.has(key) ||
      key.startsWith('gear/') ||
      key.startsWith('stomp-') ||
      key.startsWith('lodger-');
    if (!guest || active.has(key)) cast.push(texture);
  }
  return cast;
}
