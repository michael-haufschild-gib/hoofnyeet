import fs from 'node:fs/promises';
import sharp from 'sharp';

const sheets = 'assets/source-art/arcade/';
const background = { r: 0, g: 0, b: 0, alpha: 0 };

async function carriagePart(left, top, width, height, sheet = 'bandwagon') {
  const region = await sharp(sheets + sheet + '.png')
    .extract({ left, top, width, height })
    .png()
    .toBuffer();
  return sharp(region).trim({ background, threshold: 15 });
}

/** The singer's eyes, lips and pearls are registered to her untrimmed square. */
export async function packBandwagon() {
  const layers = [];
  const frames = {};
  async function piece(name, input, left, top, width) {
    const { data, info } = await input
      .resize(width)
      .linear([1, 1, 1, 255 / 246], [0, 0, 0, -4])
      .png()
      .toBuffer({ resolveWithObject: true });
    layers.push({ input: data, left, top });
    frames[name] = { left, top, width: info.width, height: info.height };
  }

  await piece('soprano', sharp(sheets + 'prima-donna.png'), 4, 4, 368);
  await piece('wagonWheel', await carriagePart(0, 490, 417, 492), 380, 4, 128);
  await piece('stocking', await carriagePart(417, 490, 588, 492), 4, 378, 108);
  await piece('buckle', await carriagePart(1005, 490, 531, 492), 120, 378, 108);
  await piece('valance', await carriagePart(0, 0, 1536, 475), 4, 442, 450);
  // Four stage gestures ride in the spare space beside the wig.
  const prop = (x, y) => carriagePart(x, y, 616, 620, 'opera-parts');
  await piece('bellows', await prop(0, 634), 380, 142, 128);
  await piece('operaPoint', await prop(0, 6), 380, 294, 56);
  await piece('baton', await prop(634, 6), 440, 294, 68);
  await piece('quaver', await prop(634, 634), 236, 378, 64);
  await sharp({ create: { width: 512, height: 512, channels: 4, background } })
    .composite(layers)
    .webp({ quality: 78, effort: 5, alphaQuality: 92, smartSubsample: true })
    .toFile('public/arcade/bandwagon.webp');
  await fs.writeFile(
    'lib/game/art/bandwagon-frames.json',
    JSON.stringify(frames, null, 2) + '\n',
  );
}
