import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bankPosition,
  railTime,
  pinballCue,
  flightTime,
  serveAt,
  RAIL,
} from '../lib/game/catalogue/encores/pinball';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { crashLineup, nextRebound } from '../lib/game/catalogue/crash-show';

function contact(t: number) {
  const cue = pinballCue({ shots: [] }, t);
  if (!cue?.shot) assert.fail('Expected a live rolling ball');
  return cue.shot;
}

void test('a tip shot really contacts opposite rails before reaching the socket with downward acceleration', () => {
  const shot = contact(8.96);
  const dt = flightTime(shot);
  const at = (age: number) => bankPosition(shot, age / dt);
  const t1 = railTime(shot, 0) - shot.at,
    t2 = railTime(shot, 1) - shot.at;
  assert.equal(t1 > 0 && t1 < t2 && t2 < dt, true);
  assert.equal(Math.abs(at(t1).x - RAIL) < 1e-7, true);
  assert.equal(Math.abs(at(t2).x + RAIL) < 1e-7, true);
  const a = at(t1 - 0.01),
    b = at(t1 + 0.01);
  assert.equal(a.x < RAIL && Math.abs(a.x - b.x) < 1e-7, true);
  assert.equal(a.y + b.y > 2 * at(t1).y, true);
  assert.equal(Math.hypot(at(dt).x, at(dt).y) < 1e-7, true);
  assert.equal(at(0).y > 130, true);
});

void test('only the middle ball runs in reverse and safe flips never clip the side cushions', () => {
  const straight = contact(10.28);
  const one = contact(10.52);
  assert.equal(straight.banks, 0);
  assert.equal(bankPosition(straight, 0).x > 0, true);
  assert.equal(bankPosition(contact(12.03), 0).x < 0, true);
  for (let i = 0; i <= 60; i++)
    assert.equal(Math.abs(bankPosition(straight, i / 60).x) < RAIL, true);
  assert.equal(one.banks, 1);
  const u = (railTime(one, 0) - one.at) / flightTime(one);
  assert.equal(Math.abs(bankPosition(one, u).x + RAIL) < 1e-7, true);
});

void test('the three live flipper windows miss even the latest polka answer and every green rebound by design', () => {
  const show = crashLineup(boardingOrder('farm', 22), {
    opening: 'inspector',
    apex: 'cannon',
    finale: 'billiards',
  });
  const tap = { index: 3, at: 7.79, grade: 'perfect', x: 0, y: 0 } as const;
  show.lastTap = tap;
  show.waiting = [{ friend: 'eggatha', stampede: false }];
  let seen = 0;
  for (let tick = 949; tick <= 1584; tick++) {
    const time = tick / 120;
    if (!pinballCue(show.pinball, time)?.shot) continue;
    seen++;
    assert.equal(nextRebound(show, time)?.open, false);
    assert.equal(time > tap.at + 0.62, true);
  }
  assert.equal(seen, 207);
  assert.equal(serveAt(13.9)?.turn, 2);
});
