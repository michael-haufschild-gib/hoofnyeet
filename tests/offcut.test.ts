import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import test, { type TestContext } from 'node:test';
import { Container, Sprite, Texture } from 'pixi.js';
import sharp from 'sharp';
import { initPhysics } from '../lib/game/crash';
import { createGame } from '../lib/game/simulation';
import { WORLDS, type WorldId } from '../lib/game/content';
import { supportedStomp } from '../lib/game/catalogue/wreck';
import props from '../lib/game/effects/viscera/foot-props.json';
import { Getaway } from '../lib/game/effects/escape/stage';
import { Gesture } from '../lib/game/effects/viscera/gesture';
import { guestSheets, sheets } from '../lib/game/renderer/atlas';
import { supportedLanding } from './support/landing';
import { installDriver } from './support/webgl';
import { bigFinish } from './support/finish';

const gentleCast = ['donut', 'pastry', 'cheese', 'beachBall'];

const phone = {
  x: 160,
  y: 505,
  w: 320,
  h: 568,
  top: 81,
  bottom: 532,
  zoom: 0.77,
};

function bank(t: TestContext) {
  const lens = sheets['kit-lens'];
  if (!lens) assert.fail('Missing gesture sheet');
  const names = [
    'eye',
    'eyeball-right',
    'droplet',
    'bloodCrown',
    'clot',
    'angrySteak',
    'bloodshot',
    ...gentleCast,
    ...Object.keys(lens),
    ...WORLDS.flatMap(({ id }) => [
      'stomp-' + id,
      'offcut-' + id,
      'joint-' + id,
      ...props[id].map((key) => 'sole-' + id + '-' + key),
    ]),
  ];
  const art = Object.fromEntries(
    names.map((label) => [
      label,
      new Texture({ source: Texture.WHITE.source, label }),
    ]),
  );
  t.after(() => Object.values(art).forEach((actor) => actor.destroy(false)));
  return art;
}

function set(t: TestContext) {
  const finish = bigFinish(t, bank(t));
  const { award } = finish;
  Object.defineProperties(award, {
    width: { get: () => award.text.length * 21 * award.scale.x },
    height: { get: () => 52 * award.scale.y },
  });
  t.after(() => finish.view.destroy({ children: true }));
  const cast = finish.view.getChildByLabel('offcut');
  if (!cast) assert.fail('Missing offcut');
  return { finish, cast };
}

function actor(view: Container, key: string) {
  const entry = view.getChildByLabel(key, true);
  if (!(entry instanceof Sprite)) assert.fail('Missing actor ' + key);
  return entry;
}

function sprites(view: Container): Sprite[] {
  return view.children.flatMap((item) =>
    item instanceof Sprite ? [item] : sprites(item),
  );
}

function pose(view: Container) {
  return ['body', 'joint', 'eye'].map((key) => {
    const s = actor(view, key);
    s.updateLocalTransform();
    return {
      name: s.texture.label,
      x: s.x,
      y: s.y,
      angle: Math.atan2(s.localTransform.b, s.localTransform.a),
      width: s.width,
      height: s.height,
    };
  });
}

void test('a boot presses one new articulated creature out of each venue, even on a low density phone', async (t) => {
  await initPhysics();
  const initial = supportedLanding(10).frame;
  const before = JSON.stringify(initial);
  const { finish, cast } = set(t);
  const titles = new Set<string>();
  const eyes = new Set<string>();
  const draw = (id: WorldId, age: number) => {
    const frame = { ...initial, time: initial.time + age };
    finish.draw(phone, id, frame, false, 0.34);
    assert.equal(cast.visible, true, id);
    return pose(cast);
  };
  for (const { id } of WORLDS) {
    // The splash and the tendons park their sprites on different beats.
    // Count every borrowed sprite, then compare identities at matching poses.
    const pool = new Set<Sprite>();
    const mounted = () => {
      const list = sprites(cast);
      for (const sprite of list) pool.add(sprite);
      return list;
    };
    const reused = (first: Sprite[], next: Sprite[]) => {
      assert.equal(next.length, first.length, id);
      assert.ok(
        first.every((sprite, i) => next[i] === sprite),
        id,
      );
    };
    const open = draw(id, 0.38);
    const opening = mounted();
    assert.equal(open[0]?.name, 'offcut-' + id);
    assert.equal(open[1]?.name, 'joint-' + id);
    assert.ok(finish.award.width < phone.w, id);
    titles.add(finish.award.text);
    const advanced = draw(id, 0.683);
    assert.notEqual(advanced[1]?.angle, open[1]?.angle, id);
    const eye = actor(cast, 'eye');
    eyes.add([eye.x.toFixed(1), eye.y.toFixed(1)].join(','));
    const actors = mounted();
    const stage = finish.view.getChildByLabel('foot-stage');
    if (!stage) assert.fail('No weighted stage');
    assert.ok(
      cast.scale.x / stage.scale.x < 0.46,
      'The reaction must stay beneath the dominant foot',
    );
    const sweep = [];
    for (let tick = 0; tick < 56; tick++) {
      const age = 0.27 + tick / 100;
      draw(id, age);
      sweep.push({ age, active: mounted().filter((s) => s.visible) });
      const x = cast.x + eye.x * cast.scale.x;
      const y = cast.y + eye.y * cast.scale.y;
      assert.ok(
        x > 12 && x < phone.w - 12 && y > phone.top && y < phone.bottom,
        id + ' @ ' + tick,
      );
    }
    finish.draw(
      phone,
      id,
      { ...initial, time: initial.time + 0.84 },
      false,
      0.34,
    );
    assert.equal(cast.visible, false, id);
    assert.equal(stage.visible, true, id);
    assert.deepEqual(draw(id, 0.38), open, 'backward cut ' + id);
    reused(opening, mounted());
    assert.deepEqual(draw(id, 0.683), advanced, 'forward cut ' + id);
    reused(actors, mounted());
    for (const { age, active } of sweep.reverse()) {
      draw(id, age);
      reused(
        active,
        mounted().filter((s) => s.visible),
      );
    }
    assert.ok(pool.size < 35, id);
  }
  assert.equal(titles.size, WORLDS.length);
  assert.equal(eyes.size, WORLDS.length);
  assert.equal(JSON.stringify(initial), before);
});

void test('no souvenir leaks into a clue, a miss, an unconfirmed stomp, a clean run or a rewind', async (t) => {
  await initPhysics();
  const frame = supportedLanding(10).frame;
  const { finish, cast } = set(t);
  const live = { ...frame, time: frame.time + 0.67 };
  const again = () => {
    finish.draw(phone, 'farm', live, false, 1);
    assert.equal(cast.visible, true);
  };
  again();
  finish.draw(phone, 'farm', live, true, 1);
  assert.equal(cast.visible, false);
  again();
  finish.draw(phone, 'farm', live, false, 1, true);
  assert.equal(cast.visible, false);
  again();
  finish.draw(phone, 'farm', live, false, 1, false, 'pilot');
  assert.equal(cast.visible, false);
  assert.equal(finish.award.visible, false);
  again();
  finish.draw(phone, 'farm', { ...live, jumpMiss: 'early' }, false, 1);
  assert.equal(cast.visible, false);
  again();
  finish.draw(phone, 'farm', { ...live, carnage: undefined }, false, 1);
  assert.equal(cast.visible, false);
  again();
  finish.draw(phone, 'farm', frame, false, 1);
  assert.equal(cast.visible, false);
  assert.equal(finish.award.text, 'KERSPLAT!');
  again();
  finish.draw(phone, 'farm', null, false, 1);
  assert.equal(cast.visible, false);
});

void test('one local picture carries the entire roadside cast, body and joint with clean gutters', async () => {
  for (const { id } of WORLDS) {
    const path = 'public/arcade/offcut-' + id + '.webp';
    assert.ok((await stat(path)).size < 48 * 1024, id);
    const { data, info } = await sharp(path)
      .extractChannel(3)
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height], [512, 512]);
    const frames = guestSheets[`offcut-${id}`];
    if (!frames) assert.fail('Missing sheet ' + id);
    assert.deepEqual(Object.keys(frames), [
      'offcut-' + id,
      'joint-' + id,
      ...Array.from({ length: 6 }, (_, i) => `rival-${id}-${i}`),
      ...props[id].map((key) => 'sole-' + id + '-' + key),
    ]);
    for (const [name, f] of Object.entries(frames)) {
      let ink = 0,
        border = 0;
      for (let y = 0; y < f.height; y++)
        for (let x = 0; x < f.width; x++) {
          const alpha = data[(y + f.top) * info.width + x + f.left] ?? 0;
          if (alpha > 110) ink++;
          if (x < 2 || x >= f.width - 2 || y < 2 || y >= f.height - 2)
            border += alpha;
        }
      assert.ok(ink > 740, name);
      assert.equal(border, 0, name);
    }
  }
});

void test('the organ plants a palm, offers a thumb, changes its mind and slides away on the same wrist', async (t) => {
  const art = bank(t);
  const arms = new Gesture();
  const meat = new Sprite();
  t.after(() => {
    arms.destroy({ children: true });
    meat.destroy();
  });
  const sleeve = actor(arms, 'wrist');
  const draw = (t: number, punch = false) => {
    arms.hang(art, meat, t, 1, 171, punch);
    return [sleeve.texture.label, sleeve.x, sleeve.y, sleeve.rotation];
  };
  assert.equal(draw(0.15)[0], 'openPalm');
  assert.equal(draw(0.28)[0], 'fist');
  const thumb = draw(0.38);
  assert.equal(thumb[0], 'thumbsup');
  const rude = draw(0.67);
  assert.equal(rude[0], 'heckleFinger');
  assert.notEqual(rude[1], thumb[1]);
  assert.equal(draw(0.38, true)[0], 'redGlove');
  assert.deepEqual(draw(0.38), thumb);
  assert.deepEqual(draw(0.67), rude);
  meat.visible = false;
  draw(1.15);
  assert.equal(arms.visible, false);
  assert.ok((await stat('public/arcade/kit-lens.webp')).size < 13 * 1024);
});

void test('gentle glass gets a runaway snack, reduced motion gets a clear screen and a boot outlasts the glass', async (t) => {
  installDriver();
  await initPhysics();
  const frame = supportedLanding(10).frame;
  const hit = supportedStomp(frame);
  const carnage = frame.carnage;
  const contact = hit?.contact;
  if (!hit || !contact || !carnage) assert.fail('Missing impact');
  const state = createGame();
  const glass = new Getaway(bank(t));
  t.after(() => glass.dispose());
  const screen = { w: 390, h: 727, zoom: 0.8, world: { x: 0, y: 415 } };
  const show = (age: number, gentle = false, reduced = false, boot?: true) => {
    const cue = {
      ...hit,
      at: 0.2,
      contact: { ...contact, glass: true as const, boot },
    };
    state.wreck = {
      ...frame,
      time: cue.at + age,
      carnage: { ...carnage, cues: [cue] },
    };
    glass.draw(state, screen, gentle, reduced, 0.34);
    const lens = glass.view.getChildByLabel('pulp-on-glass', true);
    return glass.view.visible && !!lens?.visible;
  };
  assert.equal(show(0.68), true);
  assert.equal(actor(glass.view, 'wrist').texture.label, 'heckleFinger');
  assert.equal(show(0.68, true), false);
  assert.equal(glass.view.visible, true);
  const snack = actor(glass.view, 'hitchhiker').texture.label;
  assert.ok(snack && gentleCast.includes(snack));
  assert.equal(show(0.68, false, true), false);
  assert.equal(glass.view.visible, false);
  assert.equal(show(0.14, false, false, true), true);
  assert.equal(glass.view.getChildByLabel('last-word', true)?.visible, false);
  assert.equal(show(0.4, false, false, true), false);
  assert.equal(show(0.68), true);
});
