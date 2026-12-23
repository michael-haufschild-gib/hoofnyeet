import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { getEventListeners } from 'node:events';
import { Container, Texture } from 'pixi.js';
import { StandIns } from '../lib/game/special/booking';
import { costume } from '../lib/game/special/costumes';
import { SpecialShow } from '../lib/game/special/show';
import { bookSpecial } from '../lib/game/special/repertory';
import { initPhysics } from '../lib/game/crash';
import { drop } from './support/landing';
import {
  createGame,
  act,
  stepGame,
  STEP,
  applyCrashFrame,
} from '../lib/game/simulation';
import { casting } from '../lib/game/acts/casting';
import { theatre } from './renderer-theatre';

void test('late background art joins in place but cannot overwrite the next reservation', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const cast = new StandIns();
  const lock = new AbortController();
  const old = Promise.withResolvers<void>();
  const first = cast.optional('hat', old.promise, lock.signal);
  t.mock.timers.tick(1800);
  await first;
  assert.equal(cast.waiting.get('hat'), 'late');
  assert.equal(getEventListeners(lock.signal, 'abort').length, 0);
  const fault = new Error('Wrong image');
  await cast.optional('hat', Promise.reject(fault));
  old.resolve();
  await turn();
  assert.equal(cast.waiting.get('hat'), fault);
  const newer = Promise.withResolvers<void>();
  const second = cast.optional('hat', newer.promise, lock.signal);
  t.mock.timers.tick(1800);
  await second;
  assert.equal(cast.waiting.get('hat'), 'late');
  newer.resolve();
  await turn();
  assert.equal(cast.waiting.size, 0);
});

void test('cancelling at either edge of an image request releases the arena immediately', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const cast = new StandIns();
  const lock = new AbortController();
  const response = Promise.withResolvers<void>();
  const work = cast.optional('a', response.promise, lock.signal);
  lock.abort();
  const late = cast.optional('b', response.promise, lock.signal);
  await Promise.all(
    [work, late].map((result) =>
      assert.rejects(Promise.race([result, turn('pending')]), {
        name: 'AbortError',
      }),
    ),
  );
  assert.equal(getEventListeners(lock.signal, 'abort').length, 0);
  response.reject(new Error('response after disposal'));
  t.mock.timers.tick(2400);
  await turn();
  assert.equal(cast.waiting.size, 0);
});

void test('a delayed act joins at the live clock and a missing Gentle cell always wears safe art', async () => {
  const show = new SpecialShow();
  const s = createGame();
  Object.assign(s, {
    phase: 'flight',
    world: 'farm',
    contentVersion: 11,
    y: -211,
    vy: -8,
    reactive: true,
  });
  act(s, 'special');
  stepGame(s);
  s.time += 0.28;
  const textures = {
    donut: Texture.WHITE,
    goose: Texture.WHITE,
    bouquet: Texture.WHITE,
  };
  const r = {
    pony: new Container(),
    reduced: false,
    gentle: false,
    w: 370,
    h: 700,
    zoom: 1,
    budget: { density: 1 },
    textures,
  };
  show.prepare(s.world);
  show.draw(r, s);
  assert.equal(show.front.visible, false);
  await bookSpecial(s.world);
  show.draw(r, s);
  assert.equal(show.front.visible, true);
  assert.ok(
    show.front.children.some(
      (group) => group.visible && group.children.some((mesh) => mesh.visible),
    ),
  );
  const art = { 'special-farm-6': Texture.WHITE, helmet: Texture.EMPTY };
  assert.equal(costume(art, 'special-farm-6', true), art.helmet);
  show.front.destroy({ children: true });
  show.back.destroy({ children: true });
  r.pony.destroy();
});

void test('failed injury artwork retries and switching to Gentle keeps the unfiltered actor off the stage', async (t) => {
  const { r, files } = theatre(t);
  const s = createGame();
  const bill = { ...casting(87, 0, 11), wipeout: 'pilot' as const };
  s.bill = bill;
  const key = '/arcade/wipeout-pilot.webp';
  const read = r.artwork.load.bind(r.artwork);
  let failed = false;
  const fake = t.mock.method(r.artwork, 'load', async (path: string) => {
    if (path === key && !failed) {
      failed = true;
      throw new Error('offline');
    }
    return read(path);
  });
  try {
    await r.clinic.prepare(r, bill.wipeout, 'buttercup');
    assert.ok(r.special.standIns.waiting.has(key));
    assert.equal(r.clinic.passenger(s), undefined);
    r.gentle = true;
    await r.clinic.resume(r);
    assert.equal(fake.mock.callCount(), 1);
    r.gentle = false;
    await r.clinic.resume(r);
    const actor = r.clinic.passenger(s);
    assert.equal(actor?.id, bill.wipeout);
    assert.equal(r.special.standIns.waiting.size, 0);
    const backing = await read(key);
    const source = backing.source;
    assert.deepEqual(files.releases, { read: 1, closed: 0 });
    assert.equal(r.artwork.exclusive(key), true);
    await r.clinic.prepare(r, undefined, 'buttercup');
    await turn();
    assert.equal(source.resource, null);
    assert.equal(r.clinic.passenger(s), undefined);
    await r.clinic.prepare(r, bill.wipeout, 'buttercup');
    assert.ok(r.clinic.passenger(s));
    assert.notEqual(r.clinic.passenger(s), actor);
    assert.deepEqual(files.releases, { read: 2, closed: 1 });
    assert.equal(r.artwork.exclusive(key), true);
  } finally {
    r.clinic.dispose();
    r.artwork.dispose();
  }
  assert.equal(files.releases.closed, files.releases.read);
});

void test('the pancake clears the spatula and keeps its flight contact readable in a distant landscape shot', async () => {
  const show = new SpecialShow();
  const s = createGame();
  Object.assign(s, {
    world: 'nebula',
    phase: 'flight',
    contentVersion: 11,
    reactive: true,
    y: -901,
    vy: -5,
  });
  await bookSpecial('nebula');
  show.prepare('nebula');
  act(s, 'special');
  stepGame(s);
  s.time += 0.214;
  const pony = new Container();
  const frame = {
    pony,
    reduced: false,
    gentle: false,
    w: 568,
    h: 261,
    zoom: 0.25,
    budget: { density: 0.35 },
    textures: {
      donut: Texture.WHITE,
      goose: Texture.WHITE,
      bouquet: Texture.WHITE,
    },
  };
  try {
    const screenScale = (zoom: number) => {
      frame.zoom = zoom;
      show.draw(frame, s);
      assert.equal(show.front.visible, true);
      assert.equal(show.front.scale.x, show.back.scale.x);
      return zoom * show.front.scale.x;
    };
    assert.equal(s.special?.cue?.move, 77);
    assert.equal(screenScale(0.25), 0.475);
    for (const z of [0.28, 0.34, 0.39, 0.45])
      assert.ok(Math.abs(screenScale(z) - 0.52) < 1e-6);
    assert.equal(screenScale(0.25), 0.475);
    const cast = show.front.children.find((c) => c.visible);
    if (!cast) assert.fail('Missing pancake stack');
    const visible = cast.children.filter((c) => c.visible).map((c) => c.label);
    assert.deepEqual(visible, [
      'special-part0',
      'special-part1',
      'special-part2',
      'special-part3',
    ]);
  } finally {
    show.front.destroy({ children: true });
    show.back.destroy({ children: true });
    pony.destroy();
  }
});

void test('a rolling SPLAT clears the muzzle without swapping sides or jerking when jaw and ribs cross', async (t) => {
  await initPhysics();
  const { wreck, state } = drop({ version: 11, catches: 0 });
  t.after(() => wreck.dispose());
  await bookSpecial(state.world);
  const show = new SpecialShow(),
    face = new Container(),
    pony = new Container();
  t.after(() => {
    show.back.destroy({ children: true });
    show.front.destroy({ children: true });
    face.destroy();
    pony.destroy();
  });
  for (let step = 0; step < 50; step++) {
    if (step === 22) wreck.action('special');
    stepGame(state);
    wreck.step(STEP);
    applyCrashFrame(state, wreck.snapshot());
  }
  const w = state.wreck ?? assert.fail('missing crash');
  const jaw = w.headId ?? assert.fail('missing jaw');
  const body =
    w.bodies.find((b) => b.id === state.special?.cue?.body) ??
    assert.fail('missing target');
  const view = {
    pony,
    bodySprites: new Map([[jaw, face]]),
    w: 390,
    h: 844,
    zoom: 0.7,
    budget: { density: 1 },
    reduced: false,
    gentle: false,
    textures: {},
  };
  function pose(x: number) {
    face.position.set(body.x + x, body.y);
    show.draw(view, state);
    assert.equal(show.front.visible, true);
    assert.equal(show.front.y, show.back.y);
    assert.ok((face.y - show.front.y) * view.zoom > 40);
    return show.front.x;
  }
  const left = pose(-1),
    right = pose(1);
  assert.ok(left > right && left - right < 1);
  assert.equal(pose(-1), left);
  view.gentle = view.reduced = true;
  assert.equal(pose(-1), left);
});
