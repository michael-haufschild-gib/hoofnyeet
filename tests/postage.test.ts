import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { postscript } from '../app/post/letters';
import { stampCard, STAMP_KINDS } from '../lib/game/catalogue/mastery';
import { WORLDS } from '../lib/game/content';

void test('the postal service delivers all 36 illustrated jokes, without cutting a single sticker', async () => {
  const replies = new Set<string>();
  let total = 0;
  for (const { id } of WORLDS) {
    const source = await readFile('public/arcade/post/' + id + '.webp');
    const { data, info } = await sharp(source)
      .extractChannel(3)
      .raw()
      .toBuffer({ resolveWithObject: true });
    total += source.length;
    const { width, height } = info;
    assert.equal(width, height * STAMP_KINDS.length);
    assert.equal(height, 224);
    for (const [i, kind] of STAMP_KINDS.entries()) {
      const card = stampCard(id, kind);
      replies.add(postscript(card));
      // A lone ballet leg and a stack of eyeballs are both tall, thin figures.
      // Check the ink against each figure's own box, and the long axis separately.
      let solid = 0,
        edge = 0,
        left = height,
        right = 0,
        top = height,
        bottom = 0;
      for (let y = 0; y < height; y++)
        for (let x = 0; x < height; x++) {
          const alpha = data[y * width + i * height + x] ?? 0;
          if (alpha > 127) {
            solid++;
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
          }
          if (Math.min(y, x, height - y - 1, height - x - 1) < 3) edge += alpha;
        }
      assert.equal(edge, 0, card.id);
      const span = right - left + 1,
        rise = bottom - top + 1;
      assert.ok(Math.max(span, rise) >= height - 16, card.id);
      assert.ok(Math.min(span, rise) > height * 0.32, card.id);
      const coverage = solid / (span * rise);
      assert.ok(coverage > 0.36 && coverage < 0.89, card.id + ' ' + coverage);
    }
  }
  assert.equal(replies.size, 36);
  assert.ok(total < 700 * 1024, 'album is only fetched on demand');
});
