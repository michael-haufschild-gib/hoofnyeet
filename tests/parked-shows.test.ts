import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Container,
  Graphics,
  Sprite,
  Text,
  Texture,
  type GenerateTextureOptions,
} from 'pixi.js';
import { CombinationShow } from '../lib/game/effects/shows/combination-show';
import { scoreJury } from '../lib/game/acts/jury';
import { RoutineShow } from '../lib/game/effects/shows/routine-show';
import { createGame } from '../lib/game/game-state';
import { beginTrick, completeTrick, newRoutine } from '../lib/game/routine';
import { theatre } from './renderer-theatre';
import { pile } from './support/marker';

function order(layer: Container) {
  return layer.children.map((child) => child.uid);
}

function watch(layer: Container) {
  const ids = order(layer);
  let removed = 0;
  layer.on('childRemoved', () => removed++);
  return {
    stable() {
      assert.equal(removed, 0, layer.label + ' remounted during play');
    },
    resumed() {
      assert.equal(layer.visible, true);
      assert.deepEqual(
        order(layer),
        ids,
        layer.label + ' changed cast or order',
      );
    },
  };
}

function parked(layer: Container) {
  assert.equal(layer.children.length, 0, layer.label + ' retained idle actors');
  assert.equal(layer.visible, false);
}

void test('idle ribbons and jury leave the stage independently between the flip, solo and verdict', (t) => {
  const show = new RoutineShow({ goose: Texture.WHITE });
  const { front, behind } = show;
  const stage = new Container();
  stage.addChild(behind, front);
  t.after(() => stage.destroy({ children: true }));
  const shot = {
    w: 640,
    h: 360,
    zoom: 1,
    world: { x: 0, y: 0 },
    hudInset: 48,
    captionInset: 0,
    cameraX: 100,
    gentle: false,
    reduced: false,
    budget: { density: 1 },
  };
  const s = createGame();
  s.contentVersion = 10;
  s.reactive = s.launched = true;
  s.phase = 'flight';
  s.flipProgress = 0.5;
  const roll = beginTrick(newRoutine(), { ...s, beans: false });
  s.routine = roll;
  show.update(s, 0.25, shot);
  assert.equal(behind.children.filter((p) => p.visible).length, 12);
  const arc = behind.children.find((p) => p.visible);
  if (!arc) assert.fail('Missing roll ribbon');
  const trail = watch(behind);
  parked(front);

  s.time = 1;
  s.routine = completeTrick(roll, { ...s, base: 100 });
  scoreJury(s);
  show.update(s, 1.24, shot);
  trail.stable();
  assert.equal(arc.visible, false);
  assert.equal(behind.children.filter((p) => p.visible).length, 12);
  const panel = watch(front);
  assert.equal(front.children.filter((p) => p.visible).length, 1);
  show.update(s, 1.82, shot);
  parked(behind);
  panel.stable();
  show.update(s, 2.3, shot);
  parked(front);

  s.phase = 'landing';
  s.wreck = pile();
  s.routine = { ...s.routine, verdictAt: 3, settled: true };
  show.update(s, 6.3, shot);
  panel.resumed();
  assert.equal(front.children.filter((p) => p.visible).length, 3);
  const grade = front.getChildByLabel('juror-grade', true);
  if (!grade) assert.fail('Missing verdict paddle');
  show.update(s, 8, shot);
  parked(front);
  show.restoreGraphics();
  show.update(s, 6.3, shot);
  panel.resumed();
  assert.equal(front.getChildByLabel('juror-grade', true), grade);

  s.phase = 'flight';
  s.wreck = null;
  s.routine = roll;
  show.update(s, 0.25, shot);
  trail.resumed();
  assert.equal(arc.visible, true);
  show.update(s, 0.25, { ...shot, reduced: true });
  parked(behind);
  show.reset();
  parked(front);
  parked(behind);
  assert.equal(stage.children.length, 2);
  stage.destroy({ children: true });
  assert.equal(grade.destroyed, true);
});

void test('a fresh renderer leaves the X-ray slot next to the pony without its hidden skeleton', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const cutaway = r.actors.getChildByLabel('radiograph');
  if (!cutaway) assert.fail('No X-ray layer');
  assert.equal(
    r.actors.getChildIndex(cutaway),
    r.actors.getChildIndex(r.pony) + 1,
  );
  parked(cutaway);
});

const ovation = {
  id: 'ovation',
  kind: 'organ-applause',
  at: 4,
  x: 100,
  y: -240,
  vx: 120,
  vy: 0,
  seed: 19,
} as const;

void test('combination actors leave after both clocks expire and restore an ink-only zap without stale awards', (t) => {
  const show = new CombinationShow({ eye: Texture.WHITE });
  const { view } = show;
  t.after(() => view.destroy({ children: true }));
  const s = createGame();
  s.combinations = [ovation];
  const w = pile();
  w.combinations = [{ ...ovation, id: 'zap', kind: 'retina-zap', at: 1 }];
  s.wreck = w;
  const draw = (time: number, crash: number) => {
    w.time = crash;
    show.update(s, time, false, false, 1);
    return view.children.filter((p) => p.visible);
  };
  const live = draw(4.3, 0);
  const cast = watch(view);
  assert.equal(live.filter((p) => p instanceof Sprite).length, 3);
  const award = live.find((p) => p instanceof Text);
  if (!award) assert.fail('Ovation missing +1');
  const ink = live.find((p) => p instanceof Graphics);
  if (!ink) assert.fail('No combination ink');
  const zap = draw(8, 1.2);
  cast.stable();
  assert.equal(zap.length, 1);
  assert.equal(zap[0], ink);
  assert.ok(ink.context.instructions.length > 0);
  draw(8, 2.5);
  parked(view);
  draw(2, 0.5);
  parked(view);
  draw(4.3, 0);
  cast.resumed();
  assert.equal(award.visible, true);
  show.reset();
  parked(view);
  assert.equal(draw(9, 1.2)[0], ink);
  assert.equal(award.visible, false);
  cast.resumed();
  show.reset();
  view.destroy({ children: true });
  assert.equal(ink.destroyed, true);
  assert.equal(award.destroyed, true);
});

void test('failed award warmup keeps both labels in order and graphics restoration warms them again', async (t) => {
  const { r, generated } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const show = r.combinationShow;
  const { view } = show;
  const s = createGame();
  s.combinations = [ovation];
  show.update(s, 4.25, false, false, 1);
  const snapshot = () =>
    view.children.map((child) => [child.uid, child.visible]);
  const before = snapshot();
  const awards = view.children.filter((p) => p instanceof Text);
  assert.equal(awards.length, 2);
  const renderer = r.app.renderer;
  const print = renderer.generateTexture.bind(renderer);
  const probes: Container[] = [];
  const borrowed: number[][] = [];
  t.mock.method(
    renderer,
    'generateTexture',
    (options: GenerateTextureOptions | Container) => {
      const probe = 'target' in options ? options.target : options;
      probes.push(probe);
      borrowed.push(
        probe.children
          .filter((child) => child.visible)
          .map((child) => child.uid),
      );
      if (probes.length === 1) throw new Error('Interrupted award print');
      return print(options);
    },
  );
  show.restoreGraphics();
  assert.throws(() => show.prepare(renderer), /Interrupted award print/);
  assert.deepEqual(snapshot(), before);
  assert.deepEqual(
    borrowed[0],
    awards.map((a) => a.uid),
    'Warm both awards under a temporary parent',
  );
  show.prepare(renderer);
  show.prepare(renderer);
  assert.deepEqual(snapshot(), before);
  assert.equal(probes.length, 2);
  show.reset();
  show.restoreGraphics();
  show.prepare(renderer);
  assert.equal(probes.length, 3);
  assert.ok(probes.every((probe) => probe.destroyed));
  assert.equal(generated.at(-1)?.destroyed, true);
  assert.ok(awards.every((award) => !award.parent && !award.destroyed));
  parked(view);
  show.update(s, 4.25, false, false, 1);
  assert.deepEqual(snapshot(), before);
});
