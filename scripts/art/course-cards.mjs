import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { KITS } from '../../lib/game/catalogue/kits.ts';

const directory = 'public/arcade/cards';
const originals = {
  farm: 'arcade/borrowed-farm',
  candy: 'art/candy-crematorium',
  carnival: 'art/dark-carnival',
  office: 'art/horse-affairs',
  moon: 'art/cheese-moon',
  afterlife: 'art/afterlife-leisure',
};

function card(picture, id) {
  return sharp(picture)
    .resize(420)
    .webp({ quality: 60, effort: 6, smartSubsample: true })
    .toFile(directory + '/' + id + '.webp');
}

/** The level browser can show every venue at once. The scrapbook can
 * show every souvenir. Neither needs to decode a full stage or outfit. */
export async function courseCards() {
  await mkdir(directory, { recursive: true });
  for (const [id, image] of Object.entries(originals)) {
    await card('public/' + image + '.webp', id);
  }
  for (const [id, kit] of Object.entries(KITS)) {
    await card('assets/source-art/arcade/' + id + '.png', id);
    for (const [key, col, row] of [
      [kit.prop, 1, 0],
      [kit.cargo, 0, 1],
    ]) {
      await sharp('public/arcade/kit-' + id + '.webp')
        .extract({ left: col * 224, top: row * 224, width: 224, height: 224 })
        .resize(152)
        .webp({ quality: 77, effort: 5 })
        .toFile(directory + '/' + key + '.webp');
    }
  }
}
