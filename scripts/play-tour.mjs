// nice -n 19 node --import tsx scripts/play-tour.mjs --help
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { CONTENT_VERSION } from '../lib/game/content.ts';
import { initPhysics } from '../lib/game/crash.ts';
import { PLAYERS } from './bench/pilots.js';
import { playTour } from './bench/tour.js';

const { values } = parseArgs({
  options: {
    mode: { type: 'string', default: 'all' },
    player: { type: 'string', default: 'casual' },
    hz: { type: 'string', default: '30' },
    seed: { type: 'string', default: '127' },
    date: { type: 'string', default: '2026-12-18' },
    rows: { type: 'boolean' },
    'require-win': { type: 'boolean' },
    help: { type: 'boolean' },
  },
});
if (values.help) {
  console.log(`nice -n 19 node --import tsx scripts/play-tour.mjs [options]
  --mode=quick,daily,classic,grand   default all
  --player=cue,casual,mash         default casual, or all
  --hz=15,30,60                    default 30, integer 10 to 240
  --seed=0,127                     default 127, uint32
  --date=2026-12-18                fixed UTC Daily, seed affects gestures only
  --rows                           include cleared attempts as well as misses
  --require-win                    fail on an incomplete tour or Quick misfire
Each case starts with a new save. Cue follows lit pads, casual taps irregularly
and mash alternates thumbs. All jump after seeing the prompt. Pace includes
the finish. Replays are checked in memory. No GPU, audio or IndexedDB.`);
  process.exit(0);
}

function choose(raw, options) {
  if (raw === 'all') return options;
  const selected = [...new Set(raw.split(','))];
  for (const value of selected)
    assert.ok(options.includes(value), 'Choose ' + options.join(' | '));
  return selected;
}

function numbers(raw, min, max) {
  const result = raw.split(',').map((token) => {
    assert.match(token, /^\d+$/);
    const n = Number(token);
    assert.ok(n >= min && n <= max, 'Outside ' + min + ' to ' + max);
    return n;
  });
  return [...new Set(result)];
}

function* scenarios() {
  const modes = choose(values.mode, ['quick', 'daily', 'classic', 'grand']);
  const players = choose(values.player, PLAYERS);
  const seeds = numbers(values.seed, 0, 0xffffffff);
  const rates = numbers(values.hz, 10, 240);
  const date = values.date;
  assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Date(date).toISOString().slice(0, 10), date);
  for (const seed of seeds)
    for (const hz of rates)
      for (const player of players)
        for (const mode of modes) yield { seed, hz, player, mode, date };
}

// A post eats less time than a full flight. Count launches separately so
// more misses can't masquerade as a faster game.
function pace(rows) {
  const full = rows.filter((r) => !r.failed);
  const mean = (metric) => {
    if (!full.length) return null;
    const sum = full.reduce((n, r) => n + metric(r), 0);
    return +(sum / full.length).toFixed(2);
  };
  const phases = {};
  for (const key of Object.keys(full[0]?.phases ?? {}))
    phases[key] = mean((r) => r.phases[key] ?? 0);
  return {
    launches: full.length,
    seconds: mean((r) => r.seconds),
    phases,
    finish: mean((r) => r.finish),
    idleTail: mean((r) => r.idleTail),
    longestIdle: mean((r) => r.longestIdle),
    replay: mean((r) => r.replay.seconds),
  };
}

function summarize({ rows, ...trial }) {
  const misses = rows.filter((row) => !row.clear);
  const bosses = rows.filter((row) => row.goal.boss);
  const blockers = {};
  for (const miss of misses) {
    for (const name of miss.blockers)
      blockers[name] = (blockers[name] ?? 0) + 1;
  }
  return {
    ...trial,
    blockers,
    insuranceBought: rows.reduce((n, r) => n + (r.shop?.bought ?? 0), 0),
    bosses: bosses.filter((r) => r.clear).map((r) => r.world),
    bossMisses: bosses.filter((r) => !r.clear).length,
    pace: pace(rows),
    misses: values.rows ? undefined : misses,
    rows: values.rows ? rows : undefined,
  };
}

const trials = [];
await initPhysics();
for (const scenario of scenarios())
  trials.push(summarize(await playTour(scenario)));
const wins = trials.filter((trial) => trial.won).length;
console.log(JSON.stringify({ version: CONTENT_VERSION, wins, trials }));
if (values['require-win'] && wins < trials.length) process.exitCode = 1;
