import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import sharp from 'sharp';
import { KITS } from '../lib/game/catalogue/kits';
import { guestSheets } from '../lib/game/renderer/atlas';

void test('all eighteen guest rails loop behind the gallop without borrowing neighbouring rows', async () => {
  let bytes = 0;
  const courses = Object.keys(KITS);
  assert.equal(courses.length, 18);
  const profiles = new Set<string>();
  for (const [index, world] of courses.entries()) {
    const packed = await readFile('public/arcade/rail-' + world + '.webp');
    bytes += packed.length;
    const atlas = sharp(packed);
    const { width, height } = await atlas.metadata();
    assert.deepEqual([width, height], [1024, 64]);
    const frame = guestSheets[`rail-${world}`]?.[world + 'Rail'];
    if (!frame) assert.fail('No stand for ' + world);
    assert.deepEqual(frame, {
      left: 0,
      top: 0,
      width: 1024,
      height: 64,
    });
    const pixels = await atlas.raw().toBuffer();
    const row = pixels.filter((_, index) => index % 4 === 3);
    const profile: number[] = [];
    for (let y = 0; y < frame.height; y++) {
      // Lossless WebP can change the RGB of fully transparent texels.
      if (index >= 6 && row[y * frame.width]) {
        const start: number = y * frame.width * 4;
        const end: number = start + (frame.width - 1) * 4;
        assert.deepEqual(
          pixels.subarray(start, start + 4),
          pixels.subarray(end, end + 4),
          world + ' color seam at ' + y,
        );
      }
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
  assert.ok(bytes < 48 * 1024, String(bytes));
});
