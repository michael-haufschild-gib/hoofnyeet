import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';

// Each exposed torso fills cell six. Its ink can be a sphere, a folded
// stomach or a burger. A rim traced around the original rib cage can
// stick a bright yellow rectangle out from behind the replacement.
const side = 168;
function reach(alpha, u, v) {
  for (let i = 119; i > 0; --i) {
    const x = Math.floor(84 + u * i);
    const y = Math.floor(84 + v * i);
    if (x >= 0 && x < side && y >= 0 && y < side && alpha[y * side + x] >= 128)
      return i;
  }
  throw Error('Missing torso centre');
}
async function outline(id) {
  const alpha = await sharp('public/arcade/wipeout-' + id + '.webp')
    .extract({ left: 0, top: 2 * side, width: side, height: side })
    .extractChannel('alpha')
    .raw()
    .toBuffer();
  const points = [];
  for (let k = 0; k < 48; ++k) {
    const angle = (2 * Math.PI * k) / 48;
    const u = Math.cos(angle);
    const v = Math.sin(angle);
    const r = (reach(alpha, u, v) * 100) / side;
    points.push(Math.round(u * r), Math.round(v * r));
  }
  return points;
}

/** Refresh the locator even on partial repacks. The same pose is used
 * for all coats, so these tiny polygons cost no extra GPU texture. */
export async function writeOutlines(ids, dir) {
  const shapes = {};
  for (const id of ids.toSorted())
    shapes['wipeout-' + id + '-6'] = await outline(id);
  await writeFile(dir + 'outlines.json', JSON.stringify(shapes) + '\n');
}
