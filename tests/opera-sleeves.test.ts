import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildContextBatches,
  type Container,
  GpuGraphicsContext,
  Graphics,
  Point,
} from 'pixi.js';
import { crashLineup, stompCharge } from '../lib/game/catalogue/crash-show';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { theatre } from './renderer-theatre';
import { pile } from './support/marker';

function cuffs(arms: Graphics, hands: Container) {
  const strokes = arms.context.instructions;
  assert.equal(strokes.length, 6);
  for (const [i, ink] of strokes.entries()) {
    assert.ok(ink.action === 'stroke');
    assert.equal(ink.data.style.cap, 'round');
    const glove = hands.children[i < 3 ? 0 : 1];
    if (!glove) assert.fail('Missing cuff');
    const seam = arms.toGlobal(ink.data.path.getLastPoint(new Point()));
    assert.deepEqual(seam, glove.getGlobalPosition());
  }
  assert.equal(arms.context.batchMode, 'batch');
  const gpu = new GpuGraphicsContext();
  try {
    buildContextBatches(arms.context, gpu);
    return gpu.geometryData.vertices.length / 2;
  } finally {
    gpu.destroy();
  }
}

void test('the chorus keeps both velvet sleeves batched to the gloves, then stops sewing under the shoe', async (t) => {
  const { r } = theatre(t);
  t.after(() => r.dispose());
  await r.load();
  const singer = r.cast.opera ?? assert.fail('Missing soprano');
  const arms = singer.view.getChildByLabel('velvet-sleeves', true);
  const hands = singer.view.getChildByLabel('conductor');
  assert.ok(arms instanceof Graphics && hands);
  const frame = pile();
  const crew = boardingOrder('farm', 71);
  const current = crashLineup(crew, undefined, 71);
  current.rolling = true;
  current.curtain = 8.56;
  const phone = { w: 390, h: 745, top: 130, bottom: 701, limit: 600 };
  function draw(time: number, shot = phone, quiet = false) {
    frame.time = time;
    const view = {
      ...shot,
      live: true,
      x: shot.w * 0.62,
      y: shot.bottom - 60,
      zoom: 0.54,
    };
    singer.draw(view, frame, shot.bottom, quiet, 1);
  }
  for (const show of [crashLineup(crew), current]) {
    frame.show = show;
    for (const shot of [
      phone,
      { w: 741, h: 304, top: 77, bottom: 277, limit: 550 },
      { w: 3440, h: 1440, top: 143, bottom: 1360, limit: 1150 },
    ]) {
      for (const time of [10.4, 11.78, 10.9]) {
        draw(time, shot, time === 10.9);
        assert.equal(singer.view.visible, true);
        const count = cuffs(arms, hands);
        assert.ok(count > 0 && count < shot.limit, String(count));
      }
    }
  }
  frame.show = current;
  const hit = { at: 10, x: 80, y: 0, bodyId: 1, charge: stompCharge(frame) };
  current.stomp = hit;
  draw(10.15);
  assert.ok(
    singer.view.visible && singer.view.alpha > 0 && singer.view.alpha < 1,
  );
  const sleeve = arms.context.instructions[0];
  draw(10.41);
  assert.ok(!singer.view.visible && !singer.response.visible);
  current.stomp = {
    ...hit,
    strike: { ...hit, at: 10.12, points: 2, energy: 1 },
  };
  draw(10.15);
  assert.equal(singer.view.visible, false);
  assert.equal(arms.context.instructions[0], sleeve);
  delete current.stomp;
  draw(9.9);
  assert.equal(singer.view.visible, true);
  assert.notEqual(arms.context.instructions[0], sleeve);
  cuffs(arms, hands);
});
