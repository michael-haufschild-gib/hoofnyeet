import { format } from 'oxfmt';
import { COMPANY } from '../lib/game/catalogue/encores/company.ts';
// Measure the opaque silhouette, including its contact points, once at build time.
import fs from 'node:fs/promises';
import { KITS } from '../lib/game/catalogue/kits.ts';
import sharp from 'sharp';
import { masterDirectory } from './optimize-images.mjs';
import { join } from 'node:path';
const manifest = JSON.parse(
  await fs.readFile('public/art/sprites.json', 'utf8'),
);
const metrics = {};
const cross = (o, a, b) =>
  (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
for (const [id, path] of Object.entries(manifest)) {
  // Physics uses the authored silhouette, independent of texture compression.
  const master = join(masterDirectory, path.replace('/art/', ''));
  const source = await fs.access(master).then(
    () => master,
    () => 'public' + path,
  );
  metrics[id] = await measure(sharp(source));
}
for (const sheet of ['crew', 'cargo']) {
  const frames = JSON.parse(
    await fs.readFile('lib/game/art/' + sheet + '-frames.json', 'utf8'),
  );
  for (const [id, frame] of Object.entries(frames)) {
    metrics[id] = await measure(
      sharp('public/arcade/' + sheet + '.webp').extract(frame),
    );
  }
}
// Stage gags stand on the same measured feet as the bodies in the simulation.
/** @type {Array<[string, {cells: string[],size:number}]>} */
const stages = Object.entries(KITS).map(([course, kit]) => [
  'kit-' + course,
  { cells: Object.values(kit), size: 224 },
]);
for (const [sheet, { size, cells }] of [
  ...stages,
  ...Object.entries(COMPANY),
]) {
  const atlas = sharp('public/arcade/' + sheet + '.webp');
  for (const [cell, key] of cells.entries()) {
    const left = (cell % 3) * size;
    const top = Math.floor(cell / 3) * size;
    metrics[key] = await measure(
      atlas.clone().extract({ left, top, width: size, height: size }),
    );
  }
}

// Walk one side of the convex hull in sorted order, excluding the shared endpoint.
function hullSide(points) {
  const out = [];
  for (const p of points) {
    while (out.length >= 2 && cross(out.at(-2), out.at(-1), p) <= 0) out.pop();
    out.push(p);
  }
  return out.slice(0, -1);
}

async function measure(image) {
  const { data, info } = await image
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const points = [];
  for (let y = 0; y < info.height; y++) {
    const row = [];
    for (let x = 0; x < info.width; x++)
      if (data[(y * info.width + x) * 4 + 3] > 120) row.push(x);
    if (row.length) points.push([row[0], y], [row.at(-1), y]);
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const boundary = [...hullSide(points), ...hullSide([...points].reverse())];
  // Nearby pixels tend to differ by just one or two. Ship their exact
  // integer offsets and reconstruct normalized UVs only for actors on stage.
  const steps = [];
  let x = 0,
    y = 0;
  for (const [u, v] of boundary) {
    steps.push(u - x, v - y);
    x = u;
    y = v;
  }
  return { width: info.width, height: info.height, steps };
}
const path = 'lib/game/art-metrics.json';
const { code, errors } = await format(path, JSON.stringify(metrics), {
  printWidth: 80,
});
if (errors.length) throw new Error('Could not format the collider manifest');
await fs.writeFile(path, code);
console.log(`Measured ${Object.keys(metrics).length} sprite silhouettes.`);
