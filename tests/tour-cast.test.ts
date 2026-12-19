import assert from 'node:assert/strict';
import test from 'node:test';
import { Container, Sprite, Texture } from 'pixi.js';
import { SHOULDER } from '../lib/game/art/running-lane';
import { terrainGraphic } from '../lib/game/art/terrain';
import { GATE, boardingOrder, passGate } from '../lib/game/catalogue/crew';
import { crashLineup, stompCharge } from '../lib/game/catalogue/crash-show';
import { KITS, isKitWorld, type KitWorld } from '../lib/game/catalogue/kits';
import type { CrashFrame } from '../lib/game/catalogue/wreck';
import { WORLDS, type WorldId } from '../lib/game/content';
import { BossCam } from '../lib/game/crew/boss/cam';
import { BigFinish } from '../lib/game/crew/stomp';
import { wingPose, formation } from '../lib/game/crew/staging';
import { createGame } from '../lib/game/game-state';

const phone = {
  w: 390,
  h: 722,
  x: 182,
  y: 457,
  zoom: 0.62,
  top: 106,
  bottom: 690,
};
const worlds = WORLDS.map(({ id }) => id).filter(isKitWorld);

function road(id: KitWorld) {
  const belowSign = worlds.indexOf(id) >= 6;
  const g = terrainGraphic(id);
  const contact = new Set<number>();
  const decor = new Set<number>();
  const lines = [];
  try {
    const b = g.getLocalBounds();
    assert.deepEqual([b.minX, b.minY, b.maxX, b.maxY], [0, 0, 1024, 360], id);
    for (const mark of g.context.instructions) {
      if (mark.action === 'texture')
        assert.fail('Extra imported terrain texture');
      const color = mark.data.style.color;
      const { minX, maxX, minY, maxY } = mark.data.path.bounds;
      if (minY <= SHOULDER && maxY >= SHOULDER && maxX - minX === 1024)
        contact.add(color);
      if (minY > 62 && minY < 111) {
        decor.add(color);
        // Only the faint ground speckles can run under the 14px course sign.
        if (belowSign && mark.data.style.alpha > 0.2)
          assert.ok(
            minY >= SHOULDER + 65 + 10,
            id + ' obscures the refund sign',
          );
      }
      if (minX < 0.01 || maxX > 1023.99)
        assert.ok(minX === 0 && maxX === 1024, id + ' broken seam');
      lines.push([color, minX, maxX, minY, maxY]);
    }
    assert.ok(lines.length < 574, id + ' exceeds original farm detail budget');
    assert.ok(contact.size >= 2, id + ' misses the hoof line');
    assert.ok(decor.size >= 4, id + ' unpainted verge');
    return { lines, contact: [...contact], decor: [...decor] };
  } finally {
    g.destroy({ context: true });
  }
}

void test('each host gets a continuous running surface and a seeded verge under the hoof line', () => {
  const lanes = new Set<string>(),
    edges = new Set<string>();
  assert.equal(worlds.length, 12);
  for (const id of worlds) {
    const print = road(id);
    assert.deepEqual(road(id), print, id + ' shifts on retry');
    lanes.add(print.contact.join(','));
    edges.add(print.decor.join(','));
  }
  assert.equal(lanes.size, worlds.length);
  assert.equal(edges.size, worlds.length);
});

function ticket(id: WorldId) {
  return passGate(boardingOrder(id, 91), GATE.first, true, 0.5);
}

void test('every new host juggles the local cargo on flap and folds it away under reduced motion', () => {
  const offsets = new Set<number>();
  for (const id of worlds) {
    const kit = KITS[id];
    const s = createGame();
    s.world = id;
    s.phase = 'flight';
    s.crew = ticket(id);
    s.phaseTime = GATE.first + 0.6;
    s.flapPose = 0.23;
    const guest = (quiet: boolean) =>
      wingPose(
        phone,
        0,
        GATE.first,
        s.phaseTime,
        quiet,
        formation(phone, quiet, s),
      );
    const act = guest(false);
    assert.equal(act.prop, kit.cargo);
    assert.ok(
      act.propSize > 15 &&
        act.propX > 0 &&
        act.propY >= phone.top &&
        act.propY <= phone.bottom,
    );
    offsets.add(act.angle);
    assert.equal(guest(true).propSize, 0);
    assert.deepEqual(guest(false), act);
  }
  assert.equal(offsets.size, worlds.length);
});

function imageBank() {
  const keys = Object.entries(KITS).flatMap(([id, kit]) => [
    ...Object.values(kit),
    'stomp-' + id,
  ]);
  const bank = Object.fromEntries(
    [...keys, 'panicEgg'].map((key) => [
      key,
      new Texture({ source: Texture.WHITE.source, label: key }),
    ]),
  );
  return {
    bank,
    drop: () => {
      for (const texture of Object.values(bank)) texture.destroy(false);
    },
  };
}

function picture(view: Container): string[] {
  return view.children
    .filter((child) => child.visible)
    .flatMap((child) =>
      child instanceof Sprite ? [child.texture.label ?? ''] : picture(child),
    );
}

function wreck(id: KitWorld): CrashFrame {
  const kit = KITS[id];
  const body = {
    x: 2700,
    y: -95,
    angle: 0.32,
    w: 85,
    h: 85,
    tint: 0xffffff,
    alpha: 1,
    boss: false,
  };
  return {
    time: 2.3,
    focusX: 0,
    focusY: -55,
    bossHits: 1,
    havoc: 0,
    kicks: 0,
    abilityReady: false,
    abilityAge: 2,
    caption: '',
    flash: 0,
    synergy: '',
    bodies: [
      { ...body, id: 1, part: kit.boss, boss: true, w: 150, h: 150 },
      { ...body, id: 2, part: kit.guest, x: 60 },
      { ...body, id: 3, part: kit.cargo, x: 2650, y: -126 },
      { ...body, id: 4, part: kit.prop },
    ],
    show: {
      ...crashLineup(ticket(id)),
      lastCall: {
        at: 2,
        bodyId: 2,
        bossId: 1,
        friend: kit.guest,
        stampede: false,
      },
    },
  };
}

void test('the live cutaway shows only the boss and nearby luggage, even with an overloaded prop pool', (t) => {
  const { bank, drop } = imageBank();
  const tv = new BossCam(bank);
  t.after(() => {
    tv.view.destroy({ children: true });
    drop();
  });
  for (const id of worlds) {
    const kit = KITS[id];
    const frame = wreck(id);
    tv.draw(phone, frame, false);
    assert.equal(tv.view.visible, true);
    const early = picture(tv.view);
    const load = frame.bodies.find((body) => body.part === kit.cargo);
    if (!load) assert.fail('Missing cargo for ' + id);
    for (let i = 0; i < 12; i++)
      frame.bodies.unshift({ ...load, id: 10 + i, part: 'panicEgg' });
    tv.draw(phone, frame, true);
    const packed = picture(tv.view);
    assert.equal(packed.length, 9);
    assert.ok(packed.includes(kit.boss), 'Boss dropped from its own cutaway');
    assert.deepEqual(early, [kit.boss, kit.cargo]);
    const boss = frame.bodies.find((body) => body.boss);
    if (!boss) assert.fail('Missing boss for ' + id);
    frame.bodies = [
      boss,
      { ...load, x: boss.x + 421 },
      { ...load, id: 88, y: boss.y - 361 },
    ];
    tv.draw(phone, frame, false);
    assert.deepEqual(
      picture(tv.view),
      [kit.boss],
      'Stale cargo in the cutaway',
    );
    tv.draw(phone, { ...frame, time: 4 }, true);
    assert.equal(tv.view.visible, false);
    tv.draw(phone, { ...frame, time: 2.76 }, false);
    assert.equal(tv.view.visible, true, 'Old call still rolling');
    if (!frame.show) assert.fail('Missing call for ' + id);
    frame.show.bank = { state: 'live', turn: 1, pot: 1250 };
    tv.draw(phone, { ...frame, time: 2.42 }, false);
    assert.equal(tv.view.visible, true, 'Luggage still in flight');
    tv.draw(phone, { ...frame, time: 2.76 }, false);
    assert.equal(tv.view.visible, false, 'Stale TV during next approach');
  }
});

void test('every cartoon boot has a distinct impact call and lands at the measured sole', (t) => {
  const { bank, drop } = imageBank();
  const finale = new BigFinish(bank);
  t.after(() => {
    finale.view.destroy({ children: true });
    drop();
  });
  Object.defineProperties(finale.award, {
    width: { get: () => 218 },
    height: { get: () => 43 },
  });
  const calls = new Set<string>();
  for (const id of worlds) {
    const frame = wreck(id);
    const strike = { at: 2.3, points: 200, x: 65, y: -23, energy: 0.84 };
    if (!frame.show) assert.fail('Missing crash lineup');
    frame.show.stomp = {
      at: 2,
      x: 25,
      y: -125,
      bodyId: 2,
      charge: stompCharge(frame),
      strike,
    };
    finale.draw(phone, id, frame, true, 0.35);
    const boot = finale.view.children.find((child) => child instanceof Sprite);
    if (!(boot instanceof Sprite)) assert.fail('No boot');
    assert.equal(boot.texture, bank['stomp-' + id]);
    assert.equal(boot.anchor.y, 31 / 32);
    assert.equal(boot.y, phone.y + phone.zoom * (strike.y - frame.focusY));
    const call = finale.award.text;
    if (id === 'chapel') assert.equal(call, 'I DO! +200');
    else assert.match(call, /^[A-Z]+! \+200$/);
    calls.add(call);
    frame.time = 4;
    finale.draw(phone, id, frame, true, 0.35);
    assert.equal(finale.view.visible, false);
  }
  assert.equal(calls.size, worlds.length);
});

void test('a near hit leaves the flying player visible directly above the boss', (t) => {
  const { bank, drop } = imageBank();
  const cam = new BossCam(bank);
  t.after(() => {
    cam.view.destroy({ children: true });
    cam.stamp.destroy({ context: true });
    drop();
  });
  const shot = {
    ...phone,
    w: 320,
    x: 129,
    y: 276,
    zoom: 0.54,
    wager: { left: 13, right: 307, top: 108, bottom: 199 },
  };
  const frame = wreck('clock');
  const boss = frame.bodies.find((b) => b.boss);
  if (!boss) assert.fail('Missing boss');
  frame.bossHit = { at: 2.2, id: boss.id, hits: 1 };
  boss.y = frame.focusY + boss.h * 0.46 + 10;
  for (const dx of [-8, 8]) {
    boss.x = frame.focusX + dx;
    cam.draw(shot, frame, false, 'clock', false, 8);
    assert.equal(cam.view.visible, false);
    assert.equal(cam.stamp.visible, true);
    const box = cam.stamp.getBounds();
    const gap = dx < 0 ? shot.x - box.maxX : box.minX - shot.x;
    assert.ok(
      gap > 22,
      'The contact covers the controlled body by ' + (22 - gap) + 'px',
    );
    const edge = { ...shot, x: dx < 0 ? 59 : 261 };
    cam.draw(edge, frame, true, 'clock', false, 8);
    const tight = cam.stamp.getBounds();
    assert.ok(
      tight.maxX < edge.x - 30 || tight.minX > edge.x + 30,
      'An edge crossing must not pin a seal to the face',
    );
  }
  const high = { ...shot, w: 1248, x: 621, zoom: 0.32 };
  boss.x = frame.focusX - 900;
  boss.y = frame.focusY + 710;
  cam.draw(high, frame, false, 'clock', false, 8);
  const top = high.y + (boss.y - frame.focusY - boss.h * 0.5) * high.zoom;
  assert.ok(cam.stamp.getBounds().maxY <= top + 3, 'Seal covers boss face');
});
