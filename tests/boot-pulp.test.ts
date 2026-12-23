import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Container, Sprite, Texture } from 'pixi.js';
import { BoundSkin } from '../lib/game/art/spine/skin';
import { BigFinish } from '../lib/game/crew/stomp';
import type { BootClue } from '../lib/game/acts/casting';
import { stompCharge } from '../lib/game/catalogue/crash-show';
import { plate } from './support/scorecard';
import { initPhysics } from '../lib/game/crash';
import { STEP } from '../lib/game/simulation';
import { drop } from './support/landing';

const phone = {
  x: 143,
  y: 516,
  w: 320,
  h: 568,
  top: 74,
  bottom: 529,
  zoom: 0.74,
};
const keys = [
  'stomp-farm',
  'bloodCrown',
  'clot',
  'bloodshot',
  'angrySteak',
  'splinter',
  'skidmark',
  'sausage',
];
function paint(view: Container): (Sprite | BoundSkin)[] {
  return view.children
    .filter((p) => p.visible)
    .flatMap((p) =>
      p instanceof Sprite || p instanceof BoundSkin ? [p] : paint(p),
    );
}

function shoe(t: TestContext, keys: string[]) {
  const bank = Object.fromEntries(
    keys.map((key) => [
      key,
      new Texture({ source: Texture.WHITE.source, label: key }),
    ]),
  );
  const finish = new BigFinish(bank);
  t.after(() => {
    finish.view.destroy({ children: true });
    for (const v of Object.values(bank)) v.destroy(false);
  });
  return finish;
}

void test('blood pushes out in front of the supported shoe, stretches to the sole and snaps off on the way up', async (t) => {
  await initPhysics();
  const { wreck: w } = drop({ version: 10, catches: 0 });
  t.after(() => w.dispose());
  const finish = shoe(t, keys);
  Object.defineProperties(finish.award, {
    width: { get: () => 198 },
    height: { get: () => 45 },
  });
  for (let i = 0; i < 3200 && !w.snapshot().show?.stomp?.strike; i++)
    w.step(STEP);
  const rig = w.snapshot();
  const strike = rig.show?.stomp?.strike;
  if (!strike) assert.fail('Missing supported stomp');
  function draw(dt: number, gentle = false, reduced = false) {
    const f = { ...rig, time: rig.time + dt };
    finish.draw(phone, 'farm', f, reduced, 0.34, gentle);
    const actors = paint(finish.view);
    const boot = actors.findIndex((p) => p.texture.label === 'stomp-farm');
    assert.ok(boot >= 0);
    return actors.slice(boot + 1).map((p) => ({
      part: p.texture.label,
      x: p.x,
      y: p.y,
      w: p.width,
      h: p.height,
    }));
  }
  const initial = draw(0);
  const plume = initial.find((p) => p.part === 'bloodCrown');
  assert.ok(plume && plume.w > phone.w * 0.69 && plume.h > 48);
  assert.ok(initial.some((p) => p.part === 'splinter' && p.w > 21));
  const hit = draw(0.084);
  const spread = hit.find((p) => p.part === 'bloodCrown');
  if (!spread) assert.fail('No splash in front of boot');
  const x = phone.x + (strike.x - rig.focusX) * phone.zoom,
    y = phone.y + (strike.y - rig.focusY) * phone.zoom;
  assert.ok(
    spread.w > 138 &&
      Math.abs(spread.x - x) < 4 &&
      Math.abs(spread.y + spread.h * 0.32 - y) < 14,
  );
  const lift = draw(0.29);
  assert.ok(lift.some((p) => p.part === 'clot' && p.y < y - 26));
  assert.ok(
    lift.some((p) => p.h > 42 && p.w < 22),
    'There should be sinews sticking between the sole and ground',
  );
  assert.ok(lift.length <= 29);
  assert.equal(
    draw(0.6).some((p) => p.h > 42 && p.w < 22),
    false,
  );
  const press = draw(0.89);
  assert.ok(
    press.some((p) => p.part === 'bloodCrown'),
    'Final toe twist left no spray',
  );
  assert.ok(press.length < hit.length);
  assert.deepEqual(draw(0.29, true), []);
  assert.deepEqual(draw(0.29, false, true), []);
  assert.deepEqual(draw(0.084), hit, 'revisiting the same strike');
  delete rig.carnage;
  assert.deepEqual(draw(0.084), [], 'no ghost blood after changing runs');
});

void test('the hatch plays in the rebound, holds for reduced motion and can be scrubbed before the hit', (t) => {
  const cels = [
    'bloodyQuill',
    'clawSwitch',
    'yolkEye',
    'henPeek',
    'henPilot',
    'henSalute',
    'wings',
  ];
  const finish = shoe(t, ['stomp-farm', ...cels]);
  const { game, show } = plate(2, true, 10);
  const rig = game.wreck!;
  const receipt = {
    at: 14,
    bodyId: 1,
    x: 0,
    y: 0,
    charge: stompCharge({ focusY: 0 }),
  };
  const strike = { at: 15, x: 0, y: 0, energy: 0.8, points: 0 };
  function pose(
    age: number,
    clue: BootClue = 'pilot',
    gentle = false,
    reduced = false,
  ) {
    show.stomp = age >= 0 ? { ...receipt, strike } : receipt;
    finish.draw(
      phone,
      'farm',
      { ...rig, time: 15 + age },
      reduced,
      0.34,
      gentle,
      clue,
    );
    assert.equal(finish.award.visible, false);
    return paint(finish.view)
      .filter((v) => v.texture.label && cels.includes(v.texture.label))
      .map((v) => ({
        cel: v.texture.label,
        x: v.x,
        y: v.y,
        angle: v.rotation,
      }));
  }
  assert.deepEqual(pose(-0.02), []);
  assert.equal(pose(0.1).at(-1)?.cel, 'henPeek');
  assert.equal(pose(0.23).at(-1)?.cel, 'henPilot');
  const salute = pose(0.45);
  assert.equal(salute.at(-1)?.cel, 'henSalute');
  assert.deepEqual(
    pose(0.18, 'quill').map((v) => v.cel),
    ['bloodyQuill'],
  );
  assert.deepEqual(
    pose(0.18, 'cluck', true).map((v) => v.cel),
    ['wings', 'wings', 'wings'],
  );
  assert.equal(pose(0.23, 'trigger')[0]?.cel, 'clawSwitch');
  assert.equal(pose(0.23, 'egg')[0]?.cel, 'yolkEye');
  assert.equal(pose(0.75, 'pilot', true).at(-1)?.cel, 'henPilot');
  assert.equal(pose(0.75, 'pilot', true, true).at(-1)?.cel, 'henPilot');
  const hold = pose(0.09, 'pilot', false, true);
  assert.deepEqual(hold, pose(0.62, 'pilot', false, true));
  assert.deepEqual(
    hold.map((v) => v.cel),
    ['henSalute'],
  );
  assert.deepEqual(pose(-0.02), []);
  assert.deepEqual(pose(0.45), salute);
});
