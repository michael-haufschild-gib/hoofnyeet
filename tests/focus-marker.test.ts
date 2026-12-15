import test from 'node:test';
import assert from 'node:assert/strict';
import { Graphics, Text, Texture } from 'pixi.js';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { createGame } from '../lib/game/game-state';
import { frameGame } from '../lib/game/camera';
import { body, pile, stage } from './support/marker';

void test('a buried body rises above opaque debris while the hat and illustrated acts stay in front', () => {
  const { r, hat, paint, sprite, w } = stage();
  paint();
  const children = r.actors.children;
  const focus = sprite(0);
  assert.equal(children.at(-1), hat);
  assert.equal(children.at(-2), focus);
  const outline = r.actors.getChildByLabel('player-silhouette');
  assert.equal(children.at(-3), outline);
  assert.ok(r.world.getChildIndex(r.actors) < r.world.getChildIndex(r.fx));
  w.focusId = 7;
  paint();
  assert.equal(children.at(-2), sprite(7));
  assert.equal(sprite(0), focus);
  assert.ok(children.indexOf(focus) < children.indexOf(sprite(12)));
  w.focusId = 12;
  paint();
  assert.equal(children.at(-2), sprite(12));
  assert.ok(children.indexOf(sprite(7)) < children.indexOf(focus));
  assert.equal(r.bodySprites.size, 4);
  r.app.stage.destroy({ children: true });
});

void test('an intact rig keeps its face and feet in front and a legacy cut follows coordinates', () => {
  const { r, w, paint, sprite } = stage();
  w.bodies = [
    body(1, 'torso'),
    body(12, 'surprisedHead', 143, -80),
    body(15, 'straightLeg'),
    body(40, 'piano'),
  ];
  w.focusId = 1;
  w.headId = undefined;
  paint();
  const depth = (id: number) => r.actors.getChildIndex(sprite(id));
  assert.ok(depth(40) < depth(1));
  assert.ok(depth(1) < depth(12));
  assert.ok(depth(1) < depth(15));
  w.focusId = undefined;
  w.focusX = 143;
  w.focusY = -80;
  paint();
  assert.equal(r.actors.children.at(-2), sprite(12));
  r.app.stage.destroy({ children: true });
});

void test('the pin stays sharp above the scene and outside the rebound circle at phone and desktop scales', () => {
  const { r, w, paint } = stage();
  w.show = crashLineup(boardingOrder('farm', 7));
  w.kicks = 0;
  for (const [width, height, zoom] of [
    [1280, 635, 1.65],
    [390, 733, 0.34],
    [568, 220, 0.65],
    [320, 420, 1.15],
  ] as const) {
    r.w = width;
    r.h = height;
    r.hudInset = height < 300 ? 65 : 96;
    r.captionInset = 32;
    r.zoom = zoom;
    r.world.scale.set(zoom);
    const x = width * 0.6,
      y = height * 0.7;
    r.world.position.set(x - w.focusX * zoom, y - w.focusY * zoom);
    paint();
    const panel = r.playerMarker;
    const bounds = panel.getBounds();
    assert.ok(
      bounds.width >= 70 && bounds.width <= 124,
      'CSS width ' + bounds.width,
    );
    assert.ok(bounds.minX >= 4 && bounds.maxX <= width - 4);
    assert.ok(
      bounds.minY >= r.hudInset && bounds.maxY <= height - r.captionInset,
    );
    const radius = Math.max(35, Math.min(74 * zoom, 118, width * 0.22));
    assert.ok(bounds.maxX < x - radius - 2 || bounds.minX > x + radius + 2);
    assert.equal(panel.parent?.parent, r.app.stage);
    assert.ok(
      panel.parent &&
        r.app.stage.getChildIndex(panel.parent) >
          r.app.stage.getChildIndex(r.scene),
    );
    assert.ok(
      panel.parent &&
        r.app.stage.getChildIndex(panel.parent) <
          r.app.stage.getChildIndex(r.cast.overlay),
    );
  }
  r.app.stage.destroy({ children: true });
});

void test('the locator handles every safe edge and remains behind crew lettering during handoffs', () => {
  const { r, paint, w } = stage();
  r.w = 320;
  r.h = 480;
  r.hudInset = 105;
  r.captionInset = 44;
  r.world.position.set(0, 0);
  for (const [x, y] of [
    [20, 120],
    [292, 415],
    [158, 270],
    [500, 60],
    [115, -300],
    [-800, 90],
    [210, 806],
  ] as const) {
    w.focusX = x;
    w.focusY = y;
    paint();
    const plate = r.playerMarker.getBounds();
    assert.ok(plate.minX >= 4 && plate.maxX <= 316, 'horizontal edge at ' + x);
    assert.ok(plate.minY >= 105 && plate.maxY <= 436, 'vertical edge at ' + y);
    const point = r.playerMarker.parent?.getChildByLabel('you-arrow');
    if (!point) assert.fail('The badge needs a directional arrow');
    const tip = point.getBounds();
    assert.ok(tip.minX >= 0 && tip.maxX <= r.w);
    assert.ok(tip.minY >= r.hudInset && tip.maxY <= r.h - r.captionInset);
  }
  r.app.stage.destroy({ children: true });
});

void test('static pin and contour geometry survive repeated poses and hidden frames release all debris', () => {
  const { r, w, paint, sprite } = stage();
  const baseline = r.actors.children.length;
  paint();
  const contour = r.actors.getChildByLabel('player-silhouette');
  const edge = contour?.children[0];
  if (!(edge instanceof Graphics)) assert.fail('No contour geometry');
  const stroke = edge.context.instructions[0];
  const face = r.playerMarker.context.instructions[0];
  const subject = sprite(0);
  const body = w.bodies.find((b) => b.id === 0);
  if (!body) assert.fail('No controlled body');
  for (let i = 0; i < 110; i++) {
    body.angle = i / 15;
    body.x = w.focusX = 100 + i;
    r.zoom = 0.25 + i / 70;
    r.world.scale.set(r.zoom);
    paint();
    assert.equal(r.playerMarker.context.instructions[0], face);
    assert.equal(edge.context.instructions[0], stroke);
    assert.equal(sprite(0), subject);
    assert.equal(contour?.rotation, body.angle);
    assert.equal(contour?.x, body.x);
    assert.equal(r.actors.children.length, baseline + 4);
  }
  w.bodies = w.bodies.filter((b) => b.id !== 0);
  paint();
  assert.equal(subject.destroyed, true);
  assert.equal(contour?.visible, false);
  paint(false);
  assert.equal(r.playerMarker.visible, false);
  assert.equal(r.playerLabel.visible, false);
  assert.equal(r.bodySprites.size, 0);
  assert.equal(r.actors.children.length, baseline);
  r.app.stage.destroy({ children: true });
  assert.equal(edge.destroyed, true);
});

void test('the lens frames the identified rider even under a much larger bystander at the same position', () => {
  const s = createGame();
  s.phase = 'landing';
  const w = pile();
  s.wreck = w;
  const framing = () => frameGame(s, 390, 750, null, 0, false, 36, 120);
  const original = framing();
  const piano = { ...body(201, 'piano'), w: 460, h: 500 };
  w.bodies.unshift(piano);
  assert.deepEqual(framing(), original);
  w.focusId = undefined;
  assert.ok(framing().zoom < original.zoom);
});

void test('a centered phone rebound keeps its callout area clear of the locator', () => {
  const { r, w, paint } = stage();
  w.show = crashLineup(boardingOrder('farm', 7));
  w.kicks = 0;
  w.time = 2.4;
  r.w = 320;
  r.h = 480;
  r.hudInset = 105;
  r.captionInset = 44;
  r.zoom = 1.23;
  r.world.scale.set(r.zoom);
  for (const y of [177, 265, 341]) {
    const x = r.w / 2,
      radius = r.w * 0.22;
    r.world.position.set(x - w.focusX * r.zoom, y - w.focusY * r.zoom);
    paint();
    const plate = r.playerMarker.getBounds();
    const call =
      y - radius - 52 >= r.hudInset ? y - radius - 32 : y + radius + 32;
    assert.ok(
      plate.minX > x + 58 ||
        plate.maxX < x - 58 ||
        plate.minY > call + 20 ||
        plate.maxY < call - 20,
      'crowded timing call at ' + y,
    );
    assert.ok(plate.minY >= r.hudInset && plate.maxY <= r.h - r.captionInset);
  }
  r.app.stage.destroy({ children: true });
});

void test('a rewind replacing one body with another retires the old sprite even at equal counts', () => {
  const { r, w, paint, sprite } = stage();
  paint();
  const initial = sprite(7);
  w.bodies[0] = body(77, 'donut');
  paint();
  assert.equal(r.bodySprites.size, 4);
  assert.equal(initial.destroyed, true);
  assert.equal(sprite(77).texture, Texture.WHITE);
  Object.assign(r, { ponyTexture: () => undefined });
  paint();
  assert.equal(sprite(77).texture, Texture.EMPTY);
  r.app.stage.destroy({ children: true });
});

void test('short landscape prompts move off the rider and clear the locator on either side', () => {
  const { r, s, w, paint } = stage();
  const show = crashLineup(boardingOrder('farm', 7));
  w.show = show;
  w.kicks = 0;
  w.time = 2.4;
  r.w = 568;
  r.h = 216;
  r.reduced = true;
  r.hudInset = 80;
  r.captionInset = 29;
  r.zoom = 0.3;
  const { timing, view } = r.cast.encore;
  // Supply measured title sizes without needing a browser font rasterizer.
  const award = view.children.find((c) => c instanceof Text && c !== timing);
  if (!(award instanceof Text)) assert.fail('Missing rebound award');
  for (const [title, width, height] of [
    [timing, 113, 34],
    [award, 204, 44],
  ] as const) {
    Object.defineProperties(title, {
      width: { get: () => width * title.scale.x },
      height: { get: () => height * title.scale.y },
    });
    if (title === award)
      show.lastTap = { grade: 'perfect', index: 0, at: 2.4, x: 100, y: -50 };
    for (const x of [62, 284, 478]) {
      r.world.position.set(x - w.focusX * r.zoom, 132 - w.focusY * r.zoom);
      paint();
      r.cast.draw(r, s);
      const tab = r.playerMarker.getBounds();
      const left = title.x - title.width / 2,
        right = title.x + title.width / 2;
      assert.equal(title.visible, true);
      assert.ok(left > x + 35 || right < x - 35, 'ring at ' + x);
      assert.ok(right < tab.minX || left > tab.maxX, 'tab at ' + x);
      assert.ok(left >= 0 && right <= r.w && title.width > 70);
      assert.ok(
        title.y - title.height / 2 >= r.hudInset &&
          title.y + title.height / 2 <= r.h - r.captionInset,
      );
    }
  }
  r.app.stage.destroy({ children: true });
});

void test('a late rebound prints its receipt on the locator, leaving the duet and next cue clear', () => {
  const { r, s, w, paint } = stage();
  const show = crashLineup(boardingOrder('farm', 31));
  w.show = show;
  w.kicks = 0;
  w.abilityReady = false;
  r.w = 667;
  r.h = 310;
  r.hudInset = 80;
  r.captionInset = 30;
  const { timing, view } = r.cast.encore;
  const award = view.children.find((c) => c instanceof Text && c !== timing);
  if (!(award instanceof Text)) assert.fail('Missing award');
  for (const t of [timing, award])
    Object.defineProperties(t, {
      width: { get: () => 160 * t.scale.x },
      height: { get: () => 44 * t.scale.y },
    });
  for (const [at, index] of [
    [9.4, 4],
    [11.15, 5],
    [12.9, 6],
  ] as const) {
    for (const [grade, cue] of [
      ['good', 'NICE! +35'],
      ['perfect', 'ACE! +100'],
      ['early', 'TOO SOON'],
    ] as const) {
      show.lastTap = { at, index, grade, x: 100, y: -50 };
      w.time = at + 0.11;
      paint();
      r.cast.draw(r, s);
      assert.equal(r.playerLabel.text, cue);
      assert.equal(award.visible, false);
    }
  }
  w.time = 13.6;
  paint();
  r.cast.draw(r, s);
  assert.equal(timing.visible, true);
  assert.equal(r.playerLabel.text, 'STILL YOU');
  w.time = 9.2;
  paint();
  assert.equal(r.playerLabel.text, 'STILL YOU');
  r.app.stage.destroy({ children: true });
});
