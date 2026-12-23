import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import test, { type TestContext } from 'node:test';
import { Container, Sprite, Texture } from 'pixi.js';
import sharp from 'sharp';
import { BoundSkin } from '../lib/game/art/spine/skin';
import {
  isWildFoot,
  WILD_FEET,
  type Foot,
} from '../lib/game/catalogue/shoes/footwear';
import { supportedStomp } from '../lib/game/catalogue/wreck';
import { WORLDS } from '../lib/game/content';
import { initPhysics } from '../lib/game/crash';
import { bootPose, lowShoe } from '../lib/game/crew/boot-pose';
import props from '../lib/game/effects/viscera/foot-props.json';
import { guestSheets } from '../lib/game/renderer/atlas';
import { supportedLanding } from './support/landing';
import { bigFinish } from './support/finish';

const ids: Foot[] = [...WORLDS.map(({ id }) => id), ...WILD_FEET];
const phone = {
  w: 320,
  h: 568,
  x: 160,
  y: 502,
  top: 74,
  bottom: 534,
  zoom: 0.81,
};
const red = [
  'clot',
  'bloodshot',
  'angrySteak',
  'droplet',
  'bloodCrown',
  'splinter',
];

function prints(t: TestContext) {
  const names = [
    ...red,
    'eye',
    'flatButtercup',
    'eyeball-right',
    'tooth',
    'bone',
    'bouquet',
    'madMolar',
    'swimring',
    'bean-propulsion-cloud',
    'fist',
    'wings',
    'henSalute',
  ];
  for (const id of ids) {
    names.push(
      'stomp-' + id,
      'offcut-' + id,
      'joint-' + id,
      ...props[id].map((name) => 'sole-' + id + '-' + name),
    );
  }
  const bank = Object.fromEntries(
    names.map((label) => [
      label,
      new Texture({ source: Texture.WHITE.source, label }),
    ]),
  );
  const finish = bigFinish(t, bank);
  const award = finish.award;
  Object.defineProperties(award, {
    width: { get: () => award.text.length * 21 * award.scale.x },
    height: { get: () => award.scale.y * 51 },
  });
  t.after(() => {
    finish.view.destroy({ children: true });
    for (const actor of Object.values(bank)) actor.destroy(false);
  });
  return { finish, award, bank };
}

function sprites(parent: Container): Sprite[] {
  return parent.children.flatMap((child) => {
    if (!child.visible) return [];
    return child instanceof Sprite ? [child] : sprites(child);
  });
}

function setup(t: TestContext) {
  const { finish, bank, award } = prints(t);
  const frame = supportedLanding(11).frame;
  const stage =
    finish.view.getChildByLabel('foot-stage') ?? assert.fail('No animator');
  function pose(id: Foot, dt: number, gentle = false, reduced = false) {
    const world = isWildFoot(id) ? 'farm' : id;
    const guest = isWildFoot(id) ? id : undefined;
    finish.draw(
      phone,
      world,
      { ...frame, time: frame.time + dt },
      reduced,
      0.34,
      gentle,
      undefined,
      guest,
    );
    const actors = sprites(finish.view);
    return actors.map((p) => [
      p.texture.label,
      p.x,
      p.y,
      p.scale.x,
      p.scale.y,
      p.alpha,
      p.rotation + 0,
    ]);
  }
  function sample(id: Foot, dt: number) {
    const actors = pose(id, dt);
    const mesh = stage.getChildByLabel('stomp-' + id);
    if (!(mesh instanceof BoundSkin))
      assert.fail('Missing weighted foot ' + id);
    assert.ok(stage.visible && mesh.visible && mesh.alpha === 1, id);
    assert.equal(stage.x, phone.x, id);
    return {
      actors,
      vertices: mesh.geometry.positions.slice(),
      y: stage.y,
      title: award.text,
    };
  }
  return { finish, frame, stage, sample, pose, bank };
}

void test('every animated shoe lands, deforms, leaves room for its own joke and stamps back on the exact same support', async (t) => {
  await initPhysics();
  const { sample, stage, frame, finish } = setup(t);
  const print =
    finish.view.getChildByLabel('flattened') ??
    assert.fail('Missing Buttercup');
  const before = JSON.stringify(frame);
  const labels = new Set<string>();
  const impacts = new Set<string>();
  for (const id of ids) {
    const hit = sample(id, 0);
    assert.equal(print.visible, true, id);
    assert.equal(finish.injury.visible, true, id);
    const body = print.getChildByLabel('flatButtercup');
    if (!(body instanceof BoundSkin)) assert.fail('No printed mesh ' + id);
    const spread = body.geometry.positions.slice();
    impacts.add(hit.title);
    const squash = sample(id, 0.064);
    assert.equal(hit.y, phone.y, id);
    assert.equal(squash.y, phone.y, id);
    assert.notDeepEqual(squash.vertices, hit.vertices, id);
    const act = sample(id, 0.438);
    assert.ok(act.y < phone.y - 24, id);
    assert.doesNotMatch(act.title, /\+\d/);
    labels.add(act.title);
    const last = sample(id, 1.016);
    assert.equal(last.y, phone.y, id);
    assert.equal(print.visible, true, id);
    assert.notDeepEqual(body.geometry.positions, spread, id);
    assert.ok(body.geometry.positions.every(Number.isFinite), id);
    assert.equal(stage.children.length, 2, 'one boot and its backstage cast');
    assert.ok(Array.from(last.vertices).every(Number.isFinite), id);
    assert.deepEqual(sample(id, 0.438), act, 'seek ' + id);
    assert.deepEqual(sample(id, 0), hit, 'restart ' + id);
    assert.deepEqual(body.geometry.positions, spread, id);
  }
  assert.equal(labels.size, ids.length);
  assert.equal(impacts.size, ids.length);
  assert.equal(JSON.stringify(frame), before);
});

void test('on the shortest phone a rising cuff has its own line below the title and a wide stamp fills the centre', async (t) => {
  await initPhysics();
  const { finish, frame } = setup(t);
  const narrow = { ...phone, h: 471, top: 80, bottom: 426, y: 399 };
  const wide = { ...narrow, w: 568, h: 255, bottom: 224, y: 199 };
  const { award } = finish;
  for (const id of ids) {
    const world = isWildFoot(id) ? 'farm' : id;
    const guest = isWildFoot(id) ? id : undefined;
    const tick = (shot: typeof narrow) => {
      finish.draw(
        shot,
        world,
        { ...frame, time: frame.time + 0.414 },
        false,
        1,
        false,
        undefined,
        guest,
      );
      assert.ok(award.visible && award.alpha > 0.99, id);
      assert.ok(award.x - award.width / 2 >= 0, id);
      assert.ok(award.x + award.width / 2 <= shot.w, id);
      return bootPose(shot, 0.714, 0.3, 0.414, 1, false, id);
    };
    const raised = tick(narrow);
    const textEdge = award.y + award.height / 2 + award.width * 0.05;
    assert.ok(
      textEdge < narrow.y - raised.unit * (lowShoe(id) ? 1.12 : 1.32),
      id,
    );
    for (const x of [212, 284, 389]) {
      const heel = tick({ ...wide, x });
      assert.ok(heel.unit > 128, id);
      const space = Math.abs(award.x - x) - award.width / 2;
      assert.ok(space > heel.unit * 0.65, id);
    }
  }
});

void test('the sticky sole resists, the steel toe dips and the moon boot floats before the same final press', () => {
  function lift(id: Foot, since: number) {
    return -bootPose(phone, since + 0.3, 0.3, since, 1, false, id).offset;
  }
  assert.ok(lift('farm', 0.2) < lift('carnival', 0.2) * 0.2);
  assert.ok(lift('vault', 0.61) < lift('vault', 0.45) * 0.8);
  assert.ok(lift('moon', 0.61) > lift('vault', 0.61) * 1.4);
  const poses = new Set<string>();
  for (const id of ids) {
    const motion = [0.21, 0.285, 0.401, 0.463, 0.559, 0.633].map((t) =>
      Math.round(lift(id, t)),
    );
    poses.add(motion.join(','));
    for (const since of [0, 0.084, 0.84, 1.016])
      assert.ok(lift(id, since) === 0, id);
  }
  assert.equal(poses.size, ids.length);
});

void test('all accessory attachments get a visible cue, including before and after the toe snap', async (t) => {
  await initPhysics();
  const { pose } = setup(t);
  for (const id of ids) {
    const visible = new Set();
    for (let i = 0; i <= 48; i++) {
      const actors = pose(id, i / 60);
      for (const [key] of actors) visible.add(key);
    }
    for (const key of props[id])
      assert.ok(visible.has('sole-' + id + '-' + key), id + ' ' + key);
  }
});

void test('every reduced shoe is stationary and every Gentle foot stays clean', async (t) => {
  await initPhysics();
  const { pose, stage } = setup(t);
  for (const id of ids) {
    const still = pose(id, 0.006, false, true);
    assert.equal(stage.visible, false, id);
    assert.deepEqual(
      still.map(([key]) => key),
      ['stomp-' + id],
      id,
    );
    assert.deepEqual(pose(id, 0.578, false, true), still, id);
    assert.deepEqual(pose(id, 1, false, true), still, id);
    for (const age of [0.084, 0.375, 0.93]) {
      const actors = pose(id, age, true);
      for (const blood of red)
        assert.ok(!actors.some(([key]) => key === blood), id + ' ' + blood);
    }
  }
});

void test('the translucent prepass leaves all receipts alone and a missing guest always lands its home shoe', async (t) => {
  await initPhysics();
  const { finish, stage, frame, bank, pose } = setup(t);
  const show = frame.show ?? assert.fail('no cast');
  const { strike, ...receipt } = show.stomp ?? assert.fail('no placement');
  const early = {
    ...frame,
    time: receipt.at + 0.116,
    show: { ...show, stomp: receipt },
  };
  finish.draw(phone, 'afterlife', early, false, 1);
  const foot =
    stage.getChildByLabel('stomp-afterlife') ?? assert.fail('no ghost');
  assert.ok(foot.alpha < 0.55);
  assert.equal(finish.award.visible, false);
  assert.equal(supportedStomp(early), undefined);
  assert.ok(strike && strike.at > early.time);
  const live = bank['stomp-pigeon'] ?? assert.fail('no guest');
  delete bank['stomp-pigeon'];
  pose('pigeon', 0.3);
  assert.ok(stage.getChildByLabel('stomp-farm'));
  bank['stomp-pigeon'] = live;
  pose('pigeon', 0.3);
  assert.ok(stage.getChildByLabel('stomp-pigeon'));
  finish.draw(
    phone,
    'farm',
    { ...frame, time: frame.time + 0.49 },
    false,
    1,
    false,
    'pilot',
    'pigeon',
  );
  assert.ok(stage.getChildByLabel('stomp-farm'));
  assert.equal(finish.award.visible, false);
  assert.ok(sprites(finish.view).some((p) => p.texture.label === 'henSalute'));
});

void test('optional prints fit a single 40 KiB picture including props with no clipped region', async () => {
  for (const id of ids) {
    const file = 'public/arcade/stomp-' + id + '.webp';
    assert.ok((await stat(file)).size <= 40 * 1024, id);
    const { width, height } = await sharp(file).metadata();
    if (!isWildFoot(id)) {
      assert.deepEqual([width, height], [448, 448], id);
      continue;
    }
    const frames = guestSheets[`stomp-${id}`] ?? assert.fail(id);
    for (const [name, f] of Object.entries(frames)) {
      assert.ok(f.left + f.width <= width && f.top + f.height <= height, name);
      const ink = await sharp(file)
        .extract(f)
        .extractChannel(3)
        .raw()
        .toBuffer();
      assert.ok(ink.filter((a) => a > 110).length > 800, name);
    }
  }
});
