import { readdir, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import retakes from '../../../lib/game/special/retakes.json' with { type: 'json' };
import sharp from 'sharp';
import { castSheet } from './cells.mjs';
import { CLOSE_UP, savePicture } from '../mayhem/sheet.mjs';
import { names } from '../../../lib/game/special/names.ts';
import { writeRig } from './skeleton.mjs';

const dir = 'assets/source-art/special';
const target = join(dir, 'rigs');

async function rehearsals() {
  const cast = {};
  for (const file of await readdir(import.meta.dirname)) {
    if (!file.startsWith('act-')) continue;
    const troupe = await import('./' + file);
    Object.assign(cast, troupe);
  }
  return cast;
}

// Hold the costume between the wind-up and reaction. The bright green
// worm keeps its hat under the binoculars. The brick travels separately.
async function substitutions(id) {
  if (id === 'hatchery') return { 7: join(dir, 'duck-slipper.png') };
  const match = { afterlife: [0, 7], aviary: [1, 8], farm: [2, 4] }[id];
  if (!match) return;
  const [column, index] = match;
  const take = await sharp(join(dir, 'double-takes.png'))
    .extract({ left: column * 512, top: 0, width: 512, height: 512 })
    .png()
    .toBuffer();
  return { [index]: take };
}

export async function actors(cast, pack = true) {
  await mkdir(target, { recursive: true });
  for (const [id, lines] of Object.entries(cast)) {
    const source = join(dir, id + '.png');
    const rig = writeRig(id, lines);
    const extra = retakes[id];
    if (pack)
      await savePicture(
        await castSheet(
          source,
          128,
          await substitutions(id),
          extra && { file: join(dir, extra[0] + '.png'), row: extra[1] },
        ),
        'public/arcade/special-' + id,
        { quality: 85, alphaQuality: 92, smartSubsample: true, effort: 6 },
        CLOSE_UP,
      );
    await writeFile(join(target, id + '.json'), JSON.stringify(rig) + '\n');
  }
}

export async function printShow(pack = true) {
  const pieces = await rehearsals();
  const moves = Object.values(pieces)
    .flat()
    .map((s) => s.move);
  if (
    moves.length !== names.length - 1 ||
    names.slice(1).some((_, i) => !moves.includes(i + 1))
  )
    throw Error('Incomplete roster');
  await actors(pieces, pack);
  if (pack) await packQuiet();
}
if (process.argv[1]?.endsWith('/special/stage.mjs')) await printShow();

/** Alternate props use the identical mesh, so switches preserve the running pose. */
export async function packQuiet() {
  for (let i = 1; i <= 5; i++) {
    const source = join(dir, 'quiet-' + i + '.png');
    await savePicture(
      await castSheet(source, 96),
      'public/arcade/special-quiet-' + i,
      { quality: 86, alphaQuality: 92, smartSubsample: true, effort: 6 },
      CLOSE_UP,
    );
  }
}
