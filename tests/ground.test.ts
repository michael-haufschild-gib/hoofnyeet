import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  RenderTexture,
  Texture,
  TextureSource,
  type GenerateTextureOptions,
} from 'pixi.js';
import sharp from 'sharp';
import { bedrock } from '../lib/game/art/terrain';
import { WORLDS } from '../lib/game/content';
import { createGame } from '../lib/game/game-state';
import { guestSheets } from '../lib/game/renderer/atlas';
import { paintTerrain } from '../lib/game/renderer/course-layer';
import { theatre } from './renderer-theatre';

const sheets: Record<
  string,
  Record<string, { width: number; height: number }>
> = guestSheets;

async function painting(id: string) {
  const packed = await readFile('public/arcade/ground-' + id + '.webp');
  const { data, info } = await sharp(packed)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number) =>
    data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3);
  const gap = (a: number, b: number) => {
    let sum = 0;
    for (let y = 0; y < info.height; y++)
      for (let k = 0; k < 3; k++)
        sum += Math.abs((at(a, y)[k] ?? 0) - (at(b, y)[k] ?? 0));
    return sum / info.height / 3;
  };
  return { bytes: packed.length, info, at, gap };
}

void test('every cutaway repeats without a seam and ends in the colour that continues below it', async () => {
  let bytes = 0;
  for (const { id } of WORLDS) {
    const { info, at, gap, ...file } = await painting(id);
    bytes += file.bytes;
    const frame = sheets['ground-' + id]?.['ground-' + id];
    assert.deepEqual([frame?.width, frame?.height], [info.width, info.height]);
    const inside = Math.max(gap(700, 701), gap(300, 301), gap(1100, 1101));
    const seam = gap(info.width - 1, 0);
    assert.ok(seam < inside + 6, id + ' breaks at the seam: ' + seam);
    const floor = Number(bedrock(id, true));
    for (let x = 8; x < info.width; x += 190)
      for (const [k, shift] of [16, 8, 0].entries()) {
        const wanted = (floor >> shift) & 255;
        const found = at(x, info.height - 2)[k] ?? -1;
        assert.ok(
          Math.abs(found - wanted) < 9,
          id + ' has a step at the floor',
        );
      }
  }
  assert.ok(bytes < 2_750_000, 'The grounds take ' + bytes + ' bytes');
});

void test('a painting that arrives late replaces the plain ground once and keeps its density', (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  const densities: number[] = [];
  t.mock.method(
    r.app.renderer,
    'generateTexture',
    ({ resolution = 2 }: GenerateTextureOptions) => {
      densities.push(resolution);
      return RenderTexture.create({ width: 16, height: 16, resolution });
    },
  );
  const s = createGame();
  r.resize(390, 727);
  paintTerrain(r, s, 0);
  const plain = r.terrainTiles[0]?.texture;
  assert.equal(
    r.groundBase.tint,
    Number('0x' + String(bedrock('farm', false)).slice(1)),
  );
  const art = new Texture({
    source: new TextureSource({ resource: {}, width: 1536, height: 453 }),
  });
  r.textures['ground-farm'] = art;
  paintTerrain(r, s, 0);
  paintTerrain(r, s, 0);
  assert.equal(plain?.destroyed, true);
  assert.deepEqual(densities, [2, 2]);
  assert.equal(r.groundBase.tint, bedrock('farm', true));
  Object.assign(art.source, { resource: null });
  paintTerrain(r, s, 0);
  assert.equal(densities.length, 2);
  assert.equal(r.groundBase.tint, bedrock('farm', true));
});
