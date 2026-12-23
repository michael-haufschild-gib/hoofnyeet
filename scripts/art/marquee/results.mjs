// Each costume gets its own page. The interview only loads the three
// painted pieces of the pony and gag in this round's photograph.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import {
  AtlasAttachmentLoader,
  SkeletonJson,
  TextureAtlas,
} from '@esotericsoftware/spine-core';
import sharp from 'sharp';
import { cast, dress, moods } from './costumes.mjs';
import { compileCurtain } from './timeline.mjs';

const folder = 'assets/source-art/marquee/';
const editorial = 'output/spine/press/';
const editorOnly = process.argv.includes('--editor-only');
const source = JSON.parse(await readFile(folder + 'press.json', 'utf8'));
const pages = [];
await mkdir(editorial + 'images', { recursive: true });

async function exportSkin(pony, row) {
  const { skin, file, parts, atlas, webp } = await dress(pony, row);
  const { attachments } = source.skins.find(({ name }) => name === skin);
  for (const [index, slot] of ['smile', 'belly', 'prop'].entries()) {
    const { width, height, path } = attachments[slot][slot];
    await sharp(parts[index].input)
      .resize(width, height, { fit: 'fill' })
      .png()
      .toFile(editorial + 'images/' + path + '.png');
  }
  if (!editorOnly) await writeFile('public/arcade/' + file, webp);
  pages.push(atlas);
}

for (const pony of cast) {
  for (const row of moods.keys()) await exportSkin(pony, row);
}

const manifest = pages.join('\n\n') + '\n';
const atlas = new TextureAtlas(manifest);
const data = new SkeletonJson(
  new AtlasAttachmentLoader(atlas),
).readSkeletonData(source);
await writeFile(
  editorial + 'press.json',
  JSON.stringify(source, null, 2) + '\n',
);
if (!editorOnly) {
  await writeFile(folder + 'press.atlas', manifest);
  await compileCurtain(data, source);
}
