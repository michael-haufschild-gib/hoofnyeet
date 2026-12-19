// Write an importable Spine skeleton next to lossless PNGs of the existing
// drawings. Keep the editor's native image sizes without stretching the rig.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { masterDirectory } from '../optimize-images.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const target = join(root, 'output', 'spine', 'buttercup');
const art = join(target, 'images');
const source = join(root, 'lib/game/art/spine/buttercup.json');
const rig = JSON.parse(await readFile(source, 'utf8'));
const masters = new Map();
await mkdir(art, { recursive: true });
for (const slot of Object.values(rig.skins[0].attachments)) {
  for (const [name, region] of Object.entries(slot)) {
    if (!masters.has(name)) {
      const input = join(masterDirectory, 'sprites', name + '.webp');
      const size = await sharp(input)
        .png()
        .toFile(join(art, name + '.png'));
      masters.set(name, size);
    }
    const { width, height } = masters.get(name);
    region.scaleX = region.width / width;
    region.scaleY = region.height / height;
    region.width = width;
    region.height = height;
  }
}
await writeFile(
  join(target, 'buttercup.json'),
  JSON.stringify(rig, null, 2) + '\n',
);
