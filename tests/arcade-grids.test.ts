import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import test from 'node:test';
import sharp from 'sharp';
import measurements from '../lib/game/art-metrics.json';
import { artGeometry } from '../lib/game/art/geometry';
import { arrivals } from '../lib/game/data/fourth';
import { KITS } from '../lib/game/catalogue/kits';
import { companySheets, guestSheets, sheets } from '../lib/game/renderer/atlas';

const file = (name: string) => 'public/arcade/' + name + '.webp';
const shapes = new Map(Object.entries(measurements));
const cards = new Set<string>(
  Object.values(KITS).flatMap((kit) => [kit.prop, kit.cargo]),
);
const measured = new Set([
  ...Object.keys(companySheets),
  ...Object.keys(KITS).map((id) => 'kit-' + id),
  'cargo',
]);
const grids: typeof companySheets = { ...companySheets };
for (const [name, frames] of Object.entries({ ...sheets, ...guestSheets })) {
  if (name.startsWith('kit-') || name === 'cargo' || name === 'broadside')
    grids[name] = frames;
}

async function size(names: string[]) {
  const files = await Promise.all(names.map((name) => stat(file(name))));
  return files.reduce((sum, entry) => sum + entry.size, 0);
}

void test('company sheets, kits and scrapbook cutouts stay within their separate transfer budgets', async () => {
  const company = await size(Object.keys(companySheets));
  const kits = await size(
    Object.keys(grids).filter((name) => !companySheets[name]),
  );
  const souvenirs = await size(Array.from(cards, (key) => 'cards/' + key));
  const preview = await size(['understudies']);
  assert.ok(preview < 150 * 1024, 'first cast ' + preview);
  assert.ok(company < 1536 * 1024, 'full cast ' + company);
  const fourth = await size(arrivals.map(({ id }) => 'kit-' + id));
  const cutouts = await size(
    arrivals.flatMap(({ id }) =>
      [KITS[id].prop, KITS[id].cargo].map((key) => 'cards/' + key),
    ),
  );
  assert.ok(fourth < 6 * 64 * 1024, 'new guest kits ' + fourth);
  assert.ok(cutouts < 75 * 1024, 'new souvenirs ' + cutouts);
  // The original six pulp cells occupied 51,666 bytes on their own.
  // Count them against the same course limit. Only the new strip gets
  // its own allowance, with no additional request for the final pose.
  const strip = Math.max(0, (await size(['kit-pulp'])) - 51666);
  assert.ok(strip < 12 * 1024, 'crushed Buttercup ' + strip);
  assert.ok(kits - fourth - strip < 1580 * 1024, 'course art ' + kits);
  assert.ok(souvenirs - cutouts < 150 * 1024, 'souvenirs ' + souvenirs);
});

function read(name: string) {
  return sharp(file(name)).raw().toBuffer({ resolveWithObject: true });
}
type Sheet = Awaited<ReturnType<typeof read>>;
type Frame = { left: number; top: number; width: number; height: number };

function opacity(sheet: Sheet, x: number, y: number) {
  return sheet.data.readUInt8(4 * (y * sheet.info.width + x) + 3);
}

function checkSeams(key: string, sheet: Sheet, frame: Frame) {
  const { left, top, width, height } = frame;
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < width; i++) {
      assert.equal(opacity(sheet, left + i, top + j), 0, key);
      assert.equal(opacity(sheet, left + i, top + height - j - 1), 0, key);
    }
    for (let i = 0; i < height; i++) {
      assert.equal(opacity(sheet, left + j, top + i), 0, key);
      assert.equal(opacity(sheet, left + width - j - 1, top + i), 0, key);
    }
  }
}

function checkGrid(name: string, key: string, full: Sheet, frame: Frame) {
  const { width, height } = frame;
  if (key === 'flatButtercup') {
    assert.equal(name, 'kit-pulp');
    assert.deepEqual(frame, { left: 4, top: 388, width: 344, height: 84 });
    assert.deepEqual([full.info.width, full.info.height], [576, 476]);
    assert.ok(opacity(full, 4 + 146, 388 + 49) > 220, 'Missing flattened body');
    checkSeams(key, full, { left: 0, top: 384, width: 352, height: 92 });
    return;
  }
  const extension = name === 'kit-pulp' ? 92 : 0;
  assert.deepEqual(
    [full.info.width, full.info.height],
    [3 * width, 2 * height + extension],
    name,
  );
  checkSeams(key, full, frame);
}

// Decode before resizing so WebP shrink-on-load cannot shift the outline.
async function checkPreview(
  key: string,
  full: Sheet,
  frame: Frame,
  preview: Sheet,
  rect: Frame,
) {
  const { left, top, width, height } = rect;
  const expected = await sharp(full.data, { raw: full.info })
    .extract(frame)
    .resize(width, height)
    .extractChannel('alpha')
    .raw()
    .toBuffer();
  let peak = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = opacity(preview, left + x, top + y);
      if (!x || !y || x === width - 1 || y === height - 1)
        assert.equal(a, 0, key);
      peak = Math.max(peak, Math.abs(a - expected.readUInt8(y * width + x)));
    }
  }
  assert.ok(peak <= 12, key + ' alpha drift ' + peak);
}

void test('stand-ins and souvenirs align with their full cells and leave the gutters clear', async () => {
  const preview = await read('understudies');
  assert.deepEqual(
    [preview.info.width, preview.info.height, preview.info.channels],
    [576, 576, 4],
  );
  for (const [name, frames] of Object.entries(grids)) {
    const full = await read(name);
    assert.equal(full.info.channels, 4, name);
    for (const [key, frame] of Object.entries(frames)) {
      const { width, height, left, top } = frame;
      checkGrid(name, key, full, frame);
      if (measured.has(name)) {
        const geometry = shapes.get(key);
        if (!geometry) assert.fail('Missing hull ' + key);
        assert.deepEqual(
          [geometry.width, geometry.height],
          [width, height],
          key,
        );
        for (const [u, v] of artGeometry(key).hull) {
          if (u === undefined || v === undefined)
            assert.fail('Missing contact ' + key);
          const x = left + Math.round(u * width);
          const y = top + Math.round(v * height);
          assert.ok(
            opacity(full, x, y) > 120,
            key + ' contact ' + x + ', ' + y,
          );
        }
      }
      if (companySheets[name]) {
        const rect = sheets.understudies?.[key];
        if (!rect) assert.fail('Missing stand-in ' + key);
        assert.deepEqual(
          [rect.logicalWidth, rect.logicalHeight],
          [width, height],
          key,
        );
        await checkPreview(key, full, frame, preview, rect);
      } else if (cards.has(key)) {
        const card = await read('cards/' + key);
        assert.deepEqual(
          [card.info.width, card.info.height, card.info.channels],
          [152, 152, 4],
          key,
        );
        await checkPreview(key, full, frame, card, {
          left: 0,
          top: 0,
          width: 152,
          height: 152,
        });
      }
    }
  }
});
