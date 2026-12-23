import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Sprite, Texture } from 'pixi.js';
import sharp from 'sharp';
import { BoundSkin } from '../lib/game/art/spine/skin';
import { WILD_FEET, type Foot } from '../lib/game/catalogue/shoes/footwear';
import { WORLDS } from '../lib/game/content';
import { bootPose } from '../lib/game/crew/boot-pose';
import type { ArcadeShot } from '../lib/game/crew/sightlines';
import { FootStage } from '../lib/game/effects/viscera/foot-stage';

function shot(w: number, h: number, x: number, y: number): ArcadeShot {
  return { w, h, x, y, top: 80, bottom: h - 8, zoom: 1 };
}

const landscape = shot(844, 390, 403, 311);
const wide = [landscape, shot(568, 320, 269, 256)];
const tall = [shot(320, 568, 142, 491), shot(390, 844, 172, 770)];

function theatre(t: TestContext) {
  const names = [
    'stomp-radio',
    'sole-office-refusal',
    'sole-office-tooth',
    'sole-chapel-welcome',
    'sole-farm-leg',
    'sole-farm-sock',
  ];
  const art = Object.fromEntries(
    names.map((label) => [
      label,
      new Texture({ source: Texture.WHITE.source, label }),
    ]),
  );
  const stage = new FootStage(art);
  t.after(() => {
    stage.view.destroy({ children: true });
    stage.overlay.destroy({ children: true });
    for (const texture of Object.values(art)) texture.destroy(false);
  });
  return (foot: Foot, frame: ArcadeShot, time: number) => {
    const age = time + 0.3;
    const drop = bootPose(frame, age, 0.3, time, 1, false, foot);
    stage.draw(foot, Texture.WHITE, frame, drop, age, time, 1, false, true);
    function at(label: string) {
      const actors = stage.overlay.children.concat(
        stage.view.children[0]?.children ?? [],
      );
      const prop = actors.find(
        (actor) =>
          actor instanceof Sprite &&
          actor.visible &&
          actor.texture.label === label,
      );
      assert.ok(prop instanceof Sprite, label);
      return prop.getGlobalPosition();
    }
    return { mesh: stage.view.children[1], drop, at };
  };
}

// Follow the ink along the triangle edges. The transparent corners of a
// weighted mesh can leave the screen even with the entire cuff in frame.
async function paintedTop(id: Foot, skin: BoundSkin) {
  const alpha = await sharp('public/arcade/stomp-' + id + '.webp')
    .extract({ left: 0, top: 0, width: 448, height: 448 })
    .extractChannel(3)
    .raw()
    .toBuffer();
  const { uvs, indices, positions } = skin.geometry;
  const samples: (() => number)[] = [];
  const vertex = (i: number) => 2 * (indices[i] ?? assert.fail(id));
  for (let i = 0; i < indices.length; i++) {
    const a = vertex(i);
    const b = vertex(i % 3 === 2 ? i - 2 : i + 1);
    for (let step = 0; step < 12; step++) {
      const k = step / 12;
      const blend = (data: Float32Array, axis: number) =>
        (1 - k) * (data[a + axis] ?? NaN) + k * (data[b + axis] ?? NaN);
      const x = Math.floor(447 * blend(uvs, 0));
      const y = Math.floor(447 * blend(uvs, 1));
      if (y < 224 && (alpha[448 * y + x] ?? 0) >= 96)
        samples.push(() => blend(positions, 1));
    }
  }
  assert.ok(samples.length > 0, id);
  return () => Math.min(...samples.map((read) => read()));
}

void test('the full painted cuff survives every landscape rebound without softening either plant', async (t) => {
  const perform = theatre(t);
  for (const id of [...WORLDS.map((world) => world.id), ...WILD_FEET]) {
    const { mesh } = perform(id, landscape, 0);
    assert.ok(mesh instanceof BoundSkin, id);
    const top = await paintedTop(id, mesh);
    for (const frame of wide) {
      const clear = { ...frame, y: frame.y + 300 };
      for (let i = 0; i <= 60; i++) {
        const time = i / 60;
        const { drop } = perform(id, frame, time);
        const margin = frame.y + drop.offset + drop.height * top();
        assert.ok(margin >= 3, id + ' at ' + time + ' has ' + margin + ' px');
        if (time <= 0.14 || time >= 0.832)
          assert.deepEqual(
            drop,
            bootPose(clear, time + 0.3, 0.3, time, 1, false, id),
            id,
          );
      }
    }
  }
});

void test('the second platform kicks across a narrow shot and glides in from the wing on a wide one', (t) => {
  const perform = theatre(t);
  for (const frame of [...tall, ...wide]) {
    const partner = (time: number) =>
      perform('radio', frame, time).at('stomp-radio');
    const start = partner(0.354);
    const click = partner(0.49);
    assert.ok(click.x > 44 && click.x < frame.x - 45);
    assert.ok(start.y > 48 && start.y < click.y);
    if (frame.h > frame.w) {
      assert.ok(start.x > frame.w * 0.7 && start.x < frame.w - 50);
      assert.ok(start.y < click.y - 115);
    } else {
      assert.ok(start.x > 50 && start.x < click.x - 35);
    }
    assert.deepEqual(partner(0.354), start);
  }
  const leftCall = shot(568, 320, 333, 256);
  const visit = perform('radio', leftCall, 0.354).at('stomp-radio');
  assert.ok(visit.x > leftCall.x && visit.x < leftCall.w - 50);
});

void test('the office runner clears the cap and callout and both printed signs sit above the pressed pony', (t) => {
  const perform = theatre(t);
  for (const frame of [...tall, ...wide]) {
    const { at, drop } = perform('office', frame, 0.48);
    const hurdle = at('sole-office-tooth');
    assert.ok(frame.y - hurdle.y > drop.unit * 0.4);
    assert.ok(frame.y - at('sole-office-refusal').y > drop.unit * 0.145);
    const escape = perform('office', frame, 0.61).at('sole-office-tooth');
    assert.ok(escape.y < frame.y - drop.unit * 0.84 && escape.y > 38);
    assert.ok(escape.x > hurdle.x && escape.x < frame.w - 28);
    const mat = perform('chapel', frame, 0.48).at('sole-chapel-welcome');
    assert.ok(frame.y - mat.y > drop.unit * 0.108);
  }
});

void test('the farm leg gives way to the swinging sock inside the landscape frame', (t) => {
  const perform = theatre(t);
  for (const frame of wide) {
    const { at, drop } = perform('farm', frame, 0.417);
    const leg = at('sole-farm-leg');
    const sock = at('sole-farm-sock');
    assert.ok(leg.y > drop.height * 0.22 && leg.y < sock.y);
    const flag = perform('farm', frame, 0.508).at('sole-farm-sock');
    assert.ok(flag.y > drop.height * 0.23);
  }
});
