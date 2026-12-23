// Preserve distances in Spine units when handing a high-density or
// trimmed painting to the editor. Only regions need a scale correction.
// Weighted mesh vertices are already expressed in the bone's own space.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../output/spine/', import.meta.url));

export async function editorFiles(name, source, picture, folder = name) {
  const rig = structuredClone(source);
  const target = join(root, folder);
  const art = join(target, 'images');
  await mkdir(art, { recursive: true });
  const sizes = new Map();
  const slots = rig.skins.flatMap((skin) => Object.values(skin.attachments));
  for (const slot of slots) {
    for (const [key, region] of Object.entries(slot)) {
      const path = region.path ?? key;
      if (!sizes.has(path)) {
        const file = join(art, path + '.png');
        const drawing = await picture(path);
        sizes.set(path, await drawing.png().toFile(file));
      }
      resize(region, sizes.get(path));
    }
  }
  rig.skeleton.images = './images/';
  await writeFile(
    join(target, name + '.json'),
    JSON.stringify(rig, null, 2) + '\n',
  );
}

function resize(region, { width, height }) {
  if (region.type !== 'mesh') {
    region.scaleX = ((region.scaleX ?? 1) * region.width) / width;
    region.scaleY = ((region.scaleY ?? 1) * region.height) / height;
  }
  region.width = width;
  region.height = height;
}
