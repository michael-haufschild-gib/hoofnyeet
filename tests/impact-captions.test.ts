import test from 'node:test';
import assert from 'node:assert/strict';
import { Sprite, Texture } from 'pixi.js';
import { PerkEffects } from '../lib/game/effects/perk-effects';
import { SpringMark } from '../lib/game/effects/gallop/grade';
import { recordPerkEvent } from '../lib/game/effects/motion/perk-motion';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { impactStage, visibleWords } from './support/impact-stage';

void test('a bean boost can speak at the edge but yields to launch and crew scores', (t) => {
  const { world, game, shot } = impactStage(t);
  const perk = new PerkEffects(Texture.WHITE);
  const pack = new Sprite();
  world.addChild(perk.front, pack);
  t.after(() => {
    perk.dispose();
    perk.behind.destroy({ children: true });
    perk.attached.destroy({ children: true });
  });
  const crew = boardingOrder('farm', 16);
  Object.assign(game, {
    equipment: ['beans', 'tailwind'],
    x: 440,
    y: -160,
    vx: 650,
    vy: -18,
    time: 10,
    crew,
  });
  perk.event(recordPerkEvent({ kind: 'flap', x: 440, y: -160 }, game));
  world.position.set(-344, 625);
  shot.pony.position.set(544, -205);
  function say(phaseTime: number, reduced = false) {
    game.phaseTime = phaseTime;
    perk.update(game, 10.16, shot.pony, 1, reduced, 1, pack, shot);
    return visibleWords(perk.front);
  }
  const [word] = say(1.01);
  if (!word) assert.fail('missing boost');
  assert.equal(word.text, 'BRRRAAAP!');
  const edge = word.getBounds();
  assert.ok(edge.minX >= 5 && edge.maxX <= 385, 'clipped ' + edge.minX);
  assert.equal(say(0.3).length, 0);
  assert.equal(say(1.01, true).length, 0);
  crew.last = {
    at: 1.21,
    friend: 'eggatha',
    points: 350,
    perfect: true,
    honked: false,
    stampede: false,
  };
  assert.equal(say(1.33).length, 0);
});

void test('an immediate breakup and two body contacts cannot stamp over the landing', (t) => {
  const { hit, draw, rays } = impactStage(t);
  hit('land', 0);
  const first = draw(0.05).map((n) => n.text);
  assert.equal(first.length, 1);
  hit('crunch', 0.19, 'boneclatter', 113, 498);
  hit('crunch', 0.43, 'boneclatter', 174, 524);
  assert.deepEqual(
    draw(0.61).map((n) => n.text),
    first,
  );
  assert.equal(rays(), 1);
  assert.equal(draw(0.93).length, 0);
  hit('crunch', 1.02, 'piano', 335);
  assert.deepEqual(
    draw(1.21).map((n) => n.text),
    ['B FLAT.'],
  );
});

void test('explosion wins the same tick without stacking flashes or captions', (t) => {
  const { hit, draw, words, rays, fx } = impactStage(t);
  hit('land', 0);
  hit('crunch', 0, 'explosion', 105);
  assert.deepEqual(
    words().map((n) => n.text),
    ['KABLOOEY!'],
  );
  assert.deepEqual(
    draw(0.29).map((n) => n.text),
    ['KABLOOEY!'],
  );
  assert.equal(rays(), 1);
  assert.equal(draw(0.29, true).length, 0);
  assert.equal(rays(), 0);
  fx.reset();
  assert.equal(draw(0.29).length, 0);
  hit('bounce', 0);
  assert.equal(draw(0.18).length, 1);
});

void test('a scored rebound leaves lettering to its receipt and keeps the impact', (t) => {
  const { hit, game, draw, rays } = impactStage(t);
  game.phase = 'landing';
  game.wreck = {
    time: 2.5,
    focusX: 210,
    focusY: 365,
    bodies: [],
    kicks: 0,
    abilityAge: 0,
    abilityReady: false,
    havoc: 35,
    bossHits: 0,
    flash: 0,
    synergy: '',
    caption: '',
    show: {
      ...crashLineup(boardingOrder('farm', 8)),
      lastTap: { at: 2.2, grade: 'good', index: 0, x: 110, y: 350 },
    },
  };
  hit('crunch', 4.2, 'bounce', 110, 350);
  assert.deepEqual(
    draw(4.5).map((n) => n.text),
    [],
  );
  assert.equal(rays(), 1);
});

void test('the tally, landing tab and timing ring keep clear air in a tight wreck', (t) => {
  const { hit, game, shot, draw, world } = impactStage(t);
  Object.assign(shot, { w: 667, h: 310, hudInset: 65, captionInset: 26 });
  shot.framing.safeTop = 65;
  const tab = shot.playerMarker;
  tab.visible = true;
  tab.position.set(276, 152);
  tab.scale.set(0.84);
  game.phase = 'landing';
  const show = crashLineup(boardingOrder('farm', 6));
  game.wreck = {
    time: 0.3,
    focusX: 367,
    focusY: 152,
    bodies: [],
    kicks: 3,
    abilityAge: 0,
    abilityReady: true,
    havoc: 180,
    bossHits: 0,
    show,
    flash: 0,
    synergy: '',
    caption: '',
  };
  hit('land', 5, undefined, 245, 270);
  const [label] = draw(5.3);
  if (!label) assert.fail('No touchdown lettering');
  const b = label.getBounds();
  assert.ok(b.minY >= 65 && b.maxY <= 284);
  assert.ok(b.maxX < tab.x - 40 || b.maxY < tab.y - 17);
  assert.ok(b.maxX < 293 || b.maxY < 78);
  const pose = [label.x, label.y, label.scale.x, label.rotation, label.alpha];
  world.x = -530;
  assert.equal(draw(5.3).length, 0);
  world.x = 0;
  draw(5.3);
  assert.deepEqual(
    [label.x, label.y, label.scale.x, label.rotation, label.alpha],
    pose,
  );
  show.lastCall = { at: 0.28, friend: 'moonique', stampede: true, bodyId: 19 };
  assert.equal(draw(5.32).length, 0);
});

void test('first launch clears the rider, HUD and phone edges through camera changes', (t) => {
  const { hit, shot, draw, world } = impactStage(t);
  hit('bounce', 0, undefined, 1000, -90);
  for (const [w, h, zoom, x, y, px, py, scale, top] of [
    [390, 728, 0.57, 42, 611, 158, 530, 1, 120],
    [667, 310, 0.65, 200, 216, 332, 161, 0.82, 65],
    [1280, 630, 1.37, 366, 485, 625, 315, 1.6, 85],
    [320, 422, 0.38, 8, 360, 123, 292, 0.72, 113],
  ] as const) {
    Object.assign(shot, { w, h, hudInset: top, captionInset: 0 });
    shot.framing = { safeTop: top, subjectZoom: scale };
    world.scale.set(zoom);
    world.position.set(x - 1000 * zoom, y + 90 * zoom);
    shot.pony.position.set((px - world.x) / zoom, (py - world.y) / zoom);
    for (const age of [0.01, 0.21, 0.48]) {
      const [word] = draw(age);
      if (!word) assert.fail('Launch disappeared at ' + w);
      const b = word.getBounds();
      assert.ok(b.minX >= 5 && b.maxX <= w - 5, 'clipped at ' + w);
      assert.ok(b.minY >= top && b.maxY <= h - 5, 'buried under HUD at ' + w);
      assert.ok(b.height >= 18, 'unreadable at ' + w);
      assert.ok(
        b.maxX < px - 95 * scale ||
          b.minX > px + 95 * scale ||
          b.maxY < py - 95 * scale,
        'across rider at ' + w,
      );
    }
  }
  world.x = -1200;
  assert.equal(draw(0.32).length, 0);
});

void test('the spring word stays behind the pony from contact to the first airborne tick', (t) => {
  const { hit, draw, shot, world } = impactStage(t);
  Object.assign(shot, { w: 1280, h: 630, hudInset: 90, captionInset: 28 });
  shot.pony.position.set(640, 418);
  hit('bounce', 0, undefined, 640, 475);
  for (const frame of [0, 1, 2, 3]) {
    shot.pony.x = 640 + frame * 7;
    const [pop] = draw(frame / 120);
    if (!pop) assert.fail('Lost the spring');
    assert.ok(
      pop.getBounds().maxX < 542,
      'crossed into the crew lane on frame ' + frame,
    );
  }
  world.y = -800;
  assert.equal(draw(0.25).length, 0);
});

void test('the spring keeps a single punchline only while it clears the close-up', (t) => {
  const { hit, draw, game, shot, world, rays } = impactStage(t);
  const mark = new SpringMark();
  t.after(() => mark.view.destroy({ children: true }));
  const stage = Object.assign(shot, {
    w: 320,
    h: 353,
    hudInset: 80,
    captionInset: 0,
    cast: {},
    reduced: false,
    zoom: 0.51,
  });
  world.scale.set(stage.zoom);
  world.position.set(-540, 264);
  stage.pony.position.set(1335, -140);
  stage.framing.subjectZoom = 0.94;
  game.contentVersion = 10;
  game.phase = 'compression';
  game.phaseTime = 0.2;
  mark.draw(stage, game);
  assert.equal(mark.view.visible, true);

  // The 320 × 450 field puts the jaw at y=113 after takeoff.
  game.phase = 'flight';
  game.phaseTime = 0.267;
  hit('bounce', 0, undefined, 1120, -46);
  mark.draw(stage, game);
  assert.equal(mark.view.visible, false);

  stage.h = 720;
  world.y += 360;
  mark.draw(stage, game);
  assert.equal(mark.view.visible, true);
  assert.equal(draw(0.267).length, 0);
  assert.equal(rays(), 1);
  game.phaseTime = 0.52;
  mark.draw(stage, game);
  assert.equal(mark.view.visible, false);
  assert.equal(draw(0.52).length, 0);
  game.contentVersion = 9;
  assert.equal(draw(0.52).length, 1);
});

void test('closing the portrait launch lane cannot flick a word across the screen', (t) => {
  const { hit, draw, shot, world } = impactStage(t);
  // Two poses six ticks apart as the rider noses into the close-up.
  hit('bounce', 0, undefined, 1125, -46);
  const dots = [];
  for (const [age, ox, py, px, zoom] of [
    [0, 221.42, 575.58, 221.42, 0.74],
    [0.05, 174.59, 571.51, 202.9, 0.71],
  ] as const) {
    world.scale.set(zoom);
    world.position.set(ox - 1125 * zoom, 619 + 46 * zoom);
    shot.framing.subjectZoom = 0.74;
    shot.pony.position.set((px - world.x) / zoom, (py - world.y) / zoom);
    const [pop] = draw(age);
    if (!pop) assert.fail('Expected launch lettering');
    const b = pop.getBounds();
    dots.push(b.minX + b.width * 0.5);
  }
  assert.ok(
    Math.max(...dots) - Math.min(...dots) < 60,
    'word overtook the spring',
  );
});

void test('an ordinary contact cannot leak out of the tail of a crew entrance', (t) => {
  const { hit, draw, game } = impactStage(t);
  const show = crashLineup(boardingOrder('moon', 8));
  show.lastCall = { at: 1.1, friend: 'moonique', stampede: true, bodyId: 31 };
  game.phase = 'landing';
  game.wreck = {
    time: 1.83,
    focusX: 279,
    focusY: 465,
    bodies: [],
    kicks: 1,
    abilityAge: 0.54,
    abilityReady: false,
    havoc: 2300,
    bossHits: 2,
    show,
    flash: 0,
    synergy: '',
    caption: '',
  };
  hit('crunch', 8.54, 'piano', 54);
  assert.equal(draw(8.57).length, 0);
  game.wreck.time = 2.11;
  assert.equal(draw(8.85).length, 0);
  hit('crunch', 9.5, 'piano', 54);
  game.wreck.time = 2.94;
  assert.equal(draw(9.68).length, 1);
});
