import test from 'node:test';
import assert from 'node:assert/strict';
import {
  act,
  createGame,
  stepGame,
  startGame,
  jumpTarget,
  STEP,
  type GameState,
} from '../lib/game/simulation';

function run(roll: boolean, tapEvery = 18) {
  const horse = createGame();
  startGame(horse);
  horse.reactive = true;
  const sounds: Array<{ cue: string; time: number }> = [];
  const states: GameState[] = [];
  let taps = 0;
  let fired = false;
  for (let i = 0; i < 2400; i++) {
    if (horse.phase === 'runup') {
      if (taps++ % tapEvery === 0) act(horse, 'primary');
      const jump = jumpTarget(horse);
      if (horse.x >= Math.min(jump.center, jump.end - 15))
        act(horse, 'secondary');
    }
    if (horse.phase === 'flight' && horse.phaseTime > 0.8 && roll && !fired) {
      act(horse, 'secondary');
      fired = true;
    }
    stepGame(horse);
    for (const event of horse.events)
      if (event.kind === 'weather' && event.sound)
        sounds.push({ cue: event.sound, time: horse.time });
    horse.events.length = 0;
    states.push({ ...horse });
    if (horse.phase === 'landing') break;
  }
  return { horse, sounds, states };
}

void test('a full gallop catches fire, a launch attracts one bolt and the rumble arrives late', () => {
  const { horse, sounds, states } = run(false);
  assert.equal(horse.launched, true);
  const cues = sounds.map((s) => s.cue);
  assert.equal(cues.filter((key) => key === 'foley-flare').length, 1);
  assert.equal(cues.filter((key) => key === 'foley-crack').length, 1);
  const crack = sounds.find((s) => s.cue === 'foley-crack');
  const thunder = sounds.find((s) => s.cue === 'foley-thunder');
  if (!crack || !thunder) assert.fail('A rumble must follow the bolt');
  assert.ok(
    thunder.time - crack.time > 0.32 && thunder.time - crack.time < 0.65,
  );
  const storm = horse.weather;
  if (!storm?.strike || !storm.burning) assert.fail('missing ignition');
  assert.ok(storm.burning < storm.strike);
  assert.ok(
    states.some(
      (s) => s.phase === 'runup' && s.weather?.burning && !s.weather.strike,
    ),
  );
  assert.equal(storm.reversal, undefined);
  assert.equal(horse.flaps, horse.maxFlaps);
  assert.equal(cues.filter((key) => key === 'foley-sizzle').length, 1);
});

void test('rolling through the first guest sends the bolt home, once, and earlier poses stay intact', () => {
  const { horse, sounds, states } = run(true);
  const first = states.find((s) => s.phase === 'flight' && s.weather?.strike);
  assert.equal(horse.crew?.team.length, 1);
  assert.equal(first?.weather?.reversal, undefined);
  assert.equal(typeof horse.weather?.reversal, 'number');
  assert.equal(sounds.filter((s) => s.cue === 'foley-raspberry').length, 1);
  const history = new Set(states.map((s) => s.weather));
  assert.ok(
    history.size <= 10,
    'weather snapshots should change only on their cue',
  );
  startGame(horse);
  assert.equal(horse.weather, undefined);
});

void test('a careful trot remains cool. A missed trampoline earns a wet, tuneless cough', () => {
  const { horse, sounds } = run(false, 72);
  assert.equal(horse.launched, true);
  assert.equal(horse.weather?.burning, undefined);
  assert.equal(
    sounds.some((s) => s.cue === 'foley-flare'),
    false,
  );
  const late = createGame();
  startGame(late);
  late.reactive = true;
  for (let i = 0; i < 2200; i++) {
    stepGame(late, STEP);
    if (late.phase === 'results') break;
  }
  assert.equal(late.failed, true);
  assert.equal(late.weather?.strike, undefined);
  assert.equal(late.events.filter((e) => e.sound === 'foley-oh').length, 1);
  assert.equal(late.events.filter((e) => e.sound === 'foley-snort').length, 1);
});

void test('pause and hit stop hold the forecast and never replay thunder twice', () => {
  const struck = run(false).states.find((s) => s.weather?.strike);
  if (!struck) assert.fail('no strike');
  const now = struck.time;
  const storm = struck.weather;
  struck.events = [];
  struck.paused = true;
  for (let i = 0; i < 120; i++) stepGame(struck);
  struck.paused = false;
  struck.hitStop = 0.1;
  for (let i = 0; i < 12; i++) stepGame(struck);
  assert.equal(struck.time, now);
  assert.equal(struck.weather, storm);
  assert.equal(struck.events.length, 0);
  for (let i = 0; i < 180; i++) stepGame(struck);
  assert.equal(
    struck.events.filter((e) => e.sound === 'foley-thunder').length,
    1,
  );
});
