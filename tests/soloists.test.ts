import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import {
  encoreSoloist,
  phrasing,
  PROGRAMMES,
  soloAudio,
  soloBank,
  soloistAt,
  type Soloist,
} from '../lib/game/acts/soloists';
import { mouthful, soloCue } from '../lib/game/catalogue/encores/chorus';
import { recital } from '../lib/game/catalogue/encores/recital';
import { ROLLOUT_RATE } from '../lib/game/catalogue/encores/link';

const ids = Object.keys(PROGRAMMES) as Soloist[];

void test('every programme has a face, two lines and two recordings on disk', () => {
  for (const id of ids) {
    const { face, lines } = PROGRAMMES[id];
    assert.equal(lines.length, 2, id);
    assert.ok(existsSync(`public/arcade/solo-${face}.webp`), face);
    for (const take of soloBank(id)) assert.ok(soloAudio.includes(take), take);
    for (const take of soloBank(id))
      assert.ok(existsSync(`public/audio/${take}.mp3`), take);
  }
});

void test('the same face stays away for the next four shows', () => {
  const recent: { soloist: Soloist }[] = [];
  const seen = new Set<Soloist>();
  for (let i = 0; i < 80; i++) {
    const soloist = encoreSoloist(Math.imul(i + 1, 48271), i % 4, recent);
    const faces = recent
      .slice(0, 4)
      .map((bill) => PROGRAMMES[bill.soloist].face);
    assert.ok(!faces.includes(PROGRAMMES[soloist].face), `show ${i}`);
    recent.unshift({ soloist });
    seen.add(soloist);
  }
  assert.equal(seen.size, ids.length);
});

void test('the mouth is shut by the guest before the second line begins', () => {
  for (const id of ids) {
    const { shut, open } = mouthful(8.56);
    assert.ok(shut < open, id);
    assert.ok(soloCue(8.56, id, 1) < shut, id);
    assert.ok(soloCue(8.56, id, 2) > shut, id);
  }
});

void test('the balloon holds the line that is being sung and nothing else', () => {
  const soloist = soloistAt(12, 0);
  const curtain = 8.56;
  const at = (time: number, extra: object = {}) =>
    recital({
      bill: { soloist },
      wreck: { time, show: { curtain, ...extra } },
    });
  for (const line of [1, 2] as const) {
    const cue = soloCue(curtain, soloist, line);
    assert.equal(
      at(cue - 0.01)?.text === PROGRAMMES[soloist].lines[line - 1],
      false,
    );
    const words = at(cue + 0.1 * ROLLOUT_RATE);
    assert.equal(words?.text, PROGRAMMES[soloist].lines[line - 1]);
    assert.ok(phrasing(soloist, line).mouth.length > 10);
  }
  const cue = soloCue(curtain, soloist, 1) + 0.15;
  assert.equal(at(cue, { stomp: { at: cue } }), undefined);
  assert.equal(at(cue, { duet: true }), undefined);
  assert.equal(at(30), undefined);
});
