import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import sharp from 'sharp';
import { anatomyCells, cutaways } from '../lib/game/crash/injury/atlas';

const path = 'public/arcade/butchery.webp';
const cells = anatomyCells();
const stride = 1215;
type Cell = (typeof cells)[string];

void test('the 18 fitted torsos retain their exact registered silhouettes through WebP compression', async () => {
  const bytes = await readFile(path);
  assert.ok(bytes.length < 400 * 1024);
  const { data, info } = await sharp(bytes)
    .extractChannel('alpha')
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [stride, 990]);
  // Hash only the original alpha masks, in mesh order. The encoder can
  // change paint quality without invalidating any fitted limb seams.
  const masks = createHash('sha256');
  for (const name of cutaways) {
    const cell = cells[name] ?? assert.fail(name);
    assert.deepEqual([cell.width, cell.height], [162, 120]);
    for (let y = 0; y < cell.height; y++) {
      const start = (cell.top + y) * stride + cell.left;
      masks.update(data.subarray(start, start + cell.width));
    }
  }
  assert.equal(
    masks.digest('hex'),
    'cef26d5eb31cfefc5cf8189b8069e1a51f1836bbae9f20f09fabe5c61828b906',
  );
});

const neighbours = [-4, 4, -stride * 4, stride * 4];

function inspect(data: Buffer, cell: Cell) {
  const { left, top, width, height } = cell;
  let margin = Infinity;
  let spill = 0;
  let edge = 0;
  let cream = 0;
  for (let i = 0; i < height * width; i++) {
    const x = i % width;
    const y = Math.floor(i / width);
    const p = ((top + y) * stride + left + x) * 4;
    const alpha = data.readUInt8(p + 3);
    if (!alpha) continue;
    margin = Math.min(margin, x, y, width - 1 - x, height - 1 - y);
    const r = data.readUInt8(p);
    const g = data.readUInt8(p + 1);
    const b = data.readUInt8(p + 2);
    spill = Math.max(spill, ((b - Math.max(r, g)) * alpha) / 255);
    if (alpha < 128) continue;
    if (neighbours.every((n) => data.readUInt8(p + 3 + n) >= 64)) continue;
    edge++;
    if (r > 175 && g > 159 && b > 105 && r + 15 >= b) cream++;
  }
  return { margin, spill, edge, cream };
}

void test('only the flying guests wear a continuous cream outline, with clean gutters on all 72 cells', async () => {
  const data = await sharp(path).raw().toBuffer();
  assert.equal(Object.keys(cells).length, 72);
  for (const [name, frame] of Object.entries(cells)) {
    const guest = name.startsWith('organ');
    const { margin, spill, edge, cream } = inspect(data, frame);
    assert.equal(margin, guest ? 2 : 4, name);
    assert.ok(spill < 48, name + ' blue fringe');
    assert.ok(edge > 100, name);
    assert.ok(guest ? cream / edge > 0.95 : cream / edge < 0.15, name);
  }
});
