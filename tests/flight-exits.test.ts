import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Texture } from 'pixi.js';
import { boardingOrder, passGate, untilGate } from '../lib/game/catalogue/crew';
import { createGame, act, type GameState } from '../lib/game/simulation';
import type { ArcadeShot } from '../lib/game/crew/staging';
import { RoutineShow } from '../lib/game/effects/shows/routine-show';
import { paradeRig } from './support/parade';
import { theatre } from './renderer-theatre';
import { theatre as sky } from './sideshow-stage';

const art = [
  'throne',
  'pottyJudge',
  'pottyQueen',
  'pottySnob',
  'briefs',
  'knickers',
  'eggatha',
];
const phone = {
  w: 390,
  h: 734,
  x: 181,
  y: 547,
  zoom: 0.629,
  subjectZoom: 0.89,
  top: 84,
  bottom: 693,
  live: true,
};
const short = {
  w: 568,
  h: 255,
  x: 250,
  y: 155,
  zoom: 0.52,
  subjectZoom: 0.6,
  top: 80,
  bottom: 210,
  live: true,
};

function air(y: number, version = 11) {
  const s = createGame();
  s.phase = 'flight';
  s.contentVersion = version;
  s.reactive = s.launched = true;
  s.phaseTime = 4.47;
  s.time = 8;
  s.maxHeight = 32;
  s.y = y;
  s.vy = 195;
  s.vx = 940;
  s.crew = {
    ...boardingOrder('farm', 490),
    gate: 3,
    rally: { since: 1.508, queen: 0, hits: [] },
  };
  return s;
}

function cast(t: TestContext) {
  const { parade, close } = paradeRig(art, 192, true);
  t.after(close);
  function draw(s: GameState, shot: ArcadeShot, reduced = false) {
    parade.draw(shot, s, reduced, 1);
    const court =
      parade.wake.getChildByLabel('royal-flush') ?? assert.fail('No court');
    const faces = court.getChildrenByLabel('magistrate', true);
    const center = faces[1]?.getBounds();
    return {
      alpha: court.visible ? court.alpha : 0,
      top: center?.top ?? 0,
      size: center?.width ?? 0,
      seats: faces.length,
    };
  }
  return { parade, draw };
}

void test('the three thrones recede below Buttercup and leave well before impact, even on a backwards seek', (t) => {
  const { draw } = cast(t);
  for (const view of [phone, short]) {
    const open = draw(air(-286), view);
    assert.equal(open.seats, 3);
    assert.equal(open.alpha, 1);
    const approach = draw(air(-136), view);
    assert.ok(approach.top > open.top + open.size * 0.25);
    assert.ok(approach.size < open.size * 0.8);
    assert.ok(
      approach.size >= 26,
      'a late target is readable even at 568 × 255',
    );
    const departing = draw(air(-80), view);
    assert.ok(departing.alpha > 0 && departing.alpha < 0.65);
    assert.equal(draw(air(-26), view).alpha, 0);
    assert.deepEqual(draw(air(-286), view), open);
    assert.deepEqual(draw(air(-1, 10), view), open);
    assert.deepEqual(draw(air(-136), view), approach);
  }
});

void test('an earned last toss keeps its target. A flap cannot pop the departing court back across the screen', (t) => {
  const { draw, parade } = cast(t);
  const s = air(-133);
  s.flipActive = true;
  s.flips = 1;
  s.flaps = 1;
  const court = s.crew?.rally ?? assert.fail('No rally');
  court.primed = 1;
  const sight = draw(s, phone);
  assert.ok(sight.alpha > 0.9);
  assert.equal(parade.wake.getChildByLabel('crown-ready', true)?.visible, true);
  const raised = { ...s, vy: 140 };
  assert.deepEqual(draw(raised, phone), sight);
  court.shot = { at: s.phaseTime, turn: 1, lane: 0, angle: 0 };
  s.phaseTime += 0.3;
  s.y = -73;
  const before = structuredClone(s);
  assert.ok(draw(s, phone).alpha > 0.86);
  assert.equal(parade.front.getChildByLabel('trousers', true)?.visible, true);
  assert.deepEqual(s, before);
  // The third award reaches the outer neighbour on this tick.
  s.phaseTime += 0.275;
  s.y = -35;
  assert.ok(draw(s, phone).alpha > 0.3);
  s.phaseTime += 0.12;
  s.y = -1;
  assert.equal(draw(s, phone).alpha, 0);
});

void test('a late roll passes cleanly between the two nearest judges and the thrown pair finds each crown', (t) => {
  const { draw, parade } = cast(t);
  const shot = {
    ...phone,
    live: false,
    y: 565.527,
    face: { left: 126, top: 549, right: 233, bottom: 656 },
  };
  for (const queen of [0, 1, 2]) {
    const s = air(-89);
    const court = s.crew?.rally ?? assert.fail('No bench');
    court.queen = queen;
    court.shot = {
      at: s.phaseTime - 0.324,
      turn: 0,
      lane: queen,
      angle: Math.PI,
    };
    draw(s, shot);
    const faces = parade.wake.getChildrenByLabel('magistrate', true);
    for (const face of faces) {
      const b = face.getBounds();
      assert.ok(
        b.left > shot.face.right ||
          b.right < shot.face.left ||
          b.top > shot.face.bottom,
      );
    }
    const throne = faces[queen]?.getBounds() ?? assert.fail('Missing queen');
    const pants = parade.front.getChildByLabel('trousers', true);
    assert.ok(pants?.visible);
    assert.ok(pants.x > throne.left && pants.x < throne.right);
  }
});

void test('passengers and their ribbon clear in order without shifting the next tappable seat', (t) => {
  const { parade } = cast(t);
  function crew(y: number, version = 11) {
    const s = air(y, version);
    let passengers = boardingOrder('farm', 490);
    for (let i = 0; i < 3; i++)
      passengers = passGate(passengers, untilGate(i, 0), true, 0.5);
    s.phaseTime = untilGate(3, 0) - 0.04;
    s.crew = passengers;
    return s;
  }
  for (const reduced of [false, true]) {
    const frame = (s: GameState) => {
      parade.draw(short, s, reduced, 1);
      const { wake, bubble, action } = parade;
      const onboard = wake
        .getChildrenByLabel('passenger')
        .filter((node) => node.visible);
      return {
        target: [bubble.x, bubble.y, bubble.scale.x, action],
        riders: onboard.map((node) => [node.x, node.alpha]),
      };
    };
    const closing = frame(crew(-97));
    const original = frame(crew(-97, 10));
    assert.equal(closing.riders.length, 3);
    assert.deepEqual(closing.target, original.target);
    assert.equal(closing.target[3], 'secondary');
    assert.ok(
      closing.riders.every(([, a = 0]) => (reduced ? a > 0 && a < 1 : a === 1)),
      'they tumble out in full colour, or fade where nothing may move',
    );
    const seats = original.riders.map(([x]) => x);
    if (reduced)
      assert.deepEqual(
        closing.riders.map(([x]) => x),
        seats,
      );
    else assert.ok(closing.riders.every(([x = 0], i) => x < (seats[i] ?? 0)));
    assert.ok(frame(crew(-15)).riders.every(([, a]) => a === 0));
    assert.deepEqual(frame(crew(-97)), closing);
  }
});

void test('the flying venue act and the solo score paddle both make way for the strike', (t) => {
  const { show, r, game, draw } = sky('farm');
  t.after(() => show.destroy());
  Object.assign(game, air(-310));
  const panel = new RoutineShow({ goose: Texture.WHITE });
  t.after(() => {
    panel.front.destroy({ children: true });
    panel.behind.destroy({ children: true });
  });
  game.flaps = 1;
  act(game, 'primary');
  const camera = {
    w: 390,
    h: 734,
    zoom: 1,
    world: { x: 0, y: 0 },
    hudInset: 84,
    captionInset: 33,
    cameraX: 0,
    gentle: false,
    reduced: false,
    budget: r.budget,
  };
  function paint(y: number, version = 11) {
    game.y = y;
    game.contentVersion = version;
    draw(4.47);
    panel.update(game, game.time + 0.2, camera);
    return [
      show.visible ? show.alpha : 0,
      panel.front.visible ? panel.front.alpha : 0,
    ];
  }
  const full = paint(-310);
  assert.ok(full.every((x) => x >= 0.9));
  assert.deepEqual(paint(-3), [0, 0]);
  assert.deepEqual(paint(-3, 10), full);
  assert.deepEqual(paint(-310), full);
});

void test('the photographer closes before contact. A stolen eye reels into its actual crash position', async (t) => {
  const { r } = theatre(t);
  await r.load();
  t.after(() => r.dispose());
  const witness = r.cast.witness ?? assert.fail('No photographer');
  const s = air(-2);
  s.phaseTime = 5.08;
  const shot = { ...phone, y: 620, subjectZoom: phone.zoom };
  for (const won of [false, true]) {
    s.crew = {
      ...boardingOrder('farm', 493),
      witness: { since: 3.15, verdict: { at: 4.35, won } },
    };
    if (!won) {
      witness.draw(shot, { ...s, y: -90, phaseTime: 4.55 }, r);
      const duck = witness.sky.getChildByLabel('first-class-tear', true);
      assert.ok(duck?.visible && duck.alpha > 0.85 && witness.sky.alpha > 0.9);
    }
    witness.draw(shot, s, r);
    assert.ok(!witness.sky.visible || witness.sky.alpha < 0.01);
    assert.equal(witness.globe.visible, won);
    if (won) {
      assert.ok(Math.abs(witness.globe.x - (shot.x - 120 * shot.zoom)) < 2);
      assert.ok(Math.abs(witness.globe.y - (shot.y - 112 * shot.zoom)) < 2);
      assert.ok(Math.abs(witness.globe.width - 106 * shot.zoom) < 2);
    }
    witness.draw(shot, { ...s, contentVersion: 10 }, r);
    assert.equal(witness.sky.visible, true);
    assert.equal(witness.sky.alpha, 1);
    if (won) assert.ok(witness.globe.y < 200);
  }
});
