import { Passenger } from '../lib/game/art/spine/passenger';
import { paradeRig } from './support/parade';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sprite, Text } from 'pixi.js';
import { boardingOrder, passGate, untilGate } from '../lib/game/catalogue/crew';
import {
  awardLane,
  formation,
  wingPose,
  type ArcadeShot,
} from '../lib/game/crew/staging';
import { Parade } from '../lib/game/crew/parade';
import { createGame, type GameState } from '../lib/game/game-state';
import { placeCloud } from '../lib/game/weather/framing';
import guests from '../lib/game/art/crew-frames.json';
import cargo from '../lib/game/art/cargo-frames.json';

// Camera in logical canvas pixels after the ground and action buttons are laid out.
const phone = {
  w: 390,
  h: 727,
  top: 133,
  bottom: 719,
  x: 181,
  y: 417,
  zoom: 0.629,
  subjectZoom: 0.804,
};
const short = {
  w: 667,
  h: 310,
  top: 80,
  bottom: 302,
  x: 297,
  y: 149,
  zoom: 0.393,
  subjectZoom: 0.715,
};
const wide = {
  w: 1280,
  h: 615,
  top: 116,
  bottom: 607,
  x: 571,
  y: 274,
  zoom: 0.911,
  subjectZoom: 1.7,
};

function riders(count: number, time: number) {
  let crew = boardingOrder('farm', 31);
  for (let n = 0; n < count; n++)
    crew = passGate(crew, untilGate(n, 0), true, 0.5);
  const s = createGame();
  s.phase = 'flight';
  s.crew = crew;
  s.phaseTime = time;
  s.time = time + 5;
  s.y = -320;
  return s;
}

function pose(view: ArcadeShot, s: GameState, i = 0, reduced = false) {
  const ticket = s.crew?.team[i];
  if (!ticket) assert.fail('No passenger ' + i);
  return wingPose(
    view,
    i,
    ticket.at,
    s.phaseTime,
    reduced,
    formation(view, reduced, s),
  );
}

function company(view: ArcadeShot, s: GameState, minSize: number) {
  const crew = s.crew;
  if (!crew) assert.fail('Flight needs a passenger ledger');
  const cast = crew.team.map((_, i) => pose(view, s, i));
  for (const [i, p] of cast.entries()) {
    const tag = [view.w, s.phaseTime, i].join(' ');
    const horse = view.x - 76 * (view.subjectZoom ?? view.zoom);
    assert.ok(p.size >= minSize, tag + ' shrank to ' + p.size);
    assert.ok(
      p.x - p.size * 0.42 >= 0 && p.x + p.size * 0.4 < horse,
      tag + ' clipped or covered by horse',
    );
    assert.ok(
      p.y - p.size * 0.41 >= view.top && p.y + p.size * 0.41 <= view.bottom,
      tag + ' behind a label',
    );
    for (const other of cast.slice(0, i)) {
      const distance = Math.hypot(other.x - p.x, other.y - p.y);
      assert.ok(
        distance > Math.min(p.size, other.size) * 0.7,
        tag + ' hides a seat',
      );
    }
  }
}

void test('a solo pickup, pair and fresh stampede stay readable through the actual phone and desktop roll', () => {
  for (const [count, time] of [
    [1, 2.23],
    [2, 3.3],
    [3, 4.5],
    [3, 5.6],
  ] as const) {
    const s = riders(count, time);
    s.flipActive = time > 4;
    s.flipProgress = time === 4.5 ? 0.67 : 0.16;
    s.flapPose = time === 4.5 ? 0.18 : 0;
    assert.equal(s.crew?.team.length, count);
    company(phone, s, 54);
    company(short, s, 57);
    company(wide, s, 100);
  }
});

void test('passengers duck under the inspector instead of covering his eyes at the first gate', () => {
  for (const view of [phone, short, wide]) {
    const s = riders(1, 2.22);
    s.weather = { since: 0, soaked: s.time - 0.5 };
    const cloud = placeCloud(view.w, view.h, view.top, s.time, 1);
    const bird = pose(view, s);
    assert.ok(
      bird.y - bird.size * 0.4 > cloud.y + cloud.height * 0.46,
      view.w + ' covered the cloud',
    );
  }
});

void test('the second catch clears the retreating cloud on the recorded clock', () => {
  const s = riders(2, 2.967);
  s.sceneTime = s.time;
  s.weather = { since: 0, soaked: s.sceneTime - 1.25 };
  s.flipActive = true;
  s.flipProgress = 0.71;
  s.flapPose = 0.15;
  const cow = pose(wide, s, 1);
  // At this instant the retreating Inspector's painted lower edge is row 232.
  assert.ok(cow.y - cow.height * 0.43 > 232, 'cow overlaps the inspector');
  s.time += 10;
  assert.deepEqual(pose(wide, s, 1), cow);
});

void test('all six seats clear the frame edges during a 15 Hz chorus and settle to a still reduced-motion arrangement', () => {
  for (const view of [phone, short, wide]) {
    const s = riders(6, 9.5);
    const still = pose(view, s, 5, true);
    for (let frame = 0; frame < 19; frame++) {
      s.phaseTime = 9.5 + frame / 15;
      s.flipActive = frame < 13;
      s.flipProgress = frame / 13;
      s.flapPose = Math.max(0, 0.45 - frame / 15);
      if (s.crew) s.crew = { ...s.crew, honkAt: 9.85 };
      company(view, s, 47);
      assert.deepEqual(pose(view, s, 5, true), still);
    }
  }
});

void test('roll, flap, honk and stampede drive distinct physical beats even when the same replay frame is sampled twice', () => {
  const s = riders(3, 5.1);
  const coast = pose(wide, s);
  s.flipActive = true;
  s.flipProgress = 0.42;
  const turn = pose(wide, s);
  assert.ok(Math.cos(turn.angle - coast.angle) < -0.45);
  s.flipActive = false;
  s.flapPose = 0.31;
  const flap = pose(wide, s);
  assert.ok(flap.y < coast.y - 9);
  s.flapPose = 0;
  if (!s.crew) assert.fail('Missing crew');
  s.crew = { ...s.crew, honkAt: s.phaseTime - 0.11 };
  const horn = pose(wide, s);
  assert.ok(horn.width > coast.width * 1.11);
  assert.ok(horn.height < coast.height * 0.95);
  const fresh = riders(3, 4.68);
  const stampede = pose(wide, fresh);
  assert.ok(stampede.propSize > 20);
  assert.deepEqual(pose(wide, s), horn);
});

void test('juggling cannot swap sides when the camera shifts by one pixel', () => {
  const s = riders(1, 2.12);
  s.flapPose = 0.27;
  let last = pose({ ...short, y: short.top }, s);
  for (let y = short.top + 1; y <= short.bottom; y++) {
    const next = pose({ ...short, y }, s);
    const shift = Math.abs(next.propY - last.propY);
    assert.ok(shift < 2, 'luggage moved ' + shift + ' pixels at y=' + y);
    last = next;
  }
});

void test('the pig and moon cow cannot juggle into the same pocket on a narrow stampede', () => {
  const s = riders(3, 4.7);
  const pig = pose(phone, s, 2);
  const cow = pose(phone, s, 1);
  const gap = Math.hypot(pig.propX - cow.propX, pig.propY - cow.propY);
  assert.ok(
    gap > (pig.propSize + cow.propSize) * 0.42,
    'cargo overlaps by ' + (pig.propSize - gap),
  );
});

void test('the points caption leaves both the passengers and the incoming corridor clear', () => {
  for (const view of [phone, short, wide]) {
    const s = riders(3, 4.5);
    const lane = awardLane(view);
    const start = lane.x - lane.width / 2;
    assert.ok(start > formation(view, false, s).right + 4);
    assert.ok(lane.x + lane.width / 2 < view.w * 0.85);
    if (view.w > view.h) assert.ok(lane.width < view.w * 0.35);
  }
});

void test('a last-instant phone duet keeps the live gate readable and fits even wide reward lettering', (t) => {
  // Give Pixi's text layout a deliberately wide font in this isolated Node process.
  class Metrics {
    measureText(text: string) {
      return {
        width: text.length * 25,
        actualBoundingBoxAscent: 27,
        actualBoundingBoxDescent: 8,
      };
    }
  }
  const globals = {
    document: globalThis.document,
    CanvasRenderingContext2D: globalThis.CanvasRenderingContext2D,
  };
  t.after(() => {
    Object.assign(globalThis, globals);
  });
  Object.assign(globalThis, {
    document: { createElement: () => ({ getContext: () => new Metrics() }) },
    CanvasRenderingContext2D: Metrics,
  });
  const parade = new Parade({});
  t.after(() => {
    parade.wake.destroy({ children: true });
    parade.front.destroy({ children: true });
  });
  const labels = (shot: ArcadeShot, s: GameState) => {
    parade.draw(shot, s, false, 1);
    return parade.front.children.filter(
      (p): p is Text => p instanceof Text && p.visible,
    );
  };
  const s = riders(3, 5.833);
  s.flipActive = true;
  s.flipProgress = 0.43;
  s.flaps = 0;
  if (!s.crew) assert.fail('No passengers');
  s.crew = { ...s.crew, honkAt: 5.767 };
  const active = labels({ ...phone, y: 574 }, s);
  assert.deepEqual(
    active.map((p) => p.text),
    ['GOT IT!'],
  );
  const free = labels(short, { ...s, y: -1, vy: 900 });
  assert.deepEqual(
    free.map((p) => p.text),
    ['HONK!'],
  );
  const low = { ...s, contentVersion: 11, maxHeight: 40, y: -1, vy: 900 };
  const [grounded] = labels(short, low);
  assert.equal(grounded?.alpha, 0, 'nothing is left to read at touchdown');
  const { x, y } = short;
  const honk = (dx: number, dy: number) => {
    const at = { left: x + dx - 30, right: x + dx + 30 };
    const face = { ...at, top: y + dy - 30, bottom: y + dy + 30 };
    const [word] = labels({ ...short, face }, { ...s, y: -1, vy: 900 });
    if (word?.text !== 'HONK!') assert.fail('She has lost her voice');
    assert.equal(word.alpha, 1, 'solid again on the next flight');
    return { x: word.x - x, y: word.y - y };
  };
  assert.ok(honk(60, 0).x > 100, 'out of the muzzle');
  assert.ok(honk(-60, 0).x < -100, 'and backwards in the middle of a roll');
  assert.ok(honk(0, -30).y < -35, 'and up, as far as the HUD');
  const stampede = labels(short, riders(3, 4.5));
  assert.deepEqual(
    stampede.map((p) => p.text),
    ['STAMPEDE! +1380'],
  );
  assert.ok(stampede.every((p) => p.width < short.w * 0.35));
});

void test('stunt props borrow the prepared delivery art, rewind without history and retire on a quiet frame', () => {
  const rig = paradeRig([...Object.keys(guests), ...Object.keys(cargo)], 256);
  const { parade } = rig;
  const frame = riders(2, 3.71);
  frame.flapPose = 0.27;
  frame.y = -1;
  frame.vy = 100;
  const draw = (s: GameState, reduced = false, density = 1) => {
    parade.draw(short, s, reduced, density);
    return parade.wake.children.flatMap((child) => {
      if (
        !child.visible ||
        !(child instanceof Sprite || child instanceof Passenger)
      )
        return [];
      return [
        {
          key: child.texture.label,
          x: child.x,
          y: child.y,
          angle: child.rotation,
        },
      ];
    });
  };
  try {
    const act = draw(frame);
    assert.ok(act.some((p) => p.key === 'panicEgg'));
    assert.equal(draw(frame, true).length, 2);
    assert.equal(draw(frame, false, 0.35).length, 2);
    assert.equal(draw({ ...frame, flapPose: 0 }).length, 2);
    assert.deepEqual(draw(frame), act);
  } finally {
    rig.close();
  }
});

void test('rewinding a stampede to first contact leaves only the arriving passenger behind the pony', (t) => {
  const { parade, close } = paradeRig(Object.keys(guests), 256);
  t.after(close);
  const { bubble, wake, front } = parade;
  const draw = (count: number, time: number, contentVersion = 10) => {
    const s = {
      ...riders(count, time),
      launched: true,
      reactive: true,
      contentVersion,
    };
    parade.draw({ ...phone, live: true }, s, false, 1);
    return wake.children.filter((p) => p.visible && p !== bubble).length;
  };
  const stampede = untilGate(2, 0);
  assert.ok(draw(3, stampede) >= 3);
  const burst = wake.getChildByLabel('star-pop');
  assert.ok(burst?.visible, 'stampede bursts must sit behind the pony');
  assert.equal(burst.children.filter((s) => s.visible).length, 18);
  const first = burst.children[0];
  if (!first) assert.fail('Missing star');
  const launch = first.x;
  assert.ok(launch > 30, 'burst should emerge immediately around the saddle');
  draw(3, stampede + 0.15);
  assert.ok(first.x > launch, 'stars still need room to fly');
  parade.reset();
  assert.equal(draw(0, 1.21), 0);
  assert.equal(burst.visible, false);
  assert.equal(wake.visible, true);
  assert.equal(bubble.parent, wake);
  draw(0, 1.21, 9);
  assert.equal(bubble.parent, front);
  assert.equal(wake.visible, false);
});
