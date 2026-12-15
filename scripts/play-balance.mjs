// nice -n 19 node --import tsx scripts/play-balance.mjs [pool] [rule] [seed] [--rows]
// Pools are starter, full or all. Rules are standard, one-flap or all.
// The low three seed bits pick a pair of worlds for each act.
// Each observation plays a whole attempt from a cloned Grand Tour briefing.
// Hz limits visual feedback and input sampling. Physics always runs at 120 Hz.
import assert from 'node:assert/strict';
import { Repertoire } from '../lib/game/acts/casting.ts';
import { CONTENT_VERSION, WORLDS, relicArt } from '../lib/game/content.ts';
import { initPhysics, CrashWorld } from '../lib/game/crash.ts';
import { skillProgress } from '../lib/game/catalogue/crowd-goals.ts';
import { selectPairs } from '../lib/game/campaign.ts';
import { heapSize, landingInput } from './bench/landing.js';
import { GATE } from '../lib/game/catalogue/crew.ts';
import { pickupTime } from '../lib/game/crew/flight.ts';
import * as runApi from '../lib/game/run.ts';
import { advanceFrame, drainEvents } from '../lib/game/session/frame-loop.ts';
import { launchLevel } from '../lib/game/session/level-preparation.ts';
import * as sim from '../lib/game/simulation.ts';
import { defaultSave } from '../lib/game/storage.ts';

// Aim meets each guest at mid-rotation and fires at the crest. Coast saves
// every charge, while Late and Early fire either side of the link window.
// Mash variants alternate thumbs in one or both phases at the stated Hz.
const pilots = [
  ['aim', 60],
  ['coast', 60],
  ['late', 60],
  ['early', 60],
  ['mash', 60],
  ['aim', 30],
  ['aim', 15],
  ['mash', 15],
  ['mashAir', 15],
  ['mashCrash', 15],
  ['hold', 15],
  ['trot', 15],
  ['good', 15],
  ['idle', 60],
];

// Use the actual loader, assist, recording, hit stop and crash loop. Only
// browser surfaces are inert. The experiment drives every animation frame.
globalThis.document = { hidden: false };
globalThis.requestAnimationFrame = () => 0;
const silent = () => {};
const media = { reset: silent, event: silent, prepareLevel: silent };

// Peak bodies in the whole wreck and within a 300px square around the camera target.
function trackBodies(c, wreck) {
  if (!wreck) return;
  if (wreck.show?.stomp && c.heap === undefined) c.heap = heapSize(wreck);
  c.bodies = Math.max(c.bodies, wreck.bodies.length);
  let nearby = 0;
  for (const b of wreck.bodies) {
    if (
      Math.abs(b.x - wreck.focusX) <= 150 &&
      Math.abs(b.y - wreck.focusY) <= 150
    )
      nearby++;
  }
  c.pile = Math.max(c.pile, nearby);
}

function clockFor(c) {
  const clock = sim.createClock();
  return {
    reset: () => clock.reset(),
    advance: (s, dt, onTick) =>
      clock.advance(s, dt, () => {
        onTick();
        trackBodies(c, s.wreck);
      }),
  };
}

async function booth(run, world, mode, hz) {
  const holding = mode === 'hold';
  const c = {
    mode,
    hz,
    run,
    bodies: 0,
    pile: 0,
    fps: hz,
    lastPublish: 0,
    refreshProgress: () => true,
    presses: Number(holding),
    last: 1000,
    ready: true,
    physics: CrashWorld,
    preparePhysics: async () => {},
    async prepareRenderer() {
      return this.renderer;
    },
    state: sim.createGame(),
    save: { ...defaultSave(), controlsSeen: true, unlocked: run.pool },
    repertoire: new Repertoire(),
    abilityIcons: new Map([[relicArt(run.ability), true]]),
    renderer: { ...media, draw: silent, observeFrame: silent },
    audio: { ...media, tick: silent, unlock: silent, prepareComedy: silent },
    preparationId: 0,
    clearInputs: silent,
    held: new Set(),
    persist: silent,
    publish: silent,
  };
  c.clock = clockFor(c);
  await launchLevel(c, world);
  assert.equal(c.screen, 'game', c.error || world);
  // Keep the incident archive and career untouched. Score each clone below.
  c.savedRound = c.state.round;
  if (holding) c.held.add(c.save.primaryKey);
  return c;
}

function tap(c, key) {
  c.presses++;
  if (c.crash) {
    c.crash.action(key);
    sim.applyCrashFrame(c.state, c.crash.snapshot());
  } else sim.act(c.state, key);
  drainEvents(c);
}

// Everyone gets the same aimed jump. Walkers can reach the post before
// the middle of the bed, so leave a reaction margin at the trailing edge.
function approach(c) {
  const s = c.state;
  if (
    c.mode !== 'hold' &&
    c.mode !== 'trot' &&
    s.phaseTime + 1e-8 >= s.taps / 5
  )
    tap(c, 'primary');
  const cue = sim.jumpTarget(s);
  const aim = Math.min(cue.center, cue.end - s.speed * 0.16);
  if (cue.ready && s.x + s.speed / (2 * c.hz) >= aim) {
    c.held.clear();
    tap(c, 'secondary');
  }
}

function fly(c) {
  const s = c.state;
  const until = pickupTime(s);
  if (!s.flipActive && until <= (sim.PHYSICS.flipTime * s.mod.flip) / 2)
    tap(c, 'secondary');
  if (s.flapCooldown > 0) return;
  const hornReady = s.phaseTime - s.crew.honkAt >= GATE.recovery;
  if (s.flaps ? s.vy >= -10 : hornReady && until <= GATE.honk / 2)
    tap(c, 'primary');
}

function crash(c) {
  const wreck = c.state.wreck;
  const input = wreck && landingInput(wreck, c.mode);
  if (input) tap(c, input);
}

// Two thumbs alternating at five presses each per wall-clock second.
function mash(c, frame) {
  const tapIndex = Math.floor((frame * 10) / c.hz);
  if (tapIndex !== Math.floor(((frame - 1) * 10) / c.hz))
    tap(c, tapIndex % 2 ? 'primary' : 'secondary');
}

function control(c, frame) {
  const phase = c.state.phase;
  if (phase === 'runup') return approach(c);
  if (phase !== 'flight' && phase !== 'landing') return;
  if (c.mode === 'idle') return;
  const hybrid = phase === 'flight' ? 'mashAir' : 'mashCrash';
  if (c.mode === 'mash' || c.mode === hybrid) return mash(c, frame);
  if (phase === 'flight') fly(c);
  else crash(c);
}

function crashStats(show) {
  const stomp = show?.stomp;
  assert.equal(stomp?.strike?.points, stomp?.charge.points);
  return {
    calls: show?.calls ?? 0,
    rebounds: show?.bounces ?? 0,
    perfect: show?.perfect ?? 0,
    volunteers: show?.volunteers ?? 0,
    stomp: stomp?.strike?.points ?? 0,
    boosts: show?.bank?.boosts?.length ?? 0,
    spent: show?.bank?.paid ?? 0,
    linked: show?.link?.total ?? 0,
    chain: show?.link?.best ?? 0,
    catches: show?.link?.catches ?? 0,
  };
}

function report(c) {
  const { state: s, run, mode, hz, bodies, pile, presses } = c;
  const goal = runApi.objective(run);
  const { distance, style, havoc, bossHits, failed } = s;
  const badges = runApi.crowdProgress(s).count;
  const disaster = WORLDS.find((w) => w.id === s.world).disasters[s.disaster];
  const skill = goal.skill ? skillProgress(s, goal).count : undefined;
  const result = {
    distance,
    style,
    havoc,
    bossHits,
    failed,
    badges,
    disaster,
    skill,
  };
  const points = runApi.attemptScore(result);
  const before = run.score;
  assert.equal(runApi.settleAttempt(run, result, run.pool), true);
  const clear = run.status === 'won' || run.status === 'pitstop';
  assert.equal(clear, runApi.attemptCleared(s, goal, badges));
  assert.equal(run.score - before, clear ? points : 0);
  const team = s.crew?.team ?? [];
  assert.ok(bodies <= 80 && Number.isSafeInteger(points));
  assert.equal(s.wreck.havoc, havoc);
  assert.equal(s.wreck.bossHits, bossHits);
  return {
    pilot: mode + hz,
    stage: run.stage,
    world: s.world,
    gear: s.equipment,
    boss: goal.boss,
    clear,
    points,
    style,
    havoc,
    bossHits,
    badges,
    distance: Math.round(distance),
    air: Math.round(s.flightDistance),
    jump: Math.round(100 * s.quality),
    taps: s.taps,
    presses,
    failed,
    heap: c.heap ?? 0,
    flaps: c.recordedEvents.filter((e) => e.kind === 'flap').length,
    seconds: +c.recordTime.toFixed(2),
    wreck: +s.wreck.time.toFixed(2),
    bodies,
    pile,
    flips: s.flips,
    crew: team.length,
    centres: team.filter((r) => r.perfect).length,
    honks: team.filter((r) => r.honked).length,
    stampedes: team.filter((r) => r.stampede).length,
    crewPoints: s.routine.crewPoints ?? 0,
    ...crashStats(s.wreck.show),
  };
}

async function play(run, world, mode, hz) {
  const c = await booth(run, world, mode, hz);
  try {
    for (let frame = 1; frame <= hz * 90; frame++) {
      control(c, frame);
      advanceFrame(c, 1000 + (frame * 1000) / hz);
      if (c.state.phase === 'results') return report(c);
    }
    throw new Error(
      'Unsettled ' + [run.seed, run.stage, world, mode, hz].join('/'),
    );
  } finally {
    c.crash?.dispose();
  }
}

// Continue from a real clear. The first free card and the same replacement
// order keep the seeded route independent of points and spending power.
async function course(run, rows) {
  const world = runApi.availableWorlds(run)[0].id;
  let winner;
  for (const [mode, hz] of pilots) {
    const branch = structuredClone(run);
    const row = await play(branch, world, mode, hz);
    rows.push(row);
    if (row.clear) winner ??= branch;
  }
  assert.ok(winner?.history.length === run.stage + 1, 'No clear at ' + world);
  if (winner.status === 'won') return winner;
  const replace = winner.passives[winner.stage % 4];
  assert.equal(runApi.takeRelic(winner, winner.offers[0], replace), true);
  assert.equal(runApi.nextStage(winner), true);
  return winner;
}

function summarize(rows, pilot) {
  const group = rows.filter((r) => r.pilot === pilot);
  const means = {};
  for (const key of Object.keys(group[0])) {
    if (key === 'stage' || typeof group[0][key] !== 'number') continue;
    const sum = group.reduce((n, row) => n + row[key], 0);
    means[key] = +(sum / group.length).toFixed(2);
  }
  return {
    pilot,
    attempts: group.length,
    cleared: group.filter((r) => r.clear).length,
    bosses: group.filter((r) => r.boss && r.clear).length,
    peak: Math.max(...group.map((r) => r.bodies)),
    means,
  };
}

function comparison(rows, a, b, metric) {
  const points = (pilot) =>
    rows.filter((r) => r.pilot === pilot).map((r) => r[metric]);
  const other = points(b);
  const delta = points(a)
    .map((n, i) => n - other[i])
    .sort((x, y) => x - y);
  const middle = Math.floor(delta.length / 2);
  return {
    a,
    b,
    metric,
    ahead: delta.filter((n) => n > 0).length,
    tied: delta.filter((n) => n === 0).length,
    median: (delta[middle] + delta[delta.length - 1 - middle]) / 2,
  };
}

async function tour(pool, rule, seed) {
  let run = runApi.newRun('tour', seed, false, '', rule, 'grand');
  selectPairs(run, seed & 7);
  if (pool === 'starter') run.pool = defaultSave().unlocked;
  const rows = [];
  while (run.status !== 'won') run = await course(run, rows);
  const summary = pilots.map(([mode, hz]) => summarize(rows, mode + hz));
  const compare = (a, b) =>
    ['distance', 'points'].map((metric) => comparison(rows, a, b, metric));
  const paired = [
    ...compare('aim60', 'mash60'),
    ...compare('aim60', 'coast60'),
    ...compare('aim60', 'late60'),
    ...compare('aim60', 'early60'),
    ...compare('aim15', 'mash15'),
    ...compare('aim15', 'mashAir15'),
    ...compare('aim15', 'mashCrash15'),
    ...compare('good15', 'mash15'),
  ];
  return {
    pool,
    rule,
    summary,
    paired,
    rows: process.argv.includes('--rows') ? rows : undefined,
  };
}

function select(request, choices) {
  if (!request || request === 'all') return choices;
  assert.ok(choices.includes(request), 'Choose ' + choices.join(' | '));
  return [request];
}

const args = process.argv.slice(2).filter((s) => s !== '--rows');
const seed = Number(args[2] ?? 127);
assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff);
const runs = [];
await initPhysics();
for (const pool of select(args[0], ['starter', 'full'])) {
  for (const rule of select(args[1], ['standard', 'one-flap'])) {
    runs.push(await tour(pool, rule, seed));
  }
}
console.log(JSON.stringify({ version: CONTENT_VERSION, seed, runs }));
