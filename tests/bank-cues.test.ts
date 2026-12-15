import assert from 'node:assert/strict';
import test from 'node:test';
import { crashLineup } from '../lib/game/catalogue/crash-show';
import {
  RINGS,
  bankCue,
  canBank,
  checkDeadline,
  ringAt,
  wager,
  type Bank,
} from '../lib/game/catalogue/encores/banking';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { drainEvents } from '../lib/game/session/frame-loop';
import { GameRenderer } from '../lib/game/renderer';
import { menu } from './support/menu';
import { timing } from '../lib/game/session/action-time';
import { fieldAction } from '../lib/game/session/session-input';
import { createGame, type GameState } from '../lib/game/game-state';
import { controlPair } from '../app/arcade/pads';
import { pile } from './support/marker';

function ring() {
  const s = createGame();
  const show = crashLineup(boardingOrder('gut', 19));
  const bank: Bank = { state: 'live', turn: 0, pot: 0 };
  show.bank = bank;
  const w = (s.wreck = {
    ...pile(),
    show,
    kicks: 0,
    time: 1,
    abilityReady: false,
  });
  s.phase = 'landing';
  return { s, w, show, bank };
}

function controls(s: GameState) {
  return controlPair(s, false);
}

void test('an unclaimed ring is the only action and opens green then gold on the true judge frame', () => {
  const { s, w, show, bank } = ring();
  show.waiting = [{ friend: 'porkchop', stampede: true }];
  assert.equal(controls(s).primary.label, 'BOUNCE');
  assert.equal(controls(s).secondary.disabled, true);
  assert.equal(controls(s).primary.hot, false);
  const waiting = timing(s);
  w.time = ringAt(0) - RINGS.green;
  const green = timing(s);
  assert.notEqual(green, waiting);
  assert.equal(controls(s).primary.hot, true);
  assert.equal(wager(bank, w.time, 'primary', show).pot, 750);
  w.time = ringAt(0) - RINGS.gold;
  const gold = timing(s);
  assert.notEqual(gold, green);
  assert.equal(controls(s).primary.hot, true);
  assert.equal(wager(bank, w.time, 'primary', show).pot, 1500);
  w.time = ringAt(0) + RINGS.gold;
  assert.equal(timing(s), gold);
  w.time = ringAt(0) + RINGS.green;
  assert.equal(timing(s), green);
  assert.equal(checkDeadline(bank, w.time), bank);
  assert.equal(checkDeadline(bank, w.time + 1 / 120).last?.grade, 'late');
});

void test('the offered boost protects the quoted points and leaves the next opportunity live', () => {
  const { s, w, show, bank } = ring();
  w.time = ringAt(0);
  const win = (show.bank = wager(bank, w.time, 'primary', show));
  const locked = timing(s);
  assert.equal(controls(s).secondary.disabled, true);
  w.time += 0.16;
  assert.notEqual(locked, timing(s));
  const offer = controls(s).secondary;
  assert.equal(offer.disabled, false);
  assert.equal(offer.label, 'BOOST');
  assert.match(offer.detail, /\+1,?000/);
  assert.doesNotMatch(offer.detail, /end/i);
  assert.equal(canBank(win, w.time), true);
  show.bank = wager(win, w.time, 'secondary', show);
  assert.equal(show.bank.state, 'live');
  assert.equal(controls(s).secondary.disabled, true);
  w.time = ringAt(1);
  assert.equal(controls(s).primary.hot, true);
  show.bank = checkDeadline(show.bank, w.time + 0.29);
  for (const pad of Object.values(controls(s))) {
    assert.equal(pad.disabled, true);
    assert.equal(pad.hot, false);
  }
});

void test('a blind rush never turns a miss into a reward by tapping through the next beat', () => {
  const { show, bank } = ring();
  for (const hz of [6, 8, 10, 12, 15, 24, 30, 60]) {
    let receipt = bank;
    for (let i = 0; i < hz * 15; i++) {
      const time = i / hz;
      receipt = checkDeadline(receipt, time);
      receipt = wager(receipt, time, 'primary', show);
      receipt = wager(receipt, time, 'secondary', show);
    }
    assert.equal(receipt.state, 'bust');
    assert.equal(receipt.pot, 0);
    assert.equal(receipt.turn, 10);
    assert.equal(receipt.paid ?? 0, 0);
    assert.equal(bankCue(receipt, 15), null);
  }
});

void test('tapping the crashing horse can never bank by accident, even on the right half', () => {
  const field = { getBoundingClientRect: () => ({ left: 0, width: 320 }) };
  for (const pointerType of ['touch', 'pen', 'mouse']) {
    const tap = { button: 0, clientX: 280, pointerType };
    assert.equal(fieldAction(tap, field, true), 'primary');
    assert.equal(fieldAction({ ...tap, button: 2 }, field, true), 'secondary');
    assert.equal(
      fieldAction(tap, field),
      pointerType === 'mouse' ? 'primary' : 'secondary',
    );
  }
});

void test('wallops cannot stretch a live rhythm, but the final boot still gets its freeze frame', (t) => {
  const { game } = menu();
  t.after(() => game.dispose());
  const { s, bank } = ring();
  game.state = s;
  game.state.reactive = true;
  const stage = (game.graphics = new GameRenderer(game.canvas, 1));
  stage.ready = true;
  t.mock.method(stage, 'event', () => {});
  function whack() {
    s.events.push({ kind: 'crunch', freeze: 0.23, x: 0, y: 0 });
    drainEvents(game);
  }
  whack();
  assert.equal(game.state.hitStop, 0);
  assert.equal(game.recordedEvents.length, 1);
  bank.state = 'banked';
  whack();
  assert.equal(game.state.hitStop, 0.23);
});
