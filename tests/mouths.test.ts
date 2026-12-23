import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test, { type TestContext } from 'node:test';
import { Mesh, Rectangle, Sprite, Texture, TextureSource } from 'pixi.js';
import { hourAt } from '../lib/game/acts/hours';
import {
  freshMouth,
  mouthAt,
  MOUTHS,
  type Monster,
  type MouthId,
} from '../lib/game/acts/mouths';
import monsters from '../lib/game/art/jaws/monsters.json';
import { isFestive } from '../lib/game/festive/season';
import { createGame, TRACK } from '../lib/game/game-state';
import { theatre } from './renderer-theatre';

const guests = Object.keys(MOUTHS).filter(
  (id): id is Monster => id !== 'dentures',
);

/** The course with one monster on the poster, and its picture if it came. */
async function booth(t: TestContext, mouth: MouthId, arrived = true) {
  const { r } = theatre(t);
  await r.load();
  const source = new TextureSource({ width: 512, height: 512 });
  const frames: Record<string, { width: number; height: number }> =
    Object.assign({}, ...Object.values(monsters));
  if (arrived)
    for (const [key, { width, height }] of Object.entries(frames))
      if (key.startsWith('jaw-' + mouth))
        r.textures[key] = new Texture({
          source,
          frame: new Rectangle(0, 0, width, height),
          label: key,
        });
  r.textures.tooth = Texture.WHITE;
  const s = createGame();
  Object.assign(s, { phase: 'runup', reactive: true, sceneTime: 3.1 });
  s.bill = { opening: 'solar', apex: 'rally', finale: 'opera', mouth };
  r.world.position.set(-TRACK.trampoline + 220, 332);
  r.w = 440;
  r.h = 390;
  const view = r.world.getChildByLabel('wind-up-teeth');
  if (!view) assert.fail('The trampoline is missing');
  const upper = view.getChildByLabel('upper-plate');
  const bed = view.getChildByLabel('tongue-bed');
  const snack = view.getChildByLabel('loose-molar');
  const head = view.getChildByLabel('monster-jaw');
  assert.ok(upper instanceof Sprite && snack instanceof Sprite);
  assert.ok(bed instanceof Mesh && head);
  const draw = () => {
    r.track.clear();
    r.gnashers?.draw(r.track, s, r.reduced, r);
    return head.children.find((doll) => doll.visible);
  };
  return { r, s, draw, upper, bed, snack };
}

void test('five tries at one course see two days and every kind of night', () => {
  for (const seed of [1, 719, 0xfffffff0]) {
    const week = [0, 1, 2, 3, 4].map((attempt) => hourAt(seed, attempt));
    assert.deepEqual(week.sort(), [
      'day',
      'day',
      'dusk',
      'midnight',
      'witching',
    ]);
  }
});

void test('every guest trampoline has a picture on disk and all four of its parts', () => {
  for (const id of guests) {
    const sheet = monsters[`jaw-${id}`];
    assert.ok(existsSync(`public/arcade/jaw-${id}.webp`), id);
    assert.deepEqual(
      Object.keys(sheet),
      ['upper', 'lower', 'bed', 'snack'].map((part) => `jaw-${id}-${part}`),
    );
  }
});

void test('a trampoline that has bitten her stays away for the next four jumps', () => {
  const recent: { mouth: MouthId }[] = [];
  const seen = new Set<MouthId>();
  for (let i = 0; i < 80; i++) {
    const mouth = freshMouth(Math.imul(i + 1, 48271), i % 4, recent);
    assert.ok(!recent.slice(0, 4).some((bill) => bill.mouth === mouth));
    recent.unshift({ mouth });
    seen.add(mouth);
  }
  assert.equal(seen.size, guests.length + Number(isFestive()));
  assert.equal(seen.has('gift'), isFestive());
  assert.equal(freshMouth(4711, 2, []), mouthAt(4711, 2));
});

void test('a guest hangs its own head on the hinge of the dentures and spits its snack out on launch', async (t) => {
  for (const id of guests) {
    const { r, s, draw, upper, bed, snack } = await booth(t, id);
    const doll = draw();
    if (!doll) assert.fail(id);
    assert.equal(upper.visible, false);
    assert.equal(bed.texture.label, `jaw-${id}-bed`);
    assert.equal(snack.visible, false, 'Nobody sees it coming');
    const closed = doll.y;
    Object.assign(s, { phase: 'approach', phaseTime: 0.3 });
    draw();
    assert.ok(doll.y < closed - 28, id);
    Object.assign(s, { phase: 'flight', launched: true, phaseTime: 0.2 });
    draw();
    assert.equal(snack.visible, true);
    assert.equal(snack.texture.label, `jaw-${id}-snack`);
    r.dispose();
  }
});

void test('the dentures stand in for a guest whose picture has not arrived', async (t) => {
  const { r, draw, upper, bed } = await booth(t, 'shark', false);
  assert.equal(draw(), undefined);
  assert.equal(upper.visible, true);
  assert.equal(bed.texture, r.textures.tongueBed);
  r.dispose();
});
