import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { arrivals } from '../../lib/game/data/fourth.ts';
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
    .webp({ quality: 41, effort: 6, smartSubsample: true })
    .toFile(directory + '/' + id + '.webp');
}

async function discoveries(kit, cells) {
  for (const [index, key] of Object.values(kit).entries()) {
    if (key !== kit.prop && key !== kit.cargo) continue;
    await sharp(cells[index].input)
      .resize(152)
      .webp({
        quality: 77,
        alphaQuality: 73,
        effort: 5,
        smartSubsample: true,
      })
      .toFile(directory + '/' + key + '.webp');
  }
}

/** The level browser can show every venue at once. The scrapbook can
 * show every souvenir. Omit the packer to refresh only the level thumbnails. */
export async function packKitsAndCards(pack) {
  await mkdir(directory, { recursive: true });
  for (const [id, image] of Object.entries(originals)) {
    await card('public/' + image + '.webp', id);
  }
  for (const [id, kit] of Object.entries(KITS)) {
    const scene = arrivals.some((w) => w.id === id)
      ? 'assets/source-art/fury/places/' + id + '.webp'
      : 'assets/source-art/arcade/' + id + '.png';
    await card(scene, id);
    if (pack) await discoveries(kit, await pack('kit-' + id, 224, 80));
  }
}
