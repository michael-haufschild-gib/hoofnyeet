import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Sprite, Texture } from 'pixi.js';
import { Audience } from '../lib/game/art/spine/audience';
import sheet from '../lib/game/art/spine/audience.json';
import { createGame } from '../lib/game/game-state';
import { boardingOrder, passGate, GATE } from '../lib/game/catalogue/crew';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import { WORLDS } from '../lib/game/content';
import { Grandstand } from '../lib/game/renderer/grandstand';
import { KITS, kitFor, TRACKSIDE_FANS } from '../lib/game/catalogue/kits';

void test('the two-sided audience grid keeps every Spine quad in order and alternates winding across its diagonal', () => {
  for (const type of ['crowd', 'eel', 'bird', 'machine'] as const) {
    const skin = sheet.skins.find((s) => s.name === type);
    if (!skin) assert.fail('No skin for ' + type);
    const triangles = skin.attachments.paint.paint.triangles.slice();
    const fan = new Audience(type);
    try {
      const indices = fan.geometry.indices;
      assert.equal(indices.length, triangles.length);
      assert.equal(indices.length % 6, 0);
      for (let i = 0; i < indices.length; i += 6) {
        const first = triangles.slice(i, i + 3);
        const other = triangles.slice(i + 3, i + 6);
        assert.equal(new Set([...first, ...other]).size, 4);
        assert.deepEqual(Array.from(indices.slice(i, i + 6)), [
          ...first,
          ...other.reverse(),
        ]);
      }
      assert.deepEqual(skin.attachments.paint.paint.triangles, triangles);
    } finally {
      fan.destroy();
    }
  }
});

function testScene(t?: TestContext) {
  const arena = new Grandstand();
  const cast = [
    ...TRACKSIDE_FANS.map((name) => name + 'Fan'),
    ...WORLDS.map(({ id }) => id + 'Rail'),
    ...Object.values(KITS).flatMap((kit) => [kit.guest, kit.bonus]),
    'goose',
    'ufo',
    'sheep',
    'ghost',
    'officeGoose',
    'skeleton',
    'donut',
  ];
  const textures = Object.fromEntries(
    cast.map((key) => [
      key,
      new Texture({ source: Texture.WHITE.source, label: key }),
    ]),
  );
  const state = createGame();
  state.phase = 'runup';
  const view = {
    textures,
    cameraX: 0,
    w: 1280,
    zoom: 1,
    budget: { density: 1 },
    reduced: false,
  };
  const draw = (time = 3) => arena.draw(view, state, time);
  const shot = () =>
    arena.seats
      .filter((p) => p.visible)
      .map((p) => [p.texture.label, p.x, p.y, p.width, p.height, p.rotation]);
  t?.after(() => {
    arena.destroy({ children: true });
    for (const texture of Object.values(view.textures)) texture.destroy(false);
  });
  return { arena, view, draw, state, shot };
}

void test('the moving crowd stays behind a continuous rail including on backward travel', () => {
  const { arena, view, draw, state } = testScene();
  for (const world of WORLDS) {
    state.world = world.id;
    for (const [x, w, zoom] of [
      [-1556, 1280, 1.66],
      [0, 390, 0.72],
      [8000, 5400, 0.45],
      [1340, 568, 0.4],
      [-4700, 320, 0.38],
    ] as const) {
      Object.assign(view, { cameraX: x, w, zoom });
      draw();
      const radius = (w / 2 + 32) / zoom;
      const rails = arena.rails.filter((p) => p.visible);
      const fans = arena.seats.filter((p) => p.visible);
      const first = rails.at(0);
      const last = rails.at(-1);
      if (!first || !last) assert.fail('no rail');
      assert.ok(first.x * arena.scale.x + arena.x <= x - radius);
      assert.ok((last.x + last.width) * arena.scale.x + arena.x >= x + radius);
      for (const [i, rail] of rails.entries()) {
        assert.equal(rail.texture.label, world.id + 'Rail');
        assert.equal(rail.x, first.x + i * 1024);
        assert.equal(rail.width, 1024);
      }
      assert.ok(fans.length >= 3);
      for (const fan of fans) {
        const faceBase = fan.y - fan.height * 0.35;
        assert.ok(
          faceBase < first.y + 29,
          'crowd faces must clear the top rail',
        );
      }
      assert.ok(
        fans.every(
          (fan) => arena.getChildIndex(fan) < arena.getChildIndex(first),
        ),
      );
      const local = kitFor(world.id)?.guest;
      assert.ok(
        fans.some(({ texture }) =>
          local ? texture.label === local : texture.label?.endsWith('Fan'),
        ),
      );
    }
  }
});

void test('a good roll sends a wave along the fence, an empty bubble does not', () => {
  const { state, view, draw, shot } = testScene();
  state.phase = 'flight';
  const lineup = boardingOrder('farm', state.seed);
  state.crew = lineup;
  state.phaseTime = GATE.first + 0.39;
  draw();
  const quiet = shot();
  state.crew = passGate(lineup, GATE.first + GATE.grace + 0.01, false, 0.5);
  draw();
  assert.deepEqual(shot(), quiet);
  state.crew = passGate(lineup, GATE.first, true, 0.5);
  draw();
  const cheers = shot();
  assert.notDeepEqual(cheers, quiet);
  Object.assign(view, { cameraX: 6100, zoom: 0.5 });
  draw(8);
  Object.assign(view, { cameraX: 0, zoom: 1 });
  draw();
  assert.deepEqual(shot(), cheers);
  state.phase = 'landing';
  state.wreck = {
    time: 3,
    show: crashLineup(state.crew),
    bodies: [],
    kicks: 6,
    abilityReady: true,
    abilityAge: 0,
    focusX: 0,
    focusY: 0,
    havoc: 0,
    bossHits: 0,
    caption: '',
    synergy: '',
  };
  draw();
  const quietLanding = shot();
  state.wreck.show = {
    ...crashLineup(state.crew),
    lastTap: { at: 2.65, x: 1, y: 2, grade: 'perfect', index: 0 },
  };
  draw();
  assert.notDeepEqual(shot(), quietLanding);
});

void test('reduced motion stops all crowd swaying and the same pool survives route changes', () => {
  const { state, view, draw, shot, arena } = testScene();
  view.reduced = true;
  draw();
  const before = shot();
  const reserve = arena.children.slice();
  for (const id of ['candy', 'moon', 'farm'] as const) {
    state.world = id;
    draw(21);
  }
  assert.deepEqual(shot(), before);
  assert.equal(
    arena.children.every((child, i) => child === reserve[i]),
    true,
  );
  view.budget.density = 0.35;
  draw(12);
  assert.deepEqual(shot(), before);
  state.phase = 'title';
  draw();
  assert.equal(arena.visible, false);
  arena.destroy({ children: true });
  assert.equal(
    reserve.every((sprite) => sprite.destroyed),
    true,
  );
  assert.equal(Texture.WHITE.source.destroyed, false);
});

void test('home crowds toss a souvenir over their own rail on cheers and catch it again in replay', (t) => {
  const { arena, view, draw, state } = testScene(t);
  const airborne = () =>
    arena.children.filter(
      (p): p is Sprite =>
        p instanceof Sprite && p.visible && p.label === 'souvenir',
    );
  state.phase = 'flight';
  const take = (offset: number) => {
    state.phaseTime = GATE.first + offset;
    draw();
    return airborne().map((p) => [p.texture.label, p.x, p.y, p.rotation]);
  };
  for (const { id } of WORLDS) {
    const kit = kitFor(id);
    if (!kit) continue;
    state.world = id;
    const team = boardingOrder(id, state.seed);
    state.crew = passGate(team, GATE.first, true, 0.5);
    take(0.29);
    const left = airborne().map((p) => p.x);
    take(0.55);
    const right = airborne().map((p) => p.x);
    assert.ok(
      left.length === right.length &&
        left.every((x, i) => {
          const end = right[i];
          return end !== undefined && Math.abs(x - end) > 20;
        }),
      'Souvenir crosses between hands',
    );
    const applause = take(0.37);
    assert.ok(applause.length >= 2, id + ' has an empty grandstand');
    const first = airborne()[0];
    if (!first) assert.fail('No airborne souvenir');
    assert.ok(
      airborne().every((p) => p.texture.label === kit.bonus && p.y < -70),
      id,
    );
    const fence = arena.rails[0];
    if (!fence) assert.fail('No rail in front of the audience');
    assert.ok(arena.getChildIndex(first) < arena.getChildIndex(fence));
    assert.deepEqual(take(1), []);
    assert.deepEqual(take(0.37), applause);
    assert.equal(airborne()[0], first);
    view.reduced = true;
    assert.deepEqual(take(0.37), []);
    view.reduced = false;
    view.budget.density = 0.55;
    assert.deepEqual(take(0.37), []);
    view.budget.density = 1;
    state.crew = passGate(team, GATE.first + 0.25, false, 0);
    assert.deepEqual(take(0.37), []);
  }
  assert.ok(
    arena.children.filter((p) => p.label === 'souvenir').length <=
      Math.ceil(arena.seats.length / 3),
  );
});

void test('each post and its spectator stay in place when a landing changes direction', (t) => {
  const { arena, view, draw, state } = testScene(t);
  state.contentVersion = 11;
  const seen = new Map<number, number>();
  let repeats = 0;
  for (const [x, zoom] of [
    [7074, 0.55],
    [7318, 1.13],
    [7556, 0.92],
    [7283, 0.58],
    [7074, 0.55],
  ] as const) {
    Object.assign(view, { cameraX: x, zoom });
    state.phase = seen.size ? 'landing' : 'flight';
    draw();
    for (const item of [...arena.rails, ...arena.seats]) {
      if (!item.visible) continue;
      const place = arena.x + item.x * arena.scale.x;
      assert.equal(
        place,
        item.x,
        'the painted post must be at its course position',
      );
      if (seen.has(item.x)) {
        assert.equal(place, seen.get(item.x));
        repeats++;
      }
      seen.set(item.x, place);
    }
  }
  assert.ok(repeats > 16);
  state.contentVersion = 10;
  draw();
  assert.equal(arena.x, view.cameraX * (1 - arena.scale.x));
});
