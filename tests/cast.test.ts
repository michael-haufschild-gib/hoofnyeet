import assert from 'node:assert/strict';
import test from 'node:test';
import { casting, Repertoire, type Playbill } from '../lib/game/acts/casting';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import { boardingOrder } from '../lib/game/catalogue/crew';
import {
  createGame,
  startGame,
  stepGame,
  act,
  jumpTarget,
} from '../lib/game/simulation';
import { random } from '../lib/game/content';

const features = ['opening', 'apex', 'finale'] as const;

function check(bill: Playbill) {
  const named =
    Number(bill.opening === 'inspector') +
    Number(bill.apex === 'witness') +
    Number(bill.finale === 'opera');
  assert.ok(named <= 1, 'a whole evening of the old act');
}

void test('Tours and Daily rotate all five acts in every slot and never stack the old cast', () => {
  for (let seed = 0; seed < 512; seed++) {
    const week = Array.from({ length: 18 }, (_, i) => casting(seed, i));
    for (const entry of week) check(entry);
    for (const slot of features) {
      for (let i = 0; i <= 10; i += 5)
        assert.equal(new Set(week.slice(i, i + 5).map((b) => b[slot])).size, 5);
      for (let i = 1; i < 18; i++)
        assert.notEqual(week[i]?.[slot], week[i - 1]?.[slot]);
    }
    assert.deepEqual(week[16], casting(seed, 16));
  }
});

void test('Quick draws avoid two previous casts and stay exactly reproducible by a friend', () => {
  const booking = new Repertoire();
  const history: Playbill[] = [];
  const programmes = new Set<string>();
  const rolls = random(268);
  for (let i = 0; i < 900; i++) {
    const seed = booking.pick(Math.floor(rolls() * 0xffffffff));
    const bill = casting(seed, 0);
    check(bill);
    for (const prior of history.slice(-2))
      for (const slot of features)
        assert.notEqual(
          bill[slot],
          prior[slot],
          slot + ' back too soon on ' + i,
        );
    programmes.add(JSON.stringify(bill));
    history.push(bill);
    booking.played(bill);
  }
  assert.ok(programmes.size >= 90, 'Only ' + programmes.size + ' programmes');
});

void test('real cue sheets gate cloud voices, the eye and the responsive singer independently', () => {
  for (let seed = 0; seed < 16; seed++) {
    const bill = casting(seed, 0);
    const g = createGame();
    startGame(g);
    g.reactive = true;
    g.bill = bill;
    const heard = new Set<string>();
    for (let tick = 0; tick < 2400; tick++) {
      if (g.phase === 'runup') {
        if (tick % 16 === 0) act(g, 'primary');
        if (g.x >= jumpTarget(g).center) act(g, 'secondary');
      }
      if (g.phase === 'flight' && g.phaseTime > 1 && tick % 96 === 0)
        act(g, 'primary');
      stepGame(g);
      for (const e of g.events) if (e.sound) heard.add(e.sound);
      g.events.length = 0;
      if (g.phase === 'flight' && g.phaseTime > 3.8) break;
    }
    assert.equal(g.phase, 'flight');
    assert.equal(heard.has('foley-tenor'), bill.opening === 'inspector');
    assert.equal(!!g.crew?.witness, bill.apex === 'witness');
    const show = crashLineup(boardingOrder('farm', seed), bill);
    assert.equal(!!show.duet, bill.finale === 'opera');
    startGame(g);
    assert.equal(g.bill, undefined);
  }
});
