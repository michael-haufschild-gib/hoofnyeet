import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bossEmission,
  bossSocket,
} from '../lib/game/effects/motion/boss-motion';
import { winner } from '../lib/game/crew/boss/hit';
import { anatomy, sole, theatre, venues } from './tour-stage';

void test('no local actor sinks under the track and overlapping acts stay inside the existing pool', (t) => {
  for (const id of venues) {
    const { kit, actors, draw, arrival, defeat, pool, strokes, options } =
      theatre(t, id);
    const owned = new Set<string>(Object.values(kit));
    const live = new Set<string>();
    let peak = 0,
      lines = 0;
    const reserve = pool.pool.slice();
    for (const seed of [31, 91]) {
      arrival.seed = defeat.seed = seed;
      for (let i = 0; i < 93; i++) {
        draw('all', i / 15);
        peak = Math.max(peak, pool.visible);
        lines = Math.max(lines, strokes());
        for (const actor of actors()) {
          if (!owned.has(actor.texture.label ?? '')) continue;
          const [name] = actor.label.split('-');
          if (!name) assert.fail('Unlabelled cast member');
          live.add(name);
          assert.ok(
            sole(actor) < 0.01,
            actor.label +
              ' sinks ' +
              sole(actor).toFixed(2) +
              ' at ' +
              (i / 15).toFixed(2),
          );
        }
      }
    }
    assert.deepEqual(
      live,
      new Set(['boss', 'sideshow', 'encore']),
      id + ' missing cast',
    );
    assert.ok(
      peak <= 65 && lines <= 258,
      id + ' exceeds the original combined peak',
    );
    options.reduced = options.gentle = true;
    options.density = 0.35;
    draw('all', 3.15);
    assert.ok(pool.visible < peak, id + ' no quiet reduction');
    assert.equal(reserve.length, 192);
    assert.ok(pool.pool.every((sprite, i) => sprite === reserve[i]));
  }
});

const business = {
  reef: ['pearl', 'plunger', 0.235, 0.302],
  feast: ['pudding', 'cranberry', 0.278, 0.348],
  jurassic: ['truffle', 'hamlet', 0.286, 0.444],
  opera: ['bell', 'chandelier', 0.596, 0.271],
  gut: ['pill', 'onion', 0.582, 0.545],
  clock: ['cog', 'snooze', 0.593, 0.419],
  glue: ['squeezer', 'gecko', 0.734, 0.709],
  chapel: ['band', 'bear', 0.297, 0.463],
  vault: ['bloodbag', 'leech', 0.369, 0.51],
  radio: ['record', 'skull', 0.273, 0.779],
  hatchery: ['bootegg', 'sock', 0.441, 0.344],
  uranus: ['turd', 'tissue', 0.201, 0.163],
  morgue: ['tagged', 'mitten', 0.25, 0.674],
  flume: ['sourdough', 'loofah', 0.445, 0.265],
  aviary: ['wreath', 'plume', 0.196, 0.512],
  crypt: ['sarcophagus', 'gobbet', 0.345, 0.448],
  noon: ['spittoon', 'rowel', 0.208, 0.424],
  nebula: ['yolkship', 'whisk', 0.529, 0.225],
} as const;

void test('the first prop stays in the painted claw, snout or mouth even after the boss rolls', (t) => {
  for (const id of venues) {
    const { draw, actor, defeat } = theatre(t, id);
    const [grip, finale, u, v] = business[id];
    for (const angle of [0, 0.82, -1.97, Math.PI]) {
      const body = draw('boss', 0.82, angle);
      const expected = bossSocket(body, u, v);
      const held = actor(grip);
      assert.ok(
        Math.hypot(held.x - expected.x, held.y - expected.y) < 1e-5,
        id + ' missed socket',
      );
      const launch = bossEmission(defeat, body, 2.4);
      const moved = { ...body, x: body.x + 395, y: body.y - 190 };
      assert.deepEqual(
        bossEmission(defeat, moved, 2.4),
        launch,
        id + ' emission drift',
      );
    }
    draw('boss', 4.84);
    assert.ok(actor(finale).width > 43, id + ' no visible payoff');
  }
});

void test('puddings leave the beak at separate beats and a sneeze never recaptures its hatchling', (t) => {
  const feast = theatre(t, 'feast');
  const count = () =>
    feast.actors().filter((p) => p.texture.label === 'pudding').length;
  feast.draw('boss', 0.15);
  const early = count();
  feast.draw('boss', 1.08);
  assert.ok(count() >= early + 2);
  feast.draw('boss', 3.45);
  assert.ok(count() < early + 2);
  const dino = theatre(t, 'jurassic');
  dino.draw('boss', 2.1);
  assert.equal(
    dino.actors().some((p) => p.texture.label === 'eggling'),
    false,
  );
  dino.draw('boss', 3.2);
  const released = dino.actor('eggling');
  const point = [released.x, released.y];
  dino.draw('boss', 3.2, 0, 127);
  const later = dino.actor('eggling');
  assert.deepEqual([later.x, later.y], point);
});

void test('boss reversals survive seeks, preserve cue receipts and stay in the existing pool on either palette', (t) => {
  for (const id of venues) {
    const { draw, actors, options, picture, defeat, ink, pool, strokes } =
      theatre(t, id);
    for (const seed of [1, 4, 31]) {
      defeat.seed = seed;
      const receipt = structuredClone(defeat);
      for (const gentle of [false, true]) {
        options.reduced = options.gentle = gentle;
        draw('boss', 4.65);
        const payoff = picture();
        for (const age of [0.1, 0.35, 0.75, 1.1, 2.55, 3.21, 3.9, 4.65, 5.5]) {
          const body = draw('boss', age);
          const row = actors();
          assert.ok(
            row.length > 0 && row.length <= 25,
            id + ' cast ' + row.length,
          );
          for (const p of row) {
            assert.ok(
              p.label.startsWith('boss-show-') && Math.abs(p.x - body.x) < 660,
              id + ' detached prop',
            );
            assert.ok(
              p.alpha >= 0 &&
                p.alpha <= 1 &&
                Number.isFinite(p.x + p.y + p.rotation),
            );
            if (gentle)
              assert.ok(
                !anatomy.test(p.texture.label ?? ''),
                id + ' exposed ' + p.label,
              );
          }
          for (const g of ink) {
            const b = g.getLocalBounds();
            if (b.width)
              assert.ok(Math.abs(b.minX - body.x) < 900, id + ' detached ink');
          }
        }
        draw('boss', 4.65);
        assert.deepEqual(picture(), payoff, id + ' replay mismatch');
        draw('boss', 6);
        assert.equal(pool.visible, 0);
        assert.equal(strokes(), 0);
        assert.deepEqual(defeat, receipt);
      }
    }
  }
});

void test('a fast takedown lands its own prop and punchline before the camera leaves', (t) => {
  for (const id of venues) {
    const { draw, actor, actors, defeat, picture } = theatre(t, id);
    defeat.cutaway = true;
    const [grip, finale] = business[id];
    assert.equal(winner(id, false), finale, id);
    draw('boss', 0.08);
    assert.equal(actor(grip).visible, true, id);
    draw('boss', 0.63);
    assert.ok(actor(finale).width > 43, id);
    const contact = picture();
    draw('boss', 1.12);
    assert.equal(actors().length, 0, id);
    draw('boss', 0.63);
    assert.deepEqual(picture(), contact, id);
  }
});
