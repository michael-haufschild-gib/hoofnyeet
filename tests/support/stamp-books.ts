import assert from 'node:assert/strict';
import { WORLDS, type WorldId } from '../../lib/game/content';
import { selectPairs } from '../../lib/game/campaign';
import {
  boardingOrder,
  passGate,
  untilGate,
} from '../../lib/game/catalogue/crew';
import { crashLineup } from '../../lib/game/catalogue/crash-show';
import { stampCard, type StampKind } from '../../lib/game/catalogue/mastery';
import { beginAttempt, newRun, objective } from '../../lib/game/run';
import { createGame } from '../../lib/game/simulation';

export const kinds: StampKind[] = ['flight', 'crash', 'boss'];
export const stamps = WORLDS.flatMap(({ id }) =>
  kinds.map((k) => stampCard(id, k).id),
);
export const bosses = WORLDS.map(({ id }) => stampCard(id, 'boss').id);

/** A settled performance with real course, crew and equipment receipts. */
export function outing(
  world: WorldId,
  kind: StampKind,
  quick = false,
  assisted = false,
) {
  const run = newRun(quick ? 'quick' : 'tour', 17, assisted);
  const act = WORLDS.find((w) => w.id === world)?.act ?? 0;
  if (!quick) {
    run.stage = 3 * act + kinds.indexOf(kind);
    const circuit = Math.floor(WORLDS.findIndex((w) => w.id === world) / 6);
    selectPairs(run, circuit === 2 ? 56 : circuit * 7);
  }
  assert.equal(beginAttempt(run, world), true);
  const s = createGame();
  const goal = objective(run);
  Object.assign(s, {
    phase: 'results',
    launched: true,
    reactive: true,
    world,
    boss: goal.boss,
    distance: Math.max(575, goal.distance),
    havoc: 1250,
    bossHits: goal.bossHits,
    flips: 3,
    landing: 'mud',
  });
  if (!s.routine) assert.fail('missing trick ledger');
  s.routine.completed = s.flips;
  let crew = boardingOrder(world, 10);
  const count = world === 'reef' ? 1 : 3;
  for (let index = 0; index < count; index++)
    crew = passGate(crew, untilGate(index, 0), true, 0.5);
  s.crew = crew;
  const show = crashLineup(crew);
  Object.assign(show, { calls: 5, bounces: 6, perfect: 5, volunteers: 2 });
  show.bank = {
    state: 'banked',
    turn: 6,
    pot: 0,
    paid: 5000,
    boosts: [{ at: 7.42, bounces: 6, perfect: 5, chain: 6, points: 5000 }],
  };
  s.wreck = {
    bodies: [],
    headId: 1,
    time: 15,
    kicks: 0,
    abilityReady: false,
    abilityAge: 15,
    focusX: 0,
    focusY: 0,
    havoc: s.havoc,
    bossHits: s.bossHits,
    caption: '',
    flash: 0,
    synergy: '',
    show,
    settled: true,
  };
  return { s, show, run };
}
