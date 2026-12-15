import assert from 'node:assert/strict';
import test from 'node:test';
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { GATE } from '../lib/game/catalogue/crew';
import { kitFor } from '../lib/game/catalogue/kits';
import { WORLDS } from '../lib/game/content';
import { SIDESHOW_ART } from '../lib/game/effects/motion/spectator-motion';
import { flightTarget } from '../lib/game/crew/staging';
import { PHYSICS, TRACK } from '../lib/game/game-state';
import { theatre } from './sideshow-stage';

void test('the pufferfish shoots clean out of the bowl and takes the crown only on a duet', () => {
  const { play, part, r } = theatre('reef');
  play('miss');
  assert.equal(part('siren').visible, false);
  assert.equal(part('stopper').visible, true);
  const y = part('plunger').y;
  play('catch');
  assert.equal(part('siren').visible, true);
  assert.ok(part('siren').y < part('drain').y - 60);
  assert.ok(part('plunger').y < y - 12);
  assert.equal(part('bath-crown').visible, false);
  play('duet');
  assert.equal(part('bath-crown').visible, true);
  assert.ok(part('bath-crown').y < part('siren').y - 23);
  play('stampede');
  assert.equal(part('pearl').visible, true);
  r.budget.density = 0.55;
  play('stampede');
  assert.equal(part('pearl').visible, false);
});

void test('jelly wears the silver service and bow tie until a miss turns it into a pancake', () => {
  const { part, play } = theatre('feast');
  play('miss');
  const jelly = part('cranberry'),
    lid = part('cloche');
  const flat = jelly.height;
  assert.ok(lid.y > 0);
  assert.equal(part('butter').visible, true);
  play('catch');
  assert.ok(jelly.height > flat * 2 && lid.y < jelly.y - 40);
  assert.equal(part('butter').visible, false);
  assert.equal(part('bow-tie').visible, false);
  play('duet');
  assert.equal(part('bow-tie').visible, true);
  assert.ok(part('bow-tie').y > jelly.y + 14);
  play('stampede');
  assert.equal(part('pudding').visible, true);
});

void test('the volcano burps out a hatchling, a fossil or an entire airborne family', () => {
  const { draw, play, part } = theatre('jurassic');
  draw(0.8);
  const hatch = part('eggling');
  const before = hatch.y;
  play('catch');
  assert.ok(hatch.y < before - 25);
  assert.equal(part('bat-wing').visible, false);
  play('miss');
  assert.equal(part('fossil').visible, true);
  assert.equal(hatch.visible, false);
  play('duet');
  assert.equal(part('bat-wing').visible, true);
  assert.ok(Math.abs(part('bat-wing').y - hatch.y) < 10);
  play('stampede');
  const hatchlings = tree(part('jurassic')).filter(
    (n) => n.label === 'eggling' && n.visible,
  );
  assert.equal(hatchlings.length, 3);
  assert.ok(
    hatchlings.some((n) => n.x < hatch.x - 30) &&
      hatchlings.some((n) => n.x > hatch.x + 30),
  );
});

void test('the high note lifts the chandelier while a miss leaves a squashed mask', () => {
  const { part, play } = theatre('opera');
  play('miss');
  const shade = part('chandelier');
  const singer = part('mask');
  const low = shade.y,
    flat = singer.height;
  play('catch');
  assert.ok(shade.y < low - 34);
  assert.ok(singer.height > flat * 2);
  assert.equal(part('aria').visible, true);
  play('duet');
  assert.equal(part('rose').visible, true);
  play('stampede');
  assert.equal(part('bell').visible, true);
});

void test('the weeping onion sends tears back up, sheds a ring and attracts germs', () => {
  const { part, play } = theatre('gut');
  play('miss');
  const onion = part('onion'),
    tear = part('left-tear');
  assert.ok(tear.y > onion.y);
  play('catch');
  assert.ok(tear.y < onion.y);
  assert.equal(part('onion-ring').visible, false);
  play('duet');
  assert.equal(part('onion-ring').visible, true);
  assert.ok(part('onion-ring').y < onion.y - 27);
  play('stampede');
  assert.equal(part('germ').visible, true);
});

void test('winding the clock rocks its actual pendulum and lets a sleepless owl steal the sun', () => {
  const { part, draw, play } = theatre('clock');
  const baton = part('clock-arm');
  draw(GATE.first - (GATE.gap * 3) / 8);
  const angle = baton.rotation;
  draw(GATE.first - GATE.gap / 8);
  assert.ok(Math.abs(angle - baton.rotation) > 0.8);
  play('miss');
  assert.equal(part('alarm').visible, true);
  assert.equal(part('snooze').visible, false);
  play('catch');
  assert.equal(part('snooze').visible, true);
  assert.ok(part('pendulum').y > 45);
  play('duet');
  assert.ok(part('pendulum').y < 0);
  play('stampede');
  assert.equal(part('cog').visible, true);
});

void test('compact close-ups keep each duet and stampede clear of the next incoming guest', () => {
  // 360×640 portrait, with the camera zoomed in on a pony in the jetstream.
  const shot = {
    w: 360,
    h: 640,
    top: 122,
    bottom: 538,
    x: 167,
    y: 299,
    zoom: 360 / 620,
    subjectZoom: 360 / 485,
  };
  for (const { id } of WORLDS) {
    if (!kitFor(id)) continue;
    const { r, show, play } = theatre(id);
    r.w = shot.w;
    Object.assign(r.framing, {
      x: 3500,
      safeTop: shot.top,
      ground: 514,
      zoom: shot.zoom,
      subjectZoom: shot.subjectZoom,
    });
    r.pony.position.set(shot.x / shot.zoom, shot.y / shot.zoom);
    const { bubble } = r.cast.parade;
    for (const outcome of ['duet', 'stampede'] as const) {
      const at = GATE.first + (outcome === 'duet' ? 0 : 2 * GATE.gap);
      for (const age of [0.6, 0.72, 0.84]) {
        const guest = flightTarget(
          shot,
          at + age,
          GATE.gap - age,
          PHYSICS.flipTime,
          false,
        );
        bubble.visible = guest.visible;
        bubble.alpha = guest.alpha;
        bubble.position.set(guest.x, guest.y);
        bubble.scale.set(guest.size / 100);
        play(outcome, age);
        const beat = id + ' ' + outcome + ' ' + age;
        assert.ok(
          show.visible && show.alpha > 0.8,
          beat + ' lost behind the incoming guest',
        );
        const box = show.getBounds();
        assert.ok(
          box.minY > shot.h * 0.4 + 50,
          beat + ' falls behind the roll button',
        );
        assert.ok(
          box.maxY < r.framing.ground - 70,
          beat + ' collides with the crowd',
        );
      }
    }
    show.destroy();
  }
});

void test('a short playfield leaves room for a guest cue and the front row', () => {
  for (const { id } of WORLDS) {
    if (!kitFor(id)) continue;
    const { r, show, play } = theatre(id);
    r.w = 360;
    Object.assign(r.framing, {
      x: 3500,
      safeTop: 188,
      ground: 469,
      zoom: 0.54,
      subjectZoom: 0.68,
    });
    r.pony.position.set(167 / 0.54, 277 / 0.54);
    play('duet', 0.64);
    const box = show.getBounds();
    assert.ok(
      show.visible && box.minY > 300 && box.maxY < 404,
      id + ' sitting in the grandstand',
    );
    show.destroy();
  }
});

function tree(c: Container): Container[] {
  return [c, ...c.children.flatMap(tree)];
}

void test('every sky act uses only the local atlas and reacts to both the spring and an early horn', () => {
  for (const { id } of WORLDS) {
    const kit = kitFor(id);
    if (!kit) continue;
    assert.deepEqual(SIDESHOW_ART[id], []);
    const { show, draw, part, game, play } = theatre(id);
    const rig = part(id),
      stage = part(kit.stage);
    const actors = tree(rig).filter(
      (node) => node instanceof Sprite || node instanceof Graphics,
    );
    assert.ok(actors.length <= 9, id + ' exceeds the legacy actor pool');
    const parts = new Set<string>(Object.values(kit));
    for (const actor of actors) {
      if (actor instanceof Sprite) {
        assert.equal(actor.texture, Texture.WHITE, id + ' atlas not ready');
        assert.ok(parts.has(actor.label), id + ' content from another stage');
      } else assert.equal(actor.context.batchMode, 'batch');
    }
    game.phase = 'runup';
    draw(0.75);
    const height = stage.height;
    game.phase = 'compression';
    draw(TRACK.compressionTime / 2);
    assert.ok(stage.height < height * 0.92, id + ' misses the trampoline dip');
    game.phase = 'flight';
    const gesture = () =>
      actors.map((node) => [
        node.visible,
        node.x,
        node.y,
        node.rotation,
        node.scale.x,
        node.scale.y,
      ]);
    const t = GATE.first - 0.5;
    draw(t);
    const before = gesture();
    if (!game.crew) assert.fail('Missing flight ledger');
    game.crew = { ...game.crew, honkAt: t - 0.095 };
    draw(t);
    assert.notDeepEqual(gesture(), before, id + ' no early horn pose');
    assert.equal(part(kit.bonus).visible || stage.visible, true, id);
    play('stampede');
    assert.ok(show.getBounds().width >= 42);
    show.destroy();
  }
});
