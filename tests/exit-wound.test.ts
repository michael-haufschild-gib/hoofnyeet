import test from 'node:test';
import assert from 'node:assert/strict';
import type { CarnageCue } from '../lib/game/catalogue/escalation';
import { hatch, glass } from '../lib/game/effects/escape/incident';
function thump(at: number, seed: number, power = 2): CarnageCue {
  return {
    at,
    world: 'office',
    kind: 'impact',
    seed,
    power,
    id: 'snap' + seed,
    x: 10,
    y: 50,
  };
}

void test('a sticky close-up uses real hard impacts and never teleports along the glass in a pile-up', () => {
  const first = thump(0, 18),
    after = thump(2.6, 25);
  const cues = [
    thump(-1, 5, 0.44),
    first,
    thump(0.1, 2),
    thump(0.48, 23),
    after,
    thump(3, 60),
  ];
  const early = glass(cues, 0.25);
  assert.equal(early?.cue, first);
  assert.equal(glass(cues, 0.81)?.cue, first);
  assert.equal(glass(cues, 2.5), undefined);
  assert.equal(glass(cues, 2.61)?.cue, after);
  assert.deepEqual(glass(cues, 0.25), early);
  assert.equal(glass(cues, -0.01), undefined);
  assert.equal(glass([thump(0, 88, 1)], 0), undefined);
  assert.equal(glass([{ ...first, kind: 'landing' }], 0), undefined);
  assert.equal(glass(cues, 7.44), undefined);
});

void test('different passengers hit the lens, grow legs and scamper off, clear of the landing controls', () => {
  const cast = new Set<string>();
  for (let seed = 1; seed <= 144; seed++) {
    const cue = thump(0.32, seed);
    const early = glass([cue], 0.34),
      middle = glass([cue], 1.27),
      late = glass([cue], 2.61);
    if (!early || !middle || !late)
      assert.fail('Expected an intact 2.3 s escape');
    const place = (q: typeof middle) =>
      hatch(q, { w: 390, h: 727, zoom: 0.57, world: { x: 40, y: 284 } });
    const peak = place(middle);
    cast.add(peak.part);
    // Portrait tracks the zoomed wreck by the right rail.
    assert.ok(
      peak.x + peak.size * 0.75 < 390 * 0.48,
      'Runner must clear the magnifier',
    );
    assert.ok(peak.x < 102 || peak.x > 288);
    assert.ok(peak.y > 190 && peak.y < 505);
    assert.ok(peak.size > 48);
    assert.ok(peak.size > place(early).size * 1.55);
    assert.ok(place(late).x < 0 || place(late).x > 390);
    assert.deepEqual(place(middle), peak);
  }
  assert.deepEqual([...cast].sort(), [
    'brain',
    'eyeball-right',
    'heart',
    'tooth',
  ]);
});

void test('a sideways skid and the scripted breakup cannot claim the glass before a genuine rupture', () => {
  const smash = thump(0.05, 41);
  smash.contact = { grade: 1, nx: 0, ny: 1, slide: 36, speed: 0.34 };
  const early = [smash, thump(0.14, 8)];
  assert.equal(glass(early, 0.19, true), undefined);
  const hit = thump(1.24, 12),
    end = thump(13, 34);
  hit.contact = { grade: 3, nx: 0, ny: 1, slide: 3, speed: 29, glass: true };
  end.contact = hit.contact;
  const cues = [...early, hit, thump(2.6, 15), end];
  assert.equal(glass(cues, 1.37, true)?.cue, hit);
  assert.equal(glass(cues, 2.79, true)?.cue, hit);
  assert.equal(glass(cues, 6, true), undefined);
  assert.equal(glass(cues, 13.31, true)?.cue, end);
  assert.equal(glass(cues, 1.37, true)?.cue, hit);
});
