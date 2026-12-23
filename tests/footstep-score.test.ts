import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bootSounds,
  responseAt,
  WILD_FEET,
  type WildFoot,
} from '../lib/game/catalogue/shoes/footwear';
import { dessert, highNote } from '../lib/game/catalogue/encores/chorus';
import { supportedStomp } from '../lib/game/catalogue/wreck';
import { WORLDS, type WorldId } from '../lib/game/content';
import { initPhysics } from '../lib/game/crash';
import { STEP, createClock, type GameEvent } from '../lib/game/simulation';
import { applyImpactFreeze, paceFor } from '../lib/game/data/motion-clock';
import { drop } from './support/landing';

function play(world: WorldId, guest?: WildFoot, version = 11) {
  const { state, wreck } = drop({ world, version, seed: 74, catches: 0 });
  state.wildFoot = guest;
  const events: GameEvent[] = [];
  try {
    for (let i = 0; i < 3200; i++) {
      wreck.step(STEP);
      const next = wreck.drain();
      events.push(...next);
      if (!next.some((e) => e.sound === 'wallop')) continue;
      const frame = wreck.snapshot();
      const receipt = frame.show?.stomp;
      const strike = receipt?.strike;
      if (!strike) continue;
      state.wreck = frame;
      for (let j = 0; j < 121; j++) {
        wreck.step(STEP);
        events.push(...wreck.drain());
      }
      const end = wreck.snapshot();
      const contact = supportedStomp(frame);
      if (!contact) assert.fail('Missing physical receipt in ' + world);
      return {
        events,
        strike,
        contact,
        score: end.havoc,
        time: end.time,
        frame,
        state,
      };
    }
    assert.fail('Missing landing in ' + world);
  } finally {
    wreck.dispose();
  }
}

function check(world: WorldId, guest?: WildFoot) {
  const result = play(world, guest);
  const { events, strike, contact } = result;
  const key = guest ?? world;
  const [lead, tail] = bootSounds(world, guest);
  const wallops = events.filter(
    (e) => e.sound === 'wallop' && e.time === strike.at,
  );
  assert.equal(wallops.length, 1, key);
  assert.equal(wallops[0]?.footstep, lead, key);
  assert.match(lead, /^sole-(heel|crack)$/, key);
  assert.doesNotMatch(tail, /^sole-(heel|crack)$/, key);
  assert.equal(wallops[0]?.freeze, 0.098, key);
  const other = events.filter(
    (e) => e.carnage?.id === contact.id && e.time === strike.at,
  );
  assert.ok(
    other.every((e) => e.footstep === 'silent'),
    key,
  );
  const replies = events.filter((e) => e.sound?.startsWith('sole-'));
  assert.equal(replies.length, 1, key);
  const response = replies[0] ?? assert.fail(key);
  assert.equal(response.sound, tail, key);
  assert.equal(response.foley, true, key);
  const delay = (response.time ?? 0) - strike.at - responseAt(world, guest);
  assert.ok(delay >= -1e-8 && delay <= STEP + 1e-8, key);
  assert.deepEqual([response.x, response.y], [strike.x, strike.y]);
  // Only the earlier pilot gag may burp. The shoe must never trigger
  // the old v10 organ response, even on an overlapping vocal.
  const belches = events.filter((e) => e.sound?.startsWith('giblet-'));
  assert.ok(belches.length <= 1, key);
  for (const e of belches) {
    const show = result.frame.show;
    const rise = show?.curtain;
    assert.ok(rise !== undefined && show?.stomp && e.time !== undefined);
    assert.equal(e.sound, 'giblet-burp');
    assert.equal(e.foley, true);
    assert.ok(e.time < show.stomp.at);
    assert.ok(
      Math.abs(e.time - highNote(rise, 2) - dessert.burst) < STEP + 1e-7,
    );
  }
  return result;
}

void test('each home shoe emits exactly one wallop and one timed answer at its true support', async () => {
  await initPhysics();
  for (const { id } of WORLDS) {
    const { contact, strike } = check(id);
    assert.equal(contact.at, strike.at, id);
  }
});

void test('all five visiting actors leave contacts, clocks, scores and the original v10 recording alone', async () => {
  await initPhysics();
  const home = play('farm');
  for (const id of WILD_FEET) {
    const guest = check('farm', id);
    assert.deepEqual(guest.contact, home.contact, id);
    assert.deepEqual(guest.strike, home.strike, id);
    assert.equal(guest.score, home.score, id);
    assert.equal(guest.time, home.time, id);
  }
  const archive = play('farm', undefined, 10);
  assert.ok(archive.events.every((e) => !e.footstep));
  assert.equal(
    archive.events.find(
      (e) => e.sound === 'wallop' && e.time === archive.strike.at,
    )?.freeze,
    0.07,
  );
  assert.equal(
    archive.events.filter((e) => e.sound === 'giblet-squeak').length,
    1,
  );
});

void test('one tenth of a real second of impact hold is identical at all refresh rates and is never charged to the live meter', async () => {
  await initPhysics();
  const { events, strike, state } = play('farm');
  const hit = events.find(
    (e) => e.time === strike.at && e.footstep === 'sole-heel',
  );
  if (!hit?.freeze || !state.wreck?.show?.bank)
    assert.fail('Missing final composite');
  const pace = paceFor({ gentle: false, reduced: false });
  for (const hz of [15, 24, 30, 60, 120]) {
    const clock = createClock();
    const held = { ...state, time: strike.at, phaseTime: strike.at };
    applyImpactFreeze(held, hit.freeze);
    let stopped = 0;
    for (let i = 0; i < 1 + hz * 0.13; i++) {
      clock.advance(
        held,
        1 / hz,
        (dt) => {
          if (held.phaseTime !== strike.at) return;
          assert.equal(dt, STEP);
          stopped++;
        },
        pace,
      );
    }
    assert.equal(stopped, 12, hz + ' Hz');
    assert.equal(held.hitStop, 0);
    assert.equal(held.havoc, state.havoc);
    assert.equal(held.distance, state.distance);
  }
  state.wreck.show.bank.state = 'live';
  applyImpactFreeze(state, hit.freeze);
  assert.equal(state.hitStop, 0);
});
