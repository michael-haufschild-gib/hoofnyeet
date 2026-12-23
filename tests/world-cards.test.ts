import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { stat, readFile } from 'node:fs/promises';
import { evidence } from '../app/panels/scrapbook-panel';
import { DISASTER_COUNT, WORLDS } from '../lib/game/content';
import { requiredSprites } from '../lib/game/data/sprite-list';
import { guestSheets, sheets } from '../lib/game/renderer/atlas';
import { artGeometry } from '../lib/game/art/geometry';
import { KITS } from '../lib/game/catalogue/kits';

void test('the level browser and a complete scrapbook need no full course uploads', async () => {
  let bytes = 0,
    count = 0;
  const cards = new Set<string>();
  for (const world of WORLDS) {
    const file = 'public/arcade/cards/' + world.id + '.webp';
    const { width, height } = await sharp(file).metadata();
    bytes += (await stat(file)).size;
    assert.deepEqual([width, height], [420, 280]);
    for (const index of world.disasters.keys()) {
      cards.add(evidence(world, index));
      cards.add(evidence(world, index, 'prop'));
      count++;
    }
  }
  assert.equal(count, 96);
  assert.equal(count, DISASTER_COUNT);
  assert.ok(bytes < 246 * 1024, 'Level thumbnails: ' + bytes);
  for (const file of cards) {
    assert.match(file, /^\/(art\/sprites|arcade\/cards)\/[^/]+\.webp$/);
    assert.ok((await stat('public' + file)).size > 500, file);
  }
});

void test('loading two courses cannot replace another costume, guest or prop', () => {
  const seats = new Map<string, string>();
  for (const [sheet, frames] of Object.entries({ ...sheets, ...guestSheets })) {
    for (const frame of Object.keys(frames)) {
      assert.ok(
        !seats.has(frame),
        frame + ' sits on ' + sheet + ' and ' + seats.get(frame),
      );
      seats.set(frame, sheet);
    }
  }
  for (const key of Object.values(KITS).flatMap((kit) => Object.values(kit))) {
    assert.ok(seats.has(key));
    assert.ok(!requiredSprites.includes(key));
  }
});

void test('all eighteen guest sets keep contact with their collision shapes, in menu and game', async () => {
  assert.equal(Object.keys(KITS).length, 18);
  const css = await readFile('app/arcade/illustrations.css', 'utf8');
  for (const [course, kit] of Object.entries(KITS)) {
    const file = 'public/arcade/kit-' + course + '.webp';
    const picture = sharp(file);
    const meta = await picture.metadata();
    assert.deepEqual([meta.width, meta.height], [672, 448]);
    assert.ok((await stat(file)).size < 92 * 1024);
    assert.match(
      css,
      new RegExp(
        '\\.crew-' + kit.guest + '\\s*\\{[^}]*kit-' + course + '\\.webp',
      ),
    );
    for (const [i, key] of Object.values(kit).entries()) {
      const alpha = await picture
        .clone()
        .extract({
          left: (i % 3) * 224,
          top: Math.floor(i / 3) * 224,
          width: 224,
          height: 224,
        })
        .extractChannel(3)
        .raw()
        .toBuffer();
      assert.ok(alpha.filter((x) => x > 128).length > 224 * 224 * 0.14, key);
      for (let row = 0; row < 224; row++) {
        assert.equal(alpha[row * 224], 0, key);
        assert.equal(alpha[row * 224 + 223], 0, key);
      }
      const geometry = artGeometry(key);
      assert.deepEqual([geometry.width, geometry.height], [224, 224]);
      for (const [x = 0, y = 0] of geometry.hull) {
        assert.ok(
          (alpha[Math.round(x * 224) + 224 * Math.round(y * 224)] ?? 0) > 115,
          key + ' contact ' + x + ', ' + y,
        );
      }
    }
  }
});

void test('each boss has three isolated cels on a single phone-sized strip', async () => {
  for (const { id } of WORLDS) {
    const path = 'public/arcade/grudge-' + id + '.webp';
    const thumb = 'public/arcade/cards/rival-' + id + '.webp';
    const cutout = await sharp(thumb).metadata();
    assert.deepEqual(
      [cutout.width, cutout.height, cutout.hasAlpha],
      [160, 160, true],
      id,
    );
    assert.ok((await stat(thumb)).size < 15 * 1024, id);

    const art = sharp(path);
    const { width, height } = await art.metadata();
    assert.deepEqual([width, height], [672, 224], id);
    assert.ok((await stat(path)).size < 64 * 1024, id);
    const mates = new Set<string>();
    for (const left of [0, 224, 448]) {
      const alpha = await art
        .clone()
        .extract({ left, top: 0, width: 224, height: 224 })
        .extractChannel('alpha')
        .raw()
        .toBuffer();
      mates.add(alpha.toString('base64'));
      assert.ok(alpha.filter((n) => n > 180).length > 11000, id);
      for (let i = 0; i < alpha.length; i++)
        if (
          (i % 224 < 5 || i % 224 > 218 || i < 1120 || i >= 219 * 224) &&
          alpha[i]! > 12
        )
          assert.fail(id + ' bleeds into the next cell');
    }
    assert.equal(mates.size, 3, id);
  }
});
