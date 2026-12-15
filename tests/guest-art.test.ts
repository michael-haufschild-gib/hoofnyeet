import test from 'node:test';
import assert from 'node:assert/strict';
import { Texture } from 'pixi.js';
import { courseCast, loadGuests, room } from '../lib/game/renderer/visitors';
import { casting } from '../lib/game/acts/casting';
import { releaseAtlases } from '../lib/game/renderer/atlas';

void test('only equipped stickers reach the GPU, even after rerolls and old replays', async () => {
  const { actor, files } = source();
  await loadGuests(actor, 'cod', undefined, [
    'cod',
    'fridge',
    'beans',
    '../../broken',
  ]);
  assert.deepEqual(files.sort(), [
    '/arcade/gear/cod.webp',
    '/arcade/gear/fridge.webp',
  ]);
  await loadGuests(actor, 'frog', undefined, ['fridge', 'cupid', 'frog']);
  assert.equal(files.length, 4);
  assert.equal(courseCast(actor, 'farm', 'spring').length, 0);
  assert.equal(
    courseCast(actor, 'farm', 'cod', undefined, ['fridge']).length,
    2,
  );
  assert.equal(
    courseCast(actor, 'farm', 'frog', undefined, ['fridge', 'cupid']).length,
    4,
  );
});

function source() {
  const files: string[] = [];
  const textures: Record<string, Texture> = {};
  const actor = {
    disposed: false,
    textures,
    artwork: {
      load: (path: string) => {
        files.push(path);
        return Promise.resolve(Texture.WHITE);
      },
    },
  };
  return { files, actor };
}
void test('a plain course downloads no guest plates, dynamite only visits one room, and a surgeon brings the tools', async () => {
  const { files, actor } = source();
  await loadGuests(actor, 'spring');
  assert.deepEqual(files, []);
  const bill = {
    ...casting(4, 1),
    opening: 'inspector',
    apex: 'witness',
    finale: 'carriage',
  } as const;
  await loadGuests(actor, 'dynamite', bill);
  await loadGuests(actor, 'dynamite', bill);
  assert.deepEqual(files, ['/arcade/' + room(bill) + '.webp']);
  const patient = { ...bill, finale: 'surgery' } as const;
  await Promise.all([
    loadGuests(actor, 'ghost', patient),
    loadGuests(actor, 'honk', patient),
  ]);
  const face = actor.textures.surgeon;
  if (!face) assert.fail('Missing surgeon frame');
  assert.equal(face.width, 256);
  assert.equal(actor.textures.frank?.frame.top, 256);
  assert.equal(actor.textures.frank?.frame.left, 512);
  await loadGuests(actor, 'eject', patient);
  assert.equal(actor.textures.surgeon, face);
  await loadGuests(actor, 'ghost', {
    ...bill,
    opening: 'saucer',
    apex: 'rally',
  });
  assert.equal(actor.textures.knickers?.frame.width, 192);
  assert.equal(actor.textures.pilot?.frame.top, 0);
  assert.notEqual(actor.textures.knickers, actor.textures.bloomers);
  assert.deepEqual(files.slice(-2), [
    '/arcade/kit-rally.webp',
    '/arcade/kit-saucer.webp',
  ]);
  releaseAtlases(actor.textures);
  assert.equal(face.destroyed, true);
  assert.equal(Texture.WHITE.destroyed, false);
});

void test('late costume sheets never bind to disposed stages', async () => {
  const { actor } = source();
  const bill = {
    ...casting(4, 1),
    opening: 'inspector',
    finale: 'surgery',
  } as const;
  const pending = loadGuests(actor, 'dynamite', bill);
  actor.disposed = true;
  await pending;
  assert.deepEqual(actor.textures, {});
});
