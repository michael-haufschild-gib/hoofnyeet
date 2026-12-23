// Record and master what is said in the balloons over the wrecks.
// Usage: node scripts/audio/victims.mjs [id ...]
// Naming ids records those lines again. Every other missing take is recorded
// once with the ElevenLabs CLI, then all of them are mastered.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import {
  fixed,
  mouth,
  pcm,
  printMono,
  rate,
  samples,
  writePrints,
} from './master.mjs';

const booth = 'assets/audio/victims/';
const model = 'eleven_v3';
const run = promisify(execFile);
/** Seconds before the balloon starts to close. */
const longest = 2.6;
const voices = {
  alice: 'Xb7hH8MSUJpSbSDYk0k2',
  bill: 'pqHfZKP75CvOlQylNhV4',
  callum: 'N2lVS1w4EtoT3dr4eOWO',
  charlie: 'IKne3meq5aSn9XLyUdCD',
  daniel: 'onwK4e9ZLuTAKqWW03F9',
  eric: 'cjVigY5qzO86Huf0OWal',
  george: 'JBFqnCBsd6RMkjVDRZzb',
  harry: 'SOYHLrjzK2X1ezoPC6cr',
  jessica: 'cgSgspJ2msm6clMCkdW9',
  laura: 'FGY2WhTYpPnrIDTdsKH5',
  liam: 'TX3LPaxmHKxFdv7VOQHJ',
  lily: 'pFZP5JQG7iQjIQuC4Bku',
  matilda: 'XrExE9yKIg1WjnnlVkGX',
  roger: 'CwhRBWXzGAHq8TQ4Fs17',
  will: 'bIHbv24MWmeRgasZH58o',
};

/** Who it is, how small they are, and how they take it. The words are those
 * in the balloon. */
const cast = {
  lemonade: {
    voice: 'jessica',
    pitch: 1.42,
    lines: [
      '[excited child, shouting] Now with more pulp!',
      '[cheerful child, shouting] Refills are free!',
      '[innocent, sweet] One leg, or two?',
    ],
  },
  petting: {
    voice: 'will',
    pitch: 1.3,
    lines: [
      '[whispering, strained] Keep petting.',
      '[puzzled, gentle] He’s so quiet today.',
      '[trembling, desperate] Don’t stop. Please.',
    ],
  },
  hospital: {
    voice: 'alice',
    pitch: 1.14,
    lines: [
      '[bright, professional] Have you tried walking it off?',
      '[delighted] Good news! It’s a pretzel.',
      '[curt, bossy] Visiting hours are over!',
    ],
  },
  nursery: {
    voice: 'matilda',
    pitch: 1.18,
    lines: [
      '[sing-song, dazed] Class is over easy.',
      '[sing-song, clapping] Nap time!',
      '[bright, manic] Who wants toast?',
    ],
  },
  wedding: {
    voice: 'laura',
    pitch: 1.12,
    lines: [
      '[romantic, giddy] You may now kiss the bits.',
      '[ecstatic] I do! [flat] He did.',
      '[deadpan] That was quick.',
    ],
  },
  vegan: {
    voice: 'george',
    pitch: 0.9,
    lines: [
      '[polite waiter, dry] May contain Steve.',
      '[polite waiter, proud] Your salad, sir.',
      '[shrugging, dry] It ate plants. Same thing.',
    ],
  },
  church: {
    voice: 'lily',
    pitch: 1.06,
    crowd: 0.05,
    lines: [
      '[shouting, ecstatic gospel] Louder, sisters!',
      '[shouting, ecstatic gospel] We’re on fire tonight!',
      '[prim, calm] Hymn six, six, six, please.',
    ],
  },
  fireworks: {
    voice: 'callum',
    pitch: 1.05,
    lines: [
      '[coughs] [hoarse, satisfied] Worth it.',
      '[coughs] [hoarse] This is the smoking area.',
      '[hoarse, casual] Got a light?',
    ],
  },
  reactor: {
    voice: 'roger',
    pitch: 1.12,
    crowd: 0.022,
    lines: [
      '[bored, mouth full] Perfectly safe levels.',
      '[bored, proud] Zero days without incident.',
      '[casual, cheerful] Lunch?',
    ],
  },
  balloon: {
    voice: 'lily',
    pitch: 1.1,
    lines: [
      '[posh, concerned] You look thin, darling.',
      '[posh, tipsy] More champagne?',
      '[posh, apologetic] It’s not you. It’s gravity.',
    ],
  },
  stork: {
    voice: 'jessica',
    pitch: 1.55,
    lines: [
      '[screaming with joy] I’m driving!',
      '[giggling, shouting] Again! Again!',
      '[gleeful, shouting] Who needs a head?',
    ],
  },
  geese: {
    voice: 'daniel',
    radio: true,
    lines: [
      '[calm pilot, clipped] Nobody look down.',
      '[calm pilot, clipped] Still on schedule.',
      '[calm pilot, pleasantly surprised] I feel lighter.',
    ],
  },
  angels: {
    voice: 'bill',
    pitch: 1.2,
    lines: [
      '[strained, annoyed] Cupid, you idiot.',
      '[bored clerk] Heaven is closed.',
      '[strained, dry] Talk about close harmony.',
    ],
  },
  airliner: {
    voice: 'daniel',
    pitch: 1.12,
    radio: true,
    lines: [
      '[friendly announcement] Tea, or coffin?',
      '[calm announcement] We have begun our descent.',
      '[panicking, shouting] Please remain seated!',
    ],
  },
  sleigh: {
    voice: 'bill',
    pitch: 0.8,
    lines: [
      '[jolly Santa] Ho! Ho! [horrified] Holy sh—',
      '[furious, booming] Christmas is cancelled!',
      '[weeping] I can’t feel my sleigh.',
    ],
  },
  grotto: {
    voice: 'jessica',
    pitch: 1.5,
    lines: [
      '[sniffling child] He said ho. Then he said ow.',
      '[sad child] So… no pony then?',
      '[hopeful child] Can I keep the beard?',
    ],
  },
  gingerbread: {
    voice: 'will',
    pitch: 1.4,
    lines: [
      '[mouth full, chewing, blissful] I taste amazing.',
      '[sobbing] We’re a broken home!',
      '[screaming] Not the jam!',
    ],
  },
  snowmen: {
    voice: 'charlie',
    pitch: 1.12,
    lines: [
      '[confused, sniffing] I can smell carrot.',
      '[shocked] We have organs?',
      '[confused, shouting] Whose nose is this?',
    ],
  },
  tree: {
    voice: 'eric',
    pitch: 1.35,
    buzz: true,
    lines: [
      '[serene, blissful] All is calm. All is bright.',
      '[nervous] Who checked the lights?',
      '[grand, manic] I am the star!',
    ],
  },
  dinner: {
    voice: 'harry',
    pitch: 1.15,
    lines: [
      '[panicked host] Who’s for seconds?',
      '[groaning] I’m stuffed.',
      '[protective, hungry] That’s my leg. Save me some.',
    ],
  },
  workshop: {
    voice: 'liam',
    pitch: 1.48,
    lines: [
      '[manic, cheerful advert] Some assembly required!',
      '[manic, cheerful advert] Batteries not included!',
      '[stern shopkeeper] No refunds on Kevin.',
    ],
  },
};

const script = Object.entries(cast).flatMap(([venue, { lines, ...part }]) =>
  lines.map((text, i) => ({ id: 'line-' + venue + '-' + (i + 1), text, part })),
);

async function record({ id, text, part }) {
  await run('elevenlabs', [
    'text-to-speech',
    'convert',
    '--model-id',
    model,
    '--voice-id',
    voices[part.voice],
    '--voice-settings.stability',
    '0.3',
    '--text',
    text,
    '--retries',
    '2',
    '--output',
    booth + id + '.mp3',
  ]);
}

/** Two at a time is all the plan allows. */
async function session(queue) {
  for (let take = queue.pop(); take; take = queue.pop()) await record(take);
}

/** A smaller animal with the same diction, and what it speaks through. */
function throat(pitch, { radio, buzz }, pace = 1) {
  const chain = [
    'asetrate=' + Math.round(44100 * pitch),
    'aresample=44100',
    'atempo=' + (pace / pitch).toFixed(4),
    radio ? 'highpass=f=520,lowpass=f=2900' : 'highpass=f=95,lowpass=f=9000',
  ];
  if (buzz) chain.push('tremolo=f=31:d=0.62');
  return chain.join();
}

/** Trim the breath at both ends and close long pauses. */
function tighten(raw) {
  const block = samples(0.02);
  const peak = raw.reduce((most, n) => Math.max(most, Math.abs(n)), 0);
  const loud = [];
  for (let i = 0; i < raw.length; i += block)
    loud.push(raw.slice(i, i + block).some((n) => Math.abs(n) > peak * 0.045));
  const keep = loud.map((_, i) =>
    loud.slice(Math.max(0, i - 5), i + 6).some(Boolean),
  );
  const from = Math.max(0, loud.indexOf(true) - 1);
  const to = loud.lastIndexOf(true) + 4;
  const parts = [];
  for (let i = from; i < to; i++)
    if (keep[i]) parts.push(raw.slice(i * block, (i + 1) * block));
  const take = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    take.set(part, at);
    at += part.length;
  }
  return take;
}

/** Mix one voice in from a given sample on. */
function join(take, voice, from, level) {
  const end = Math.min(take.length, from + voice.length);
  for (let i = from; i < end; i++) take[i] += voice[i - from] * level;
}

function perform(file, part) {
  const { pitch = 1, crowd } = part;
  const slow = tighten(pcm(file, throat(pitch, part)));
  const pace = Math.max(1, slow.length / samples(longest));
  const say = (key) => tighten(pcm(file, throat(key, part, pace)));
  const lead = pace > 1 ? say(pitch) : slow;
  if (!crowd) return lead;
  // Three heads never quite agree on when to start.
  const others = [0.92, 1.09].map((shift) => say(pitch * shift));
  const take = new Float32Array(lead.length + samples(crowd * 2));
  join(take, lead, 0, 1);
  for (const [i, voice] of others.entries())
    join(take, voice, samples(crowd * (i + 1)), 0.62);
  return take;
}

function master({ id, text, part }) {
  const originalPath = booth + id + '.mp3';
  const take = perform(originalPath, part);
  const power = take.reduce((n, v) => n + v * v, 0) / take.length;
  const gain = 0.24 / Math.sqrt(power);
  for (let i = 0; i < take.length; i++) take[i] = Math.tanh(take[i] * gain);
  jaws[id] = mouth(take);
  return printMono(
    {
      id,
      prompt: text,
      model,
      voice: voices[part.voice],
      generator: 'ElevenLabs text-to-speech',
      generatedAt: '2026-12-23',
      originalPath,
      originalDuration: fixed(pcm(originalPath).length / rate),
    },
    take,
    'scripts/audio/victims.mjs',
    [],
    // Speech is dense enough to overshoot the usual ceiling once encoded.
    0.47,
  );
}

const jaws = {};
mkdirSync(booth, { recursive: true });
const again = new Set(process.argv.slice(2));
const missing = script.filter(
  ({ id }) => again.has(id) || !existsSync(booth + id + '.mp3'),
);
await Promise.all([session(missing), session(missing)]);
const prints = script.map(master);
writePrints(prints);
writeFileSync(
  'lib/game/mayhem/lines.json',
  JSON.stringify(jaws, null, 2) + '\n',
);
for (const { id, duration, bytes } of prints) console.log(id, duration, bytes);
