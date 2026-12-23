import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { Texture, TextureSource } from 'pixi.js';
import { theatre } from './renderer-theatre';
import type { Playbill } from '../lib/game/acts/casting';
import type { WorldId } from '../lib/game/content';
import { ownBoots } from './support/boots';
import { welcomeArt } from './support/welcome';

const rally: Playbill = {
  opening: 'inspector',
  apex: 'rally',
  finale: 'billiards',
};
const bath: Playbill = {
  opening: 'bubbles',
  apex: 'cannon',
  finale: 'surgery',
};
const solar: Playbill = {
  opening: 'solar',
  apex: 'witness',
  finale: 'carriage',
};
const cinema: Playbill = {
  opening: 'cinema',
  apex: 'shoal',
  finale: 'invasion',
};

function picture(image: Texture | undefined) {
  if (!image) assert.fail('Expected a decoded picture');
  return image;
}

async function tour(t: TestContext) {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  const sent: TextureSource[] = [];
  t.mock.method(
    r.app.renderer.prepare,
    'upload',
    async (batch: TextureSource[]) => {
      sent.push(...batch);
    },
  );
  await r.load();
  const stop = (
    world: WorldId,
    bill: Playbill,
    power: 'dynamite' | 'spring' = 'spring',
  ) => r.prepareLevel(world, 'buttercup', undefined, power, undefined, bill);
  function dormant() {
    const pictures = new Set(
      [...Object.values(r.textures), ...r.backgrounds.values()].map(
        (t) => t.source,
      ),
    );
    for (const picture of pictures) picture.unload();
    sent.length = 0;
  }
  return { r, stop, dormant, sent };
}

void test('a return trip uploads the booked cast, leaving evicted courses decoded for later', async (t) => {
  const { r, stop, dormant, sent } = await tour(t);
  await stop('farm', bath, 'dynamite');
  await stop('reef', rally, 'dynamite');
  await stop('moon', solar);
  const first = new Set(sent);
  dormant();
  await stop('opera', cinema);
  const names = (keys: string[]) =>
    keys.filter((key) => sent.includes(picture(r.textures[key]).source));
  const old = [
    'camera',
    'farmRail',
    'cowFan',
    ...ownBoots('farm', 'reef'),
    'offcut-farm',
    'special-farm-0',
    'nuclear-cloud',
    'lodger-1',
    'whale',
    'surgeon',
    ...welcomeArt('farm'),
    'lobster',
    'reefRail',
    'guardFan',
    'sealFan',
    'offcut-reef',
    'special-reef-0',
    'pottyQueen',
    'gob',
    'lunar-blender',
    'skillet',
  ];
  assert.deepEqual(names(old), []);
  for (const key of old) {
    const sprite = picture(r.textures[key]);
    assert.equal(sprite.destroyed, false, key);
    assert.ok(first.has(sprite.source), key);
  }
  const art = [
    'head',
    'heart',
    'diva',
    'operaRail',
    'clerkFan',
    'stomp-opera',
    'offcut-opera',
    'special-opera-0',
    'special-air-0',
    'special-ground-0',
    'pilot',
    'lantern',
  ];
  assert.deepEqual(names(art), art);
  assert.ok(sent.includes(picture(r.backgrounds.get('opera')).source));
  assert.equal(new Set(sent).size, sent.length);
  sent.length = 0;
  await stop('farm', bath, 'dynamite');
  const guests = [
    'camera',
    'farmRail',
    'cowFan',
    ...ownBoots('farm'),
    'offcut-farm',
    'special-farm-0',
    'nuclear-cloud',
    'lodger-1',
    'whale',
    'surgeon',
    ...welcomeArt('farm'),
  ];
  assert.deepEqual(names(old), guests);
  assert.ok(sent.includes(picture(r.backgrounds.get('farm')).source));
  assert.equal(sent.length, guests.length + 1);
});

void test('two overlapping courses after eviction each warm their props and share just one copy of the common sheets', async (t) => {
  const { r, stop, dormant, sent } = await tour(t);
  await stop('moon', cinema);
  await stop('reef', rally);
  await stop('farm', solar, 'dynamite');
  dormant();
  await Promise.all([stop('reef', rally), stop('farm', solar, 'dynamite')]);
  for (const key of [
    'lobster',
    'reefRail',
    'sealFan',
    'guardFan',
    'farmRail',
    'cowFan',
    'stomp-reef',
    'offcut-reef',
    'special-reef-0',
    'camera',
    'stomp-farm',
    'offcut-farm',
    'special-farm-0',
    'skillet',
    'gob',
    'pottyJudge',
    'head',
    'nuclear-cloud',
    'lodger-0',
  ]) {
    const src = picture(r.textures[key]).source;
    assert.equal(sent.filter((s) => s === src).length, 1, key);
  }
  for (const key of [
    'lantern',
    'pilot',
    'lunar-blender',
    ...ownBoots('moon'),
    'offcut-moon',
    'moonRail',
    'mouseFan',
  ])
    assert.ok(!sent.includes(picture(r.textures[key]).source), key);
});

void test('retiring distant scenery keeps all decoded prints, the current course and pictures shared by a clip', async (t) => {
  const { r, sent, stop } = await tour(t);
  const { ArenaArtwork } = await import('../lib/game/renderer/asset-loading');
  const { worldById } = await import('../lib/game/content');
  const clip = new ArenaArtwork();
  t.after(() => clip.dispose());
  await stop('farm', solar);
  await stop('moon', rally);
  await stop('reef', rally);
  const farm = picture(r.backgrounds.get('farm'));
  const moon = picture(r.backgrounds.get('moon'));
  const reef = picture(r.backgrounds.get('reef'));
  const pixels = moon.source.resource;
  assert.equal(await clip.load(worldById('moon').art), moon);
  const evicted: string[] = [];
  for (const [id, texture] of r.backgrounds)
    texture.source.on('unload', () => evicted.push(id));
  r.lastWorld = 'farm';
  await stop('opera', solar);
  await stop('reef', rally);
  assert.deepEqual(evicted, []);
  clip.dispose();
  await stop('opera', solar);
  assert.deepEqual(evicted, ['moon']);
  assert.equal(r.backgrounds.get('moon'), moon);
  assert.equal(moon.destroyed, false);
  assert.equal(moon.source.resource, pixels);
  sent.length = 0;
  await stop('moon', rally);
  assert.ok(sent.includes(moon.source));
  assert.ok(!sent.includes(farm.source));
  assert.ok(!sent.includes(reef.source));
  assert.equal(r.backgrounds.get('moon'), moon);
});

void test('a challenge puts only its real opponent behind the tear, retiring the damage strip with the venue', async (t) => {
  const { r, stop, dormant, sent } = await tour(t);
  const last: Playbill = {
    ...solar,
    boot: { mode: 'tour', campaign: 'classic', stage: 8, clue: 'pilot' },
  };
  const key = 'grudge-moon-0';
  await stop('moon', cinema);
  assert.equal(r.textures[key], undefined);
  assert.equal(r.textures.bossCrown, undefined);
  await stop('moon', last, 'dynamite');
  assert.equal(r.textures['lodger-0'], undefined);
  const boss = picture(r.textures[key]);
  const wings = picture(r.textures.bossWing);
  assert.equal(wings.source, picture(r.textures.bossKO).source);
  assert.equal(sent.filter((src) => src === wings.source).length, 1);
  assert.ok(sent.includes(boss.source));
  assert.equal(picture(r.textures['grudge-moon-2']).source, boss.source);
  assert.equal(r.textures['grudge-farm-0'], undefined);
  dormant();
  await stop('moon', solar, 'dynamite');
  assert.ok(!sent.includes(boss.source));
  assert.ok(!sent.includes(wings.source));
  assert.ok(sent.includes(picture(r.textures['lodger-0']).source));
  for (const id of ['reef', 'glue', 'vault', 'gut', 'farm'] as const)
    await stop(id, solar);
  assert.equal(boss.source.resource, null);
  await stop('moon', solar);
  assert.equal(boss.source.resource, null);
  await stop('moon', last);
  const restored = picture(r.textures[key]);
  assert.equal(restored.source.resource?.width, 2048);
  assert.equal(restored, boss);
});
