import assert from 'node:assert/strict';
import test from 'node:test';
import { Graphics, Mesh, Texture, type Container } from 'pixi.js';
import { createGame, type GameState } from '../lib/game/simulation';
import frames from '../lib/game/mayhem/frames.json';
import guests from '../lib/game/mayhem/party/frames.json';
import { WORLDS, type WorldId } from '../lib/game/content';
import { isFestive } from '../lib/game/festive/season';
import { partyAt } from '../lib/game/mayhem/party/cast';
import { guestSheets } from '../lib/game/renderer/atlas';
import { venuePictures } from '../lib/game/renderer/visitors';
import { Offcuts } from '../lib/game/mayhem/offcuts';
import { Paradise } from '../lib/game/mayhem/paradise';

const lens = {
  w: 1280,
  h: 620,
  zoom: 0.8,
  cameraX: 1000,
  world: { x: 0, y: 420 },
  reduced: false,
  gentle: false,
  budget: { density: 1 },
};
const TAKEOFF = 6;

function meadow(t: { after: (done: () => void) => void }) {
  const names = [...Object.values(frames), ...Object.values(guests)].flatMap(
    (sheet) => Object.keys(sheet),
  );
  const art = Object.fromEntries(
    [...names, 'eye', 'brain', 'sausage', 'heart', 'bone'].map((label) => [
      label,
      new Texture({ source: Texture.WHITE.source, label }),
    ]),
  );
  const offcuts = new Offcuts(art);
  const paradise = new Paradise(offcuts);
  t.after(() => {
    paradise.dispose();
    offcuts.dispose();
  });
  return paradise;
}

function run(x: number, after: number, world: WorldId = 'farm'): GameState {
  const s = createGame();
  const flying = after >= 0;
  return Object.assign(s, {
    phase: flying ? 'flight' : 'runup',
    reactive: true,
    world,
    x,
    sceneTime: TAKEOFF + after,
    toll: flying ? { from: TAKEOFF, stops: [], dead: [] } : undefined,
  });
}

/** Drawings that act in one layer, with the joints as they are now. */
function acting(layer: Container) {
  const found: { label: string; pose: string }[] = [];
  const visit = (node: Container) => {
    if (!node.visible) return;
    if (node instanceof Mesh)
      found.push({
        label: node.texture.label ?? '',
        pose: [node.x, node.y, ...node.geometry.positions].join(),
      });
    node.children.forEach(visit);
  };
  visit(layer);
  return found;
}

void test('the sun sees the trampoline coming, loses its face in three stages and is served as an egg', (t) => {
  const paradise = meadow(t);
  const face = (x: number, after: number) => {
    paradise.draw(lens, run(x, after));
    return acting(paradise.sun.view).map((doll) => doll.label);
  };
  assert.deepEqual(face(200, -4), ['mayhem-sun']);
  assert.deepEqual(face(900, -1), ['mayhem-sun-nervous']);
  assert.deepEqual(face(1300, 0.4), ['mayhem-sun-scream']);
  assert.deepEqual(face(1900, 1.5), ['mayhem-sun-melting']);
  assert.deepEqual(face(2600, 2.6), ['mayhem-sun-burnt']);
  assert.deepEqual(face(3900, 4.4), ['mayhem-sun-egg']);
  assert.deepEqual(face(9000, 11), [], 'the plate stays behind');
});

void test('the meadow moves at its joints and a seek back repeats every pose exactly', (t) => {
  const paradise = meadow(t);
  const at = (after: number) => {
    paradise.draw(lens, run(700, after));
    return acting(paradise.meadow);
  };
  const first = at(-3);
  const later = at(-2.8);
  assert.ok(first.some((doll) => doll.label === 'mayhem-bird'));
  assert.ok(first.some((doll) => doll.label === 'mayhem-daisy'));
  assert.notDeepEqual(later, first);
  assert.deepEqual(at(-3), first);
});

void test('Gentle keeps every flower in one piece and lets the sun leave before anything melts', (t) => {
  const paradise = meadow(t);
  paradise.draw({ ...lens, gentle: true }, run(1500, 1.4));
  assert.deepEqual(acting(paradise.sun.view), []);
  const labels = new Set(acting(paradise.meadow).map((doll) => doll.label));
  assert.deepEqual([...labels].sort(), ['mayhem-daisy', 'party-farm-guest']);
});

void test('every course books a welcome of its own from sheets that arrive with its backdrop', () => {
  const skies = new Set<string>();
  for (const { id } of WORLDS) {
    const party = partyAt(id);
    const { plant, guest, sky, flyers, tree, lamp } = party;
    const drawings = new Set<string>(
      party.sheets.flatMap((sheet) => Object.keys(guestSheets[sheet] ?? {})),
    );
    const cast = [plant, guest, ...(sky ? [sky] : [])].flatMap((trio) => [
      trio.nice,
      trio.fear,
      trio.hell,
    ]);
    const flying = flyers.flatMap(({ nice, hell }) => [nice, hell.art]);
    for (const art of [...cast.map((look) => look.art), ...flying])
      assert.ok(drawings.has(art), id + ' misses ' + art);
    for (const { size } of cast) assert.ok(size > 0 && size < 400, id);
    if (isFestive() && !tree.art.startsWith('mayhem-'))
      assert.ok(drawings.has(tree.art) && drawings.has(lamp.art), id);
    const paths = venuePictures(id).map((picture) => picture.path);
    for (const sheet of party.sheets)
      assert.ok(paths.includes('/arcade/' + sheet + '.webp'), id);
    skies.add(sky?.nice.art ?? 'mayhem-sun');
  }
  assert.equal(skies.size, 9);
});

void test('roadside guests fear her while she gallops up, land on their feet and only fall apart after takeoff', (t) => {
  const paradise = meadow(t);
  const seen = (x: number, after: number) => {
    const view = { ...lens, cameraX: x };
    paradise.draw(view, run(x, after, 'reef'));
    return new Set(acting(paradise.meadow).map((doll) => doll.label));
  };
  const waiting = seen(90, -5);
  assert.ok(waiting.has('party-seabed-plant'));
  assert.ok(!waiting.has('party-seabed-plant-fear'), 'nobody has moved yet');
  const galloping = seen(420, -3);
  assert.ok(galloping.has('party-seabed-guest-fear'));
  assert.ok(!galloping.has('party-seabed-guest-hell'), 'all are unharmed');
  const chewed = run(1130, -0.1, 'reef');
  chewed.phase = 'compression';
  paradise.draw({ ...lens, cameraX: 1130 }, chewed);
  const crowd = acting(paradise.meadow).map((doll) => doll.label);
  assert.ok(crowd.includes('party-seabed-guest-fear'));
  assert.ok(!crowd.includes('party-seabed-guest'), 'nobody enjoys the bite');
  const passed = seen(1090, -0.1);
  assert.ok(passed.has('party-seabed-guest'), 'relieved behind her');
  const over = seen(1300, 1);
  assert.ok(over.has('party-seabed-guest-hell'));
  assert.ok(over.has('party-seabed-plant-hell'));
  assert.ok(!over.has('party-seabed-guest'), 'nobody nearby is spared');
});

void test('a lamp hangs from its cord until it drops and lies flat on the ground', (t) => {
  const paradise = meadow(t);
  const lamp = (after: number) => {
    paradise.draw(lens, run(after < 0 ? 200 : 2000, after, 'office'));
    const cord = paradise.sun.view.getChildAt(0);
    const [doll] = paradise.sun.view.children.flatMap((layer) =>
      layer.children.filter((child) => child instanceof Mesh && child.visible),
    );
    assert.ok(cord instanceof Graphics);
    return { corded: cord.context.instructions.length > 0, doll };
  };
  const calm = lamp(-4);
  assert.equal(calm.corded, true);
  const crashed = lamp(4.6);
  assert.equal(crashed.corded, false);
  if (!crashed.doll) assert.fail('The lamp has disappeared');
  const { x, y } = crashed.doll.scale;
  assert.ok(y / x < 0.6, 'flat as a plate');
});
