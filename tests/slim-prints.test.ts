import assert from 'node:assert/strict';
import { globSync, readFileSync, readdirSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import test from 'node:test';
import sharp from 'sharp';
import { hasSlimPrint, slimPrint } from '../lib/game/data/slim-prints';

const root = 'public/arcade/';
const pairs = readdirSync(root)
  .filter((file) => hasSlimPrint('/arcade/' + file))
  .map((file) => file.slice(0, -5))
  .concat('festive-head', 'festive-loose', 'festive-stamp');

/** Average difference of two pictures on a white page, from 0 to 255. */
async function difference(name: string) {
  const pixels = (type: string) =>
    sharp(root + name + type)
      .flatten({ background: '#fff' })
      .raw()
      .toBuffer({ resolveWithObject: true });
  const a = await pixels('.webp');
  const b = await pixels('.avif');
  assert.deepEqual(
    [a.info.width, a.info.height],
    [b.info.width, b.info.height],
    name,
  );
  let sum = 0;
  for (let i = 0; i < a.data.length; i++)
    sum += Math.abs((a.data[i] ?? 0) - (b.data[i] ?? 0));
  return sum / a.data.length;
}

void test('both files of every paired sheet show the same picture, and the small one is smaller', async () => {
  assert.ok(pairs.length > 60);
  let large = 0;
  let small = 0;
  for (const name of pairs) {
    const apart = await difference(name);
    assert.ok(apart < 7, name + ' differs by ' + apart);
    large += (await stat(root + name + '.webp')).size;
    small += (await stat(root + name + '.avif')).size;
  }
  assert.ok(small < large * 0.72, small + ' of ' + large);
});

void test('a browser that cannot decode the probe keeps every WebP and is asked only once', async (t) => {
  let asked = 0;
  const decoder = globalThis.createImageBitmap;
  t.after(() => {
    globalThis.createImageBitmap = decoder;
  });
  globalThis.createImageBitmap = () => {
    asked++;
    return Promise.reject(new DOMException('No decoder', 'InvalidStateError'));
  };
  const sheet = '/arcade/mayhem-sites-1.webp';
  assert.equal(await slimPrint('/arcade/weather.webp'), '/arcade/weather.webp');
  assert.equal(asked, 0);
  assert.deepEqual(await Promise.all([slimPrint(sheet), slimPrint(sheet)]), [
    sheet,
    sheet,
  ]);
  assert.equal(asked, 1);
});

void test('every style sheet that draws a paired sheet offers the AVIF the course downloads', () => {
  let drawn = 0;
  for (const file of globSync('app/**/*.css')) {
    const css = readFileSync(file, 'utf8');
    for (const [, path = ''] of css.matchAll(/url\('([^']+\.webp)'\)/g)) {
      if (!hasSlimPrint(path)) continue;
      const slim = path.replace(/webp$/, 'avif');
      assert.ok(css.includes(`url('${slim}') type('image/avif')`), path);
      drawn++;
    }
  }
  assert.ok(drawn > 20);
});
