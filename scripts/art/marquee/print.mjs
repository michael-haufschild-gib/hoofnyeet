// Compile the title with the official Spine loader. The player only needs
// native compositor timelines and a single resolution of the painted sheet.
import { readFile, writeFile } from 'node:fs/promises';
import {
  AtlasAttachmentLoader,
  SkeletonJson,
  TextureAtlas,
} from '@esotericsoftware/spine-core';
import sharp from 'sharp';
import { titleDrawings } from '../../../app/poster.ts';
import { editorFiles } from '../spine/editor.mjs';
import { letteringPaint } from './lettering.mjs';
import { marqueePaint } from './paint.mjs';
import { compilePoster } from './timeline.mjs';

const folder = 'assets/source-art/marquee/';
const editorial = 'output/spine/marquee/';
const destination = 'public/arcade/';

function paint(brush) {
  return brush.clone().linear([1, 1, 1, 255 / 240], [0, 0, 0, -7]);
}

async function layout(print, atlas, paints) {
  const tiles = [];
  for (const frame of atlas.regions) {
    const { name, x, y, width, height } = frame;
    const input = await paint(paints[name])
      .resize(width, height, { fit: 'fill' })
      .png()
      .toBuffer();
    tiles.push({ input, left: x, top: y });
  }
  const { width, height } = atlas.pages[0];
  const background = { r: 0, g: 0, b: 0, alpha: 0 };
  const image = await sharp({
    create: { width, height, channels: 4, background },
  })
    .composite(tiles)
    .png()
    .toBuffer();
  await writeFile(
    editorial + (print === 'wordmark' ? 'wordmark.png' : 'sheet.png'),
    image,
  );
  return image;
}

async function exportSizes(image, name) {
  const previous = sharp.concurrency();
  try {
    sharp.concurrency(1);
    for (const width of titleDrawings[name].widths) {
      const file = destination + name + '-' + width;
      const art = sharp(image).resize(width);
      await art
        .clone()
        .avif({ quality: 67, chromaSubsampling: '4:4:4', effort: 6 })
        .toFile(file + '.avif');
      await art
        .webp({
          quality: 83,
          smartSubsample: true,
          alphaQuality: 85,
          effort: 5,
        })
        .toFile(file + '.webp');
    }
  } finally {
    sharp.concurrency(previous);
  }
}

async function print(name, drawings) {
  const source = JSON.parse(await readFile(folder + name + '.json', 'utf8'));
  const paints = await drawings();
  // The two sparks and the two eyes share drawings at different scales.
  // Keep each attachment's pose when the editor reads the PNG dimensions.
  await editorFiles(
    name,
    source,
    (path) => {
      const fit = source.skins[0].attachments[path][path];
      return paint(paints[path]).resize(
        Math.round(fit.width),
        Math.round(fit.height),
        { fit: 'fill' },
      );
    },
    'marquee',
  );
  if (process.argv.includes('--editor-only')) return;

  const atlas = new TextureAtlas(
    await readFile(folder + name + '.atlas', 'utf8'),
  );
  const data = new SkeletonJson(
    new AtlasAttachmentLoader(atlas),
  ).readSkeletonData(source);

  const sheet = await layout(name, atlas, paints);
  await exportSizes(sheet, name);
  await compilePoster(data, source, name);
}

await print('buttercup', marqueePaint);
await print('wordmark', letteringPaint);
