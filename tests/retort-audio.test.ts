import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { casting } from '../lib/game/acts/casting';
import { LiveMix, recordedSet } from '../lib/game/audio/live-mix';
import {
  injuryBank,
  isRetort,
  wipeouts,
} from '../lib/game/crash/injury/catalogue';
import { createGame, type GameEvent } from '../lib/game/game-state';
import { courseMedia } from '../scripts/vite/course-media';
import { studio } from './support/studio';

function read(path: string) {
  return readFileSync(new URL('../' + path, import.meta.url));
}

type Performance = { bones: { prop: { translate: { time: number }[] } } };
type Sound = {
  id: string;
  peakDBFS: number;
  meanDBFS: number;
  duration: number;
  mix: { source: string; sha256: string; hit: number; kick: number };
};

void test('each outside action has a distinct ElevenLabs take and an accent on its own prop contact', () => {
  const ledger: {
    id: string;
    generator: string;
    originalPath: string;
    sha256: string;
  }[] = JSON.parse(read('assets/audio/retorts/recordings.json').toString());
  const { artifacts }: { artifacts: Sound[] } = JSON.parse(
    read('public/audio/manifest.json').toString(),
  );
  const answers = artifacts.filter((t) => isRetort(t.id));
  assert.equal(ledger.length, 30);
  assert.equal(answers.length, 30);
  assert.equal(new Set(answers.map((t) => t.mix.sha256)).size, 30);
  assert.equal(new Set(ledger.map((t) => t.sha256)).size, 30);
  for (const id of wipeouts) {
    const { animations }: { animations: Record<string, Performance> } =
      JSON.parse(
        read('assets/source-art/wipeouts/rigs/' + id + '.json').toString(),
      );
    for (const move of ['recoil', 'belch']) {
      const name = move + '-' + id;
      const take = ledger.find((t) => t.id === name) ?? assert.fail(name);
      const recording = answers.find((t) => t.id === name) ?? assert.fail(name);
      assert.equal(take.generator, 'ElevenLabs Sound Effects');
      assert.equal(take.originalPath, recording.mix.source);
      assert.equal(
        createHash('sha256').update(read(take.originalPath)).digest('hex'),
        take.sha256,
      );
      assert.ok(recording.duration >= 0.35 && recording.duration <= 0.45, name);
      assert.ok(recording.meanDBFS >= -23 && recording.meanDBFS <= -16, name);
      assert.equal(recording.mix.hit, 0);
      const cut = recording.mix.kick;
      assert.ok(cut >= 100 && cut <= 300, name);
      assert.ok(
        animations[move]?.bones.prop.translate.some(
          ({ time }) => Math.round(time * 1000) === cut,
        ),
        name,
      );
    }
  }
});

void test('a round transfers one selected injury bank, with no late responses in Gentle or on archived routes', () => {
  const { injuries } = courseMedia();
  assert.equal(injuries.length, 15);
  for (const id of wipeouts) {
    const bill = { ...casting(592, 0, 11), wipeout: id };
    const local = new LiveMix('farm', false, undefined, bill);
    const expected = injuryBank(id);
    const files = local.incidental(11);
    const selected = injuries.filter(({ lengths }) =>
      lengths.some(([key]) => files.includes(key)),
    );
    const bank = selected[0] ?? assert.fail(id);
    assert.equal(selected.length, 1);
    assert.deepEqual(
      bank.lengths.map(([key]) => key),
      expected,
    );
    assert.deepEqual(
      bank.source,
      Buffer.concat(
        expected.map((key) => read('public/audio/' + key + '.mp3')),
      ),
    );
    assert.ok(bank.source.length < 10 * 1024, id);
    for (const other of [local.incidental(11, true), local.incidental(10)])
      assert.ok(expected.every((key) => !other.includes(key)));
  }
});

function sound(id: string): GameEvent {
  return { kind: 'crew', x: 0, y: 0, value: 1, sound: id };
}

void test('a recorded airbag displaces the generic boost in either order and a seek restores the ordinary sound', async () => {
  const { audio, context } = await studio();
  const keys = [
    'recoil-pilot',
    'belch-pilot',
    'pig-turbo',
    'whoop',
    'boing',
    'sole-heel',
  ];
  const buffers = new Map(keys.map((key) => [key, { duration: 1 }]));
  Object.assign(audio, { buffers });
  const heard = () =>
    context.live().map((s) => keys.find((k) => buffers.get(k) === s.buffer));
  audio.event(sound('pig-turbo'));
  assert.deepEqual(heard(), ['pig-turbo']);
  context.advance(0.04);
  audio.event(sound('recoil-pilot'));
  audio.event(sound('boing'));
  audio.event(sound('whoop'));
  context.advance(0.024);
  assert.deepEqual(heard(), ['recoil-pilot']);
  audio.event(sound('sole-heel'));
  assert.deepEqual(heard(), ['recoil-pilot', 'sole-heel']);
  audio.reset();
  context.advance(0.024);
  audio.event(sound('belch-pilot'));
  audio.event(sound('pig-turbo'));
  assert.deepEqual(heard(), ['belch-pilot']);
  context.advance(0.25);
  audio.event(sound('whoop'));
  assert.deepEqual(heard(), ['belch-pilot', 'whoop']);
  audio.reset();
  context.advance(0.024);
  audio.event(sound('recoil-pilot'));
  audio.reset();
  context.advance(0.024);
  audio.event(sound('boing'));
  assert.deepEqual(heard(), ['boing']);
  audio.dispose();
});

void test('replaying a single belch does not pull in the second button or other injury banks', () => {
  const s = createGame();
  const events = [sound('belch-pilot')];
  const loud = recordedSet(events, s);
  assert.ok(loud.files.includes('belch-pilot'));
  assert.ok(!loud.files.includes('recoil-pilot'));
  assert.ok(!recordedSet(events, s, true).files.some(isRetort));
});
