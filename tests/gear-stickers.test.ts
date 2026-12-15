import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import { RELICS, relicArt } from '../lib/game/content';

void test('each bonus has its own small sticker with no neighboring sprites in the cut', async () => {
  const paths = RELICS.map((r) => relicArt(r.id));
  assert.equal(new Set(paths).size, RELICS.length);
  let bytes = 0;
  let inSet = 0;
  for (const name of paths) {
    const src = await fs.readFile('public' + name);
    bytes += src.length;
    if (++inSet === 30) {
      assert.ok(bytes < 260000, 'Set of 30 stickers weighs ' + bytes);
      bytes = 0;
      inSet = 0;
    }
    const { data, info } = await sharp(src)
      .extractChannel(3)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height } = info;
    assert.equal(width, height, name);
    assert.ok(width >= 160 && width <= 240, name);
    assert.ok(src.length < 15000, name);
    let solid = 0;
    for (const [i, a] of data.entries()) {
      if (a < 45) continue;
      const x = i % width,
        y = Math.floor(i / width);
      assert.ok(x > 1 && y > 1 && x < width - 2 && y < height - 2, name);
      solid++;
    }
    assert.ok(solid > width * height * 0.15, name);
  }
  assert.equal(inSet, 0, 'Each set is five sheets of six stickers');
  assert.equal(relicArt('../../'), relicArt('helmet'));
});
