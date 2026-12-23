import { Texture } from 'pixi.js';
import { PlayersOnAir } from '../lib/game/weather/opening/actors';
import { gallopToStar } from './support/takeoff';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  casting,
  eventCast,
  Repertoire,
  type Playbill,
} from '../lib/game/acts/casting';
import {
  isMatinee,
  matinees,
  originalActs,
  openingRule,
} from '../lib/game/acts/openings';
import { deliveryAt } from '../lib/game/acts/delivery';
import { levelAudio } from '../lib/game/catalogue/audio-assets';
import { random } from '../lib/game/content';
import { newRun } from '../lib/game/run';
import { STEP, TRACK } from '../lib/game/game-state';
import {
  act,
  createGame,
  jumpTarget,
  startGame,
  stepGame,
  type GameState,
} from '../lib/game/simulation';
import { matineeCue, matineeFrame } from '../lib/game/weather/opening/cue';

const lineup = new Set([...matinees, ...originalActs]);

void test('the twenty new performances and five originals each get one opening per tour rotation', () => {
  assert.equal(lineup.size, 25);
  for (let seed = 0; seed < 128; seed++) {
    const ticket = Math.imul(seed, 0x73485e21) >>> 0;
    for (const offset of [0, 25, 50]) {
      const nights = Array.from({ length: 25 }, (_, i) =>
        casting(ticket, offset + i, 11),
      );
      assert.deepEqual(new Set(nights.map((b) => b.opening)), lineup);
      for (const [i, bill] of nights.entries()) {
        const old = casting(ticket, offset + i);
        for (const v of [7, 8, 9, 10])
          assert.deepEqual(casting(ticket, offset + i, v), old);
        assert.equal(openingRule(bill), old.opening);
        assert.equal(bill.apex, old.apex);
        assert.equal(bill.finale, old.finale);
        assert.equal(deliveryAt(bill), deliveryAt(old));
        assert.equal(isMatinee(bill.opening), !!bill.stunt);
      }
    }
  }
});

void test('Quick starts get fresh openings and delivery timing with exactly the same bill on a shared challenge', () => {
  const rng = random(181);
  const history = new Repertoire();
  const recent: Playbill[] = [];
  let since = 0;
  const seen = new Set();
  for (let i = 0; i < 1800; i++) {
    const seed = history.pick(Math.floor(rng() * 0xffffffff), 11);
    const run = newRun('quick', seed);
    const bill = history.book(run);
    assert.deepEqual(bill, eventCast(run));
    assert.deepEqual(bill, history.book({ ...run, target: 470 }));
    assert.equal(
      recent.slice(0, 19).some((b) => b.opening === bill.opening),
      false,
      i + ' ' + bill.opening,
    );
    assert.equal(
      recent
        .slice(0, 2)
        .some((b) => b.apex === bill.apex || b.finale === bill.finale),
      false,
    );
    since = deliveryAt(bill) ? 0 : since + 1;
    assert.ok(since < (i < 2 ? 2 : 4));
    history.played(bill);
    recent.unshift(bill);
    seen.add(bill.opening);
  }
  assert.deepEqual(seen, lineup);
});

void test('misses, fixed-seed restarts and personal mode switches share one history, cancelled loads do not reserve a turn', () => {
  const history = new Repertoire();
  const recent: Playbill[] = [];
  const daily = newRun('daily', undefined, false, '2026-12-19');
  const tour = newRun('tour', 115);
  const quick = newRun('quick', 263);
  for (let i = 0; i < 520; i++) {
    const request = i < 90 ? tour : [tour, daily, quick][i % 3]!;
    const run = { ...request, attempt: i < 90 ? 0 : i % 7 };
    const before = eventCast(run);
    const live = history.book(run);
    assert.deepEqual(history.book(run), live);
    assert.equal(openingRule(live), openingRule(before));
    assert.equal(deliveryAt(live), deliveryAt(before));
    assert.equal(
      recent.slice(0, 19).some((x) => x.opening === live.opening),
      false,
    );
    history.played(live);
    recent.unshift(live);
    assert.deepEqual(history.book({ ...run, target: 76 }), before);
    for (const v of [7, 8, 9, 10]) {
      const saved = { ...run, contentVersion: v };
      assert.deepEqual(history.book(saved), eventCast(saved));
    }
  }
});

function steer(s: GameState, tick: number, miss: boolean) {
  if (s.phase === 'runup') {
    if (tick % 21 === 0) act(s, 'primary');
    if (!miss && s.x >= jumpTarget(s).center) act(s, 'secondary');
  }
  if (s.phase !== 'flight') return;
  const t = s.phaseTime;
  if (t > 0.33 && t < 0.34) act(s, 'primary');
  if (t > 0.82 && t < 0.83) act(s, 'secondary');
}

function rehearse(bill: Playbill, miss = false) {
  const s = createGame();
  startGame(s);
  s.contentVersion = 11;
  s.reactive = true;
  s.seed = 1026;
  s.bill = bill;
  for (let i = 0; i < 1740; i++) {
    steer(s, i, miss);
    stepGame(s);
    if (s.phase === 'flight' && s.phaseTime > 2.3) break;
    if (s.failed && s.phaseTime > 0.29) break;
  }
  return s;
}

function result(s: GameState) {
  const { x, y, vx, vy, quality, style, crew, flaps } = s;
  return { x, y, vx, vy, quality, style, crew, flaps };
}

void test('every animation leaves the real jump, roll, wing bonus and launch velocity untouched', () => {
  const sounds = new Set<string>();
  for (const rule of originalActs) {
    const cast = { apex: 'shoal', finale: 'carriage' } as const;
    const classic = rehearse({ ...cast, opening: rule });
    assert.equal(classic.phase, 'flight');
    assert.equal(classic.crew?.last?.perfect, true);
    for (const opening of matinees) {
      const bill = { ...cast, opening, stunt: rule };
      const live = rehearse(bill);
      assert.deepEqual(result(live), result(classic), rule + ' ' + opening);
      assert.equal(live.weather, undefined);
      const warm = levelAudio(
        'farm',
        false,
        { mode: 'quick', equipment: [] },
        bill,
      );
      const notes = live.events.filter(
        (e) => e.kind === 'weather' && !e.sound?.startsWith('foley-'),
      );
      assert.equal(notes.length, 1);
      const sound = notes[0]?.sound;
      assert.ok(
        sound && warm.some((id) => id === sound),
        opening + ' has no warmed take',
      );
      sounds.add(sound);
    }
  }
  assert.equal(sounds.size, 20);
});

void test('a bad jump jams the prop and plays one flub, then clears it', () => {
  for (const opening of matinees) {
    const missed = rehearse(
      { opening, stunt: 'solar', apex: 'shoal', finale: 'carriage' },
      true,
    );
    assert.equal(missed.failed, true);
    assert.deepEqual(
      missed.events.filter((e) => e.kind === 'weather').map((e) => e.sound),
      ['foley-flub'],
    );
    const reaction = matineeCue(missed, missed.time, false);
    assert.ok(
      reaction && reaction.missed && reaction.droop > 0 && reaction.open < 0.32,
    );
    missed.phaseTime = 0.78;
    assert.equal(matineeCue(missed, missed.time, false), undefined);
  }
});

function waitForGo() {
  const s = createGame();
  startGame(s);
  s.reactive = true;
  s.firstRun = 'waiting';
  s.bill = casting(1026, 0, 11);
  for (let i = 0; i < 400; i++) stepGame(s);
  assert.equal(s.phase, 'runup');
  assert.equal(s.firstRun, 'waiting');
  return s;
}

void test('a delayed GO keeps the same stage clock through contact or a miss', () => {
  for (const miss of [false, true]) {
    const s = waitForGo();
    let last: ReturnType<typeof matineeCue>;
    for (let i = 0; i < 1100; i++) {
      steer(s, i, miss);
      stepGame(s);
      const cue = matineeCue(s, s.time, false)!;
      if (last) {
        assert.ok(Math.abs(cue.t - last.t - STEP) < 1e-9);
        assert.ok(Math.abs(cue.press - last.press) < 0.05);
      }
      last = cue;
      if (s.phase === 'compression' || s.phase === 'landing') break;
    }
    assert.equal(s.phase, miss ? 'landing' : 'compression');
    const pose = matineeCue(s, s.time, false);
    s.paused = true;
    stepGame(s);
    assert.deepEqual(matineeCue(s, s.time, false), pose);
  }
});

void test('jumping straight from GO lets the set fade in over the early hop', () => {
  for (const key of ['secondary', 'special'] as const) {
    const s = waitForGo();
    act(s, key);
    stepGame(s);
    assert.equal(s.phase, 'approach');
    assert.ok(matineeCue(s, s.time, false)!.fade < 0.01);
    for (let i = 0; i < 26; i++) stepGame(s);
    const rise = matineeCue(s, s.time, true)!;
    assert.ok(rise.fade > 0.2 && rise.fade < 0.7);
    assert.equal(rise.rise, 0);
    act(s, 'primary');
    const rescued = matineeCue(s, s.time, false)!;
    assert.ok(Math.abs(rescued.fade - rise.fade) < 1e-12);
  }
});

void test('on phones the set clears the running pony and yields to the launch lettering', () => {
  const s = waitForGo();
  act(s, 'primary');
  for (let i = 0; i < 180; i++) stepGame(s);
  const run = matineeCue(s, s.time, false)!;
  const still = matineeCue(s, s.time, true)!;
  gallopToStar(s);
  act(s, 'secondary');
  for (let i = 0; i < 300; i++) {
    if (s.phase === 'flight' && s.phaseTime >= 0.32) break;
    stepGame(s);
  }
  assert.equal(s.phase, 'flight');
  const launch = matineeCue(s, s.time, false)!;
  const quiet = matineeCue(s, s.time, true)!;
  for (const [w, h] of [
    [320, 489],
    [412, 742],
    [568, 261],
    [839, 344],
  ] as const) {
    const view = { w, h, hudInset: 80, reduced: false };
    const onTrack = matineeFrame(view, run, 1);
    const airborne = matineeFrame(view, launch, 1);
    if (w > h) {
      // Left of the galloping face and then between the tooth and SPROING.
      assert.ok(onTrack.x + onTrack.size * 0.45 < w * 0.29);
      assert.ok(airborne.x > 110 && airborne.x < 165);
    } else {
      assert.ok(airborne.x - airborne.size * 0.5 > 0);
      assert.ok(airborne.x + airborne.size * 0.5 < w * 0.5);
      assert.ok(airborne.y + airborne.size * 0.3 < h * 0.4);
    }
    assert.deepEqual(
      matineeFrame(view, still, 1),
      matineeFrame(view, quiet, 1),
    );
  }
});

void test('the stage stays off the first instruction and title, winds from sprint and press, and has a still reduced pose', () => {
  const s = createGame();
  assert.equal(matineeCue(s, 6, false), undefined);
  startGame(s);
  assert.equal(matineeCue(s, 6, false), undefined);
  s.phase = 'runup';
  s.phaseTime = 1;
  s.firstRun = 'waiting';
  assert.equal(matineeCue(s, 6, false), undefined);
  delete s.firstRun;
  const slow = matineeCue(s, 6, false)!;
  s.speed = 350;
  s.x = 930;
  assert.ok(matineeCue(s, 6, false)!.press > slow.press);
  s.phase = 'compression';
  s.phaseTime = TRACK.compressionTime * 0.5;
  assert.ok(matineeCue(s, 6, false)!.press > 0.81);
  s.phase = 'flight';
  s.phaseTime = 0.2;
  s.quality = 1;
  const high = matineeCue(s, 6, false)!;
  const still = matineeCue(s, 6, true)!;
  assert.ok(high.hit > 0.9);
  assert.equal(still.hit, 0);
  assert.equal(still.open, 1);
  assert.deepEqual(still, matineeCue(s, 52, true));
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [740, 360],
    [1280, 720],
  ] as const) {
    const phone = { w, h, hudInset: 78, reduced: false };
    const frame = matineeFrame(phone, high, 1);
    assert.ok(frame.x - frame.size * 0.46 >= 0);
    assert.ok(frame.y + frame.size * 0.46 < h * 0.71);
    assert.ok(matineeFrame(phone, high, 0.35).size < frame.size);
  }
  s.phaseTime = 2.42;
  assert.equal(matineeCue(s, 6, false), undefined);
});

void test('a jammed opener lays one panic egg instead of throwing anatomy at a missed jump', (t) => {
  const p = new PlayersOnAir({
    panicEgg: Texture.WHITE,
    intestines: Texture.EMPTY,
    droplet: Texture.EMPTY,
  });
  t.after(() => p.dispose());
  const s = rehearse(
    { opening: 'specimen', stunt: 'solar', apex: 'shoal', finale: 'carriage' },
    true,
  );
  const play = () => {
    const cue = matineeCue(s, s.time, false);
    assert.ok(cue && cue.age > 0.11 && cue.age < 0.78);
    p.front.begin(1, false);
    p.spit(cue, ['intestines', 'droplet'], 0, 0);
    p.throwToPony('droplet', cue, 0, 0, 0.4);
    p.end();
    return p.front.view.children
      .filter((c) => c.visible)
      .map((c) => ('texture' in c ? c.texture : null));
  };
  assert.deepEqual(play(), [Texture.WHITE]);
  s.phase = 'flight';
  const spill = play();
  assert.equal(spill.length, 9);
  assert.ok(spill.every((texture) => texture === Texture.EMPTY));
});
