import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { BOSS_SOUNDS } from '../lib/game/catalogue/escalation';
import { WORLDS } from '../lib/game/content';
import { soundPlan } from '../lib/game/audio/samples';
import {
  EFFECT_AUDIO,
  MUSIC_AUDIO,
  soundPriority,
  eventAudio,
  verdictSound,
  levelAudio,
} from '../lib/game/catalogue/audio-assets';

const signatures = new Set([
  'glue-pop',
  'death-bell',
  'blood-vault',
  'rooster-cut',
  'boot-birth',
  'planet-fart',
]);
const common = EFFECT_AUDIO.filter(
  (id) => !signatures.has(id) && id !== 'boot-cluck' && id !== 'hen-riot',
);

void test('a venue keeps its own punchline and releases other signature samples across every loadout', () => {
  for (const { id: world } of WORLDS)
    for (const boss of [false, true])
      for (const gear of [undefined, [], ['piano']]) {
        const files = levelAudio(
          world,
          boss,
          gear && { mode: 'quick', equipment: gear },
        );
        const own = BOSS_SOUNDS[world];
        const sig = files.filter((id) => signatures.has(id));
        assert.deepEqual(sig, signatures.has(own) ? [own] : [], world);
        assert.ok(
          files.some((id) => id === own),
          world + ' has no boss sample',
        );
        const { discard } = soundPlan(world, files);
        assert.deepEqual(
          new Set(discard.filter((id) => signatures.has(id))),
          new Set([...signatures].filter((id) => id !== own)),
          world,
        );
        for (const sound of sig) {
          assert.deepEqual(eventAudio({ kind: 'crunch', sound, x: 0, y: 0 }), [
            sound,
          ]);
          assert.ok(soundPriority(sound) >= 2);
        }
      }
});

void test('the level preload catalog covers every bundled effect and only the selected music', () => {
  const manifest = JSON.parse(
    readFileSync(
      new URL('../public/audio/manifest.json', import.meta.url),
      'utf8',
    ),
  );
  const delivered = manifest.artifacts as {
    id: string;
    filename: string;
    kind: string;
  }[];
  assert.deepEqual(
    new Set(delivered.map((a) => a.id)),
    new Set([...EFFECT_AUDIO, ...MUSIC_AUDIO]),
  );
  for (const asset of delivered)
    assert.ok(
      statSync(new URL(`../public/audio/${asset.filename}`, import.meta.url))
        .size > 100,
    );
  for (const world of [
    'farm',
    'candy',
    'carnival',
    'office',
    'moon',
    'afterlife',
  ] as const) {
    const normal = levelAudio(world, false),
      boss = levelAudio(world, true);
    assert.equal(new Set(normal).size, normal.length);
    assert.ok(common.every((id) => normal.includes(id)));
    assert.deepEqual(
      normal.filter((id) =>
        MUSIC_AUDIO.includes(id as (typeof MUSIC_AUDIO)[number]),
      ),
      [world],
    );
    assert.equal(boss.length, normal.length);
    assert.equal(boss.includes(world), false);
    assert.ok(common.every((id) => boss.includes(id)));
    assert.equal(
      boss.at(-1),
      `boss-act${world === 'farm' || world === 'candy' ? 1 : world === 'carnival' || world === 'office' ? 2 : 3}`,
    );
  }
});
void test('live and recorded event mapping never requests a nonexistent event filename', () => {
  for (const kind of [
    'tap',
    'jump',
    'bounce',
    'flap',
    'flip',
    'ring',
    'glide',
    'land',
    'count',
    'record',
    'crunch',
    'ghost',
  ] as const)
    assert.equal(eventAudio({ kind, x: 0, y: 0 }).length, 1);
  assert.deepEqual(eventAudio({ kind: 'glide', x: 0, y: 0 }), ['wind']);
  assert.deepEqual(
    eventAudio({ kind: 'crunch', sound: 'unknown-legacy-cue', x: 0, y: 0 }),
    [],
  );
  assert.deepEqual(
    eventAudio({
      kind: 'flap',
      x: 0,
      y: 0,
      propulsion: { x: 0, y: 0, angle: 0, vx: 1, vy: 0, power: 1 },
    }),
    ['squish', 'flap'],
  );
});

void test('a failed Quick or insured retry gets the raspberry, even with tries left', () => {
  assert.equal(verdictSound('won', true), 'lose');
  assert.equal(verdictSound('briefing', false), 'lose');
  assert.equal(verdictSound('lost', false), 'lose');
  assert.equal(verdictSound('won', false), 'win');
  assert.equal(verdictSound('pitstop', false), 'win');
  assert.equal(verdictSound(undefined, true), 'lose');
});
