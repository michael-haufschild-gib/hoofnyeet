import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import sharp from 'sharp';
import { KITS } from '../lib/game/catalogue/kits';
import { guestSheets } from '../lib/game/renderer/atlas';

void test('the six guest rails loop behind the gallop without borrowing neighbouring rows', async () => {
  const packed = await readFile('public/arcade/tour-rails.webp');
  const atlas = sharp(packed);
  const { width, height } = await atlas.metadata();
  const frames = guestSheets['tour-rails'];
  assert.ok(packed.length < 48 * 1024);
  const courses = Object.keys(KITS);
  assert.deepEqual([width, height], [1024, 64 * courses.length]);
  const profiles = new Set<string>();
  for (const [index, world] of courses.entries()) {
    const frame = frames[world + 'Rail'];
    if (!frame) assert.fail('No stand for ' + world);
    assert.deepEqual(frame, {
      left: 0,
      top: index * 64,
      width: 1024,
      height: 64,
    });
    const row = await atlas
      .clone()
      .extract(frame)
      .extractChannel(3)
      .raw()
      .toBuffer();
    const profile: number[] = [];
    for (let y = 0; y < frame.height; y++) {
      const strip = row.subarray(frame.width * y, frame.width * (y + 1));
      const gap = Math.abs((strip.at(0) ?? -1) - (strip.at(-1) ?? -1));
      assert.ok(gap <= 1, world + ' seam at ' + y);
      const occupied = strip.filter((alpha) => alpha > 120).length;
      profile.push(occupied);
      if (y < 3 || y >= frame.height - 3)
        assert.equal(strip.some(Boolean), false, world);
      if (y < 21)
        assert.ok(occupied < frame.width * 0.3, world + ' obscures faces');
    }
    assert.ok(profile.includes(frame.width), world + ' rail has a gap');
    assert.ok(
      profile.reduce((a, b) => a + b, 0) > row.length * 0.24,
      world + ' rail too thin',
    );
    profiles.add(profile.join(','));
  }
  assert.equal(profiles.size, courses.length);
});
