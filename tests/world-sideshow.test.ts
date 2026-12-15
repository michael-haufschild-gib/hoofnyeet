import assert from 'node:assert/strict';
import test from 'node:test';
import { Container, Graphics, Texture } from 'pixi.js';
import { GATE } from '../lib/game/catalogue/crew';
import { WORLDS } from '../lib/game/content';
import { TRACK } from '../lib/game/game-state';
import { art, theatre } from './sideshow-stage';

function tree(root: Container): Container[] {
  return [root, ...root.children.flatMap(tree)];
}

function pose(root: Container) {
  return tree(root).map((node) => [
    node.label,
    node.visible,
    node.alpha,
    node.x,
    node.y,
    node.rotation,
    node.scale.x,
    node.scale.y,
  ]);
}

void test('the coop crouches on the trampoline, runs on alternate beats and lays a much lower egg on duet', () => {
  const { show, game, draw, part, play } = theatre('farm');
  game.phase = 'runup';
  draw(1.2);
  assert.equal(show.visible, true);
  const house = part('henhouse');
  const height = house.scale.y;
  game.phase = 'compression';
  draw(TRACK.compressionTime / 2);
  assert.ok(house.scale.y < height * 0.9);
  game.phase = 'flight';
  draw(GATE.first - (GATE.gap * 3) / 8);
  const leg = part('left-foot');
  const a = leg.rotation;
  draw(GATE.first - GATE.gap / 8);
  assert.ok(Math.abs(a - leg.rotation) > 0.6);
  play('miss');
  const egg = part('panicEgg');
  assert.equal(egg.visible, true);
  const stuckY = egg.y;
  play('duet');
  assert.ok(egg.y > stuckY + 30);
});

void test('the candy moustache grows both curls on a catch, sneezes on duet and droops on one side after a miss', () => {
  const { draw, part, play } = theatre('candy');
  draw(0.7);
  const left = part('left-curl');
  const right = part('right-curl');
  const width = Math.abs(left.scale.x);
  play('catch');
  assert.ok(Math.abs(left.scale.x) > width * 1.4);
  assert.ok(Math.abs(right.scale.x) > width * 1.4);
  const moustache = part('moustache');
  const base = moustache.y;
  play('duet');
  assert.ok(moustache.y < base - 30);
  play('miss');
  assert.ok(Math.abs(left.rotation + right.rotation) > 0.6);
});

void test('the magician produces ears alone on a miss and gives the emerging goose its own little hat on duet', () => {
  const { part, play } = theatre('carnival');
  play('miss');
  assert.equal(part('goose').visible, false);
  assert.equal(part('bunny-ears').visible, true);
  play('catch');
  assert.equal(part('goose').visible, true);
  assert.equal(part('hat-in-a-hat').visible, false);
  const first = part('bunny-ears').x;
  play('duet');
  assert.equal(part('hat-in-a-hat').visible, true);
  assert.ok(Math.abs(first - part('bunny-ears').x) > 38);
  play('stampede');
  assert.equal(part('apprentice').visible, true);
});

void test('the judge gets an open paper parachute above the chair on a catch and underneath it on a miss', () => {
  const { part, play } = theatre('office');
  play('catch');
  const chair = part('officeGoose');
  const paper = part('paper-chute');
  assert.ok(paper.y < chair.y - 40);
  play('miss');
  assert.ok(paper.y > chair.y + 40);
  assert.ok(Math.cos(chair.rotation) < -0.8);
  play('stampede');
  assert.equal(part('stamp').visible, true);
  assert.equal(part('emergency-gavel').visible, false);
});

void test('cheese abducts a shrinking UFO with its own beam, the alien antenna sticks out on duet', () => {
  const { draw, part, play } = theatre('moon');
  draw(0.6);
  const alien = part('ufo');
  const size = Math.abs(alien.scale.x);
  assert.equal(part('alien-beam').visible, true);
  const bolts = ['port-bolt', 'starboard-bolt'].map(part);
  for (const bolt of bolts) {
    assert.equal(bolt.visible, true);
    assert.ok(bolt.y > alien.y && bolt.y < part('wedge').y);
  }
  assert.equal(part('cheese-beam').visible, false);
  play('catch');
  assert.equal(part('alien-beam').visible, false);
  for (const bolt of bolts) assert.equal(bolt.visible, false);
  assert.equal(part('cheese-beam').visible, true);
  assert.ok(Math.abs(alien.scale.x) < size * 0.6);
  play('duet');
  assert.equal(part('stolen-antenna').visible, true);
  play('miss');
  assert.equal(part('stolen-antenna').visible, false);
  assert.ok(part('wedge').y < alien.y);
});

void test('a second halo produces a floating ghost while the empty swim ring dives alone on failure', () => {
  const { r, part, play } = theatre('afterlife');
  play('catch');
  assert.equal(part('ghost').visible, true);
  const ring = part('swim-ring');
  const swimmer = ring.x;
  play('miss');
  assert.equal(part('ghost').visible, false);
  assert.ok(ring.x < swimmer - 40);
  assert.equal(part('skeleton').visible, true);
  r.gentle = true;
  play('miss');
  assert.equal(part('skeleton').visible, false);
  assert.equal(part('soap').visible, true);
  play('stampede');
  assert.ok(ring.y < part('ghost').y - 48);
});

void test('every performer survives backward scrubs, repeated seeks and quality changes without re-inking geometry', () => {
  for (const { id } of WORLDS) {
    const { show, play, r } = theatre(id);
    play('duet');
    assert.equal(show.visible, true, id);
    const expected = pose(show);
    const original = tree(show);
    const lines = original
      .filter((n) => n instanceof Graphics)
      .map((n) => n.context.instructions.slice());
    for (const outcome of ['catch', 'duet', 'miss', 'stampede'] as const) {
      for (let i = 0; i <= 36; i++) {
        r.budget.density = i % 2 ? 0.55 : 1;
        r.gentle = i % 3 === 1;
        r.reduced = i % 5 === 0;
        play(outcome, i / 24);
      }
    }
    r.gentle = r.reduced = false;
    r.budget.density = 1;
    play('duet');
    assert.deepEqual(pose(show), expected, id);
    const current = tree(show);
    assert.equal(current.length, original.length);
    assert.ok(current.every((node, i) => node === original[i]));
    for (const [i, g] of current
      .filter((n) => n instanceof Graphics)
      .entries()) {
      assert.equal(g.context.batchMode, 'batch');
      assert.equal(g.context.instructions.length, lines[i]?.length);
      assert.ok(
        g.context.instructions.every((line, j) => line === lines[i]?.[j]),
      );
    }
  }
});

void test('reduced motion freezes poses and scenery between judged actions even when the camera keeps moving', () => {
  for (const { id } of WORLDS) {
    const { show, play, r } = theatre(id);
    r.reduced = true;
    play('duet', 0.22);
    const expected = pose(show);
    r.framing.x += 2200;
    play('duet', 1.18);
    assert.equal(show.visible, true, id);
    assert.deepEqual(pose(show), expected, id);
    play('miss');
    assert.notDeepEqual(pose(show), expected, id);
  }
});

void test('fallback backdrops, old flight recordings, tiny headroom, last-resort density and landing close the show', () => {
  const { show, game, r, play, draw } = theatre('office');
  play('catch');
  assert.equal(show.visible, true);
  r.backgrounds.clear();
  draw(1.8);
  assert.equal(show.visible, false);
  r.backgrounds.set('office', Texture.WHITE);
  r.budget.density = 0.35;
  draw(1.8);
  assert.equal(show.visible, false);
  r.budget.density = 0.55;
  draw(1.8);
  assert.equal(show.visible, true);
  r.framing.ground = 215;
  draw(1.8);
  assert.equal(show.visible, false);
  r.framing.ground = 536;
  game.crew = undefined;
  draw(1.8);
  assert.equal(show.visible, false);
  game.phase = 'runup';
  game.contentVersion = 6;
  draw(1.8);
  assert.equal(show.visible, false);
  game.contentVersion = 7;
  draw(1.8);
  assert.equal(show.visible, true);
  game.phase = 'landing';
  play('catch');
  assert.equal(show.visible, false);
});

void test('the projected pony, live target and unclaimed rings take precedence over even a stampede gag', () => {
  const { show, r, play } = theatre('moon');
  play('stampede');
  assert.equal(show.visible, true);
  const { x, y } = show;
  const { bubble } = r.cast.parade;
  bubble.visible = true;
  bubble.position.set(x, y);
  bubble.alpha = 0.4;
  play('stampede');
  assert.ok(show.visible && show.alpha > 0.45 && show.alpha < 0.8);
  bubble.alpha = 1;
  play('stampede');
  assert.equal(show.visible, false);
  bubble.visible = false;
  r.world.position.set(-43, 67);
  const ring = r.ringSprites[0];
  if (!ring) assert.fail('missing score ring');
  ring.position.set(
    (x - r.world.x) / r.framing.zoom,
    (y - r.world.y) / r.framing.zoom,
  );
  ring.visible = true;
  play('stampede');
  assert.equal(show.visible, false);
  ring.visible = false;
  r.pony.position.copyFrom(ring.position);
  play('stampede');
  assert.equal(show.visible, false);
});

void test('portrait run-ups keep the entire cheering act below the start and jump messages', () => {
  for (const { id } of WORLDS) {
    const { show, game, r, draw } = theatre(id);
    r.pony.position.set(110, 535);
    for (const [width, ground, cueBottom] of [
      [390, 653, 212],
      [320, 397, 170],
      [428, 721, 225],
    ] as const) {
      r.w = width;
      r.framing.x = 270;
      r.framing.safeTop = 80;
      r.framing.ground = ground;
      r.framing.zoom = width / 500;
      game.phase = 'runup';
      for (let i = 0; i < 12; i++) {
        game.sceneTime = 1.23 + i * 0.135;
        draw(game.sceneTime);
        const bounds = show.getBounds();
        assert.equal(show.visible, true, id);
        assert.ok(
          bounds.minY > cueBottom + 8,
          id + ' covering a cue at ' + width,
        );
        assert.ok(bounds.maxY < ground - 45, id + ' too close to the road');
        assert.ok(bounds.maxX < width, id + ' clipped');
      }
    }
  }
});

void test('the rig clears the HUD and grass on compact phones, tall screens and desktop during each reveal', () => {
  for (const { id } of WORLDS) {
    const { show, play, r } = theatre(id);
    r.pony.position.set(-500, -500);
    for (const [width, top, ground] of [
      [320, 126, 432],
      [390, 144, 647],
      [1280, 112, 536],
    ] as const) {
      r.w = width;
      r.framing.safeTop = top;
      r.framing.ground = ground;
      for (const outcome of ['catch', 'duet', 'miss', 'stampede'] as const) {
        for (let t = 0; t < 1.45; t += 0.073) {
          play(outcome, t);
          assert.equal(show.visible, true, id);
          const box = show.getBounds();
          // Compact portrait reserves the middle 178px for the catch caption.
          if (width === 320 && outcome !== 'miss' && t > 0.4 && t < 0.82) {
            assert.ok(box.minX > 238, id + ' collides with its score');
          }
          const shot = id + ' ' + outcome + ' at ' + t + 's on ' + width;
          assert.ok(box.minY >= top && box.maxY < ground, 'height ' + shot);
          assert.ok(box.minX >= 0 && box.maxX <= width, 'edge ' + shot);
          assert.ok(box.width >= 30 && box.height >= 25, 'size ' + shot);
        }
      }
    }
  }
});

void test('repeated course preparation reuses the rig and disposal releases every child but keeps atlas sources alive', () => {
  const { show, play } = theatre('farm');
  play('duet');
  const original = tree(show);
  for (const { id } of WORLDS) show.prepare(id, art);
  const loaded = tree(show);
  for (const { id } of WORLDS) show.prepare(id, art);
  assert.equal(tree(show).length, loaded.length);
  assert.ok(original.every((n) => loaded.includes(n)));
  const contexts = loaded
    .filter((n) => n instanceof Graphics)
    .map((n) => n.context);
  const background = new Container();
  background.addChild(show);
  background.destroy({ children: true });
  assert.ok(contexts.every((c) => c.destroyed));
  assert.ok(loaded.every((n) => n.destroyed));
  assert.equal(Texture.WHITE.destroyed, false);
});

void test('the airborne coop veers past the Inspector rather than vanishing into his moustache', () => {
  const { show, r, game, draw } = theatre('farm');
  r.pony.position.set(152, 566);
  r.w = 390;
  Object.assign(r.framing, { safeTop: 134, ground: 656, x: 2700, zoom: 0.6 });
  draw(1.6);
  const original = show.x;
  const cloud = { x: 128, y: show.y, width: 216, height: 96 };
  show.draw(r, game, 9.6, { cloud, opacity: 1 });
  assert.equal(show.visible, true);
  assert.ok(show.getBounds().minX > cloud.x + cloud.width / 2);
  assert.ok(show.getBounds().maxX < r.w);
  assert.ok(show.x > original);
  show.draw(r, game, 9.6, { cloud, opacity: 0 });
  assert.equal(show.x, original);
  show.draw(r, game, 9.6, {
    cloud: { ...cloud, width: 350, x: 191 },
    opacity: 1,
  });
  assert.equal(show.visible, false);
  draw(1.6);
  assert.equal(show.visible, true);
  assert.equal(show.x, original);
});
