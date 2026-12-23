// Record and master what each attraction sounds like when she goes through it.
// Usage: node scripts/audio/havoc.mjs [venue ...]
// Naming venues records them again. Every other missing take is recorded once
// with the ElevenLabs CLI, then all of them are mastered.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { promisify } from 'node:util';
import {
  fixed,
  pcm,
  printMono,
  rate,
  samples,
  writePrints,
} from './master.mjs';

const stage = 'assets/audio/havoc/';
const run = promisify(execFile);
/** Seconds until the last feather has landed. */
const LENGTH = 1.5;
const style =
  ' Slapstick cartoon sound effect, one single sudden crash, close and dry, no music, no reverb.';
const scenes = {
  lemonade:
    'A big glass jug smashes, juice splashes everywhere and three tiny ducklings quack-scream in panic.',
  petting:
    'A wooden petting zoo fence bursts apart, a rabbit shrieks and a pig squeals.',
  wedding:
    'A wedding tent rips and collapses while a goose honks hysterically.',
  hospital:
    'Plaster casts and bones clatter to the floor, a metal tray clangs and a hen clucks in shock.',
  vegan:
    'Huge wet slabs of raw meat slap down with a squelch, plates shatter and a cow moos in shock.',
  nursery: 'A dozen eggs crack and splat at the same time while a hen screams.',
  fireworks:
    'A shed full of fireworks explodes, rapid bangs, screeching rockets and one pig squeal.',
  church:
    'A church organ is smashed, all pipes wheeze a horrible discord, a bell clangs and pigs squeal.',
  reactor:
    'A deep rubbery explosion, a warning siren that dies at once and three ducks quacking in shock.',
  balloon:
    'A hot air balloon bursts with a bang and deflates with a long wet raspberry while a sheep bleats in terror.',
  airliner:
    'An aeroplane is torn in half, metal shrieks, teacups shatter and a duck quacks in panic.',
  stork:
    'A big bird squawks and is cut off by a wet pop, feathers flutter and a piglet squeals with joy.',
  geese:
    'A flock of honking geese is hit one after the other like squeaky dog toys, then small bones rattle.',
  sleigh:
    'A sleigh full of jingle bells smashes to splinters, a reindeer bellows and a walrus grunts.',
  angels:
    'An arrow thwacks through three squealing pigs and a harp breaks, its strings twanging.',
  grotto:
    'A wooden hut collapses, sleigh bells jingle and three piglets squeal in horror.',
  gingerbread:
    'Giant crunchy biscuits break apart, jam squelches and tiny squeaky voices scream.',
  snowmen:
    'Heavy packed snow bursts and crunches, something wet squelches and a carrot snaps.',
  tree: 'Glass baubles shatter, electricity zaps and buzzes and hamsters squeak in panic.',
  dinner:
    'A dinner table is smashed, plates and cutlery crash and a turkey gobbles in panic.',
  workshop:
    'A toy workshop is smashed, a metal spring goes boing, squeaky toys squeak and mice shriek.',
};

async function record(venue) {
  await run('elevenlabs', [
    'text-to-sound-effects',
    'convert',
    '--text',
    scenes[venue] + style,
    '--duration-seconds',
    '2',
    '--prompt-influence',
    '0.55',
    '--retries',
    '2',
    '--output',
    stage + venue + '.mp3',
  ]);
}

/** Two at a time is all the plan allows. */
async function session(queue) {
  for (let venue = queue.pop(); venue; venue = queue.pop()) await record(venue);
}

/** Contact is on the first sample. Whatever led up to it is cut. */
function contact(raw) {
  const block = samples(0.01);
  const power = [];
  for (let i = 0; i + block < raw.length; i += block)
    power.push(
      Math.sqrt(raw.slice(i, i + block).reduce((n, v) => n + v * v, 0) / block),
    );
  const loudest = Math.max(...power);
  const first = power.findIndex((level) => level > loudest * 0.32);
  const from = Math.max(0, first * block - samples(0.004));
  return raw.slice(from, from + samples(LENGTH));
}

function master(venue) {
  const originalPath = stage + venue + '.mp3';
  const take = contact(pcm(originalPath, 'highpass=f=60'));
  const level = Math.sqrt(take.reduce((n, v) => n + v * v, 0) / take.length);
  const gain = 0.2 / level;
  const tail = samples(0.5);
  for (let i = 0; i < take.length; i++) {
    const fade = Math.min(1, (take.length - 1 - i) / tail);
    take[i] = Math.tanh(take[i] * gain) * fade ** 1.4;
  }
  return printMono(
    {
      id: 'havoc-' + venue,
      prompt: scenes[venue],
      generator: 'ElevenLabs sound effects',
      generatedAt: '2026-12-23',
      originalPath,
      originalDuration: fixed(pcm(originalPath).length / rate),
    },
    take,
    'scripts/audio/havoc.mjs',
    [],
    // Noise this dense overshoots the usual ceiling once encoded.
    0.38,
  );
}

mkdirSync(stage, { recursive: true });
const again = new Set(process.argv.slice(2));
const missing = Object.keys(scenes).filter(
  (venue) => again.has(venue) || !existsSync(stage + venue + '.mp3'),
);
await Promise.all([session(missing), session(missing)]);
const prints = Object.keys(scenes).map(master);
writePrints(prints);
for (const { id, duration, bytes, meanDBFS } of prints)
  console.log(id, duration, bytes, meanDBFS);
