import assert from 'node:assert/strict';
import test from 'node:test';
import { CATASTROPHES } from '../lib/game/catalogue/catastrophes';
import type { CarnageCue } from '../lib/game/catalogue/escalation';
import type { CrashFrame } from '../lib/game/catalogue/wreck';
import { AFTERMATHS } from '../lib/game/catalogue/landing-timeline';
import { CrashWorld, initPhysics } from '../lib/game/crash';
import { eggOn, quiet } from '../lib/game/catalogue/encores/antics';
import { heckle } from '../lib/game/crash/comedy/heckle';
import { CarnageLog } from '../lib/game/crash/log';
import { STEP } from '../lib/game/simulation';
import { until } from './support/encore';
import { drop } from './support/landing';

function show(
  version: number,
  pad?: 'primary' | 'secondary' | 'both',
  end = 13,
  landing: 'cartwheel' | 'ballet' = 'cartwheel',
  observe?: (frame: CrashFrame) => void,
) {
  const { state, wreck: fixture } = drop({
    version,
    seed: 2634700047,
    speed: 810,
    quality: 0.91,
    catches: 2,
  });
  fixture.dispose();
  state.disaster = 0;
  state.landing = landing;
  const arena = new CrashWorld(state);
  const lines: { time: number; text: string; contact?: number }[] = [];
  try {
    for (let i = 0; i < 120 * end; i++) {
      if (pad && i % 42 === 12) {
        const alternating = i % 84 === 12 ? 'primary' : 'secondary';
        arena.action(pad === 'both' ? alternating : pad);
      }
      arena.step(STEP);
      arena.drain();
      const w = arena.snapshot();
      observe?.(w);
      if (w.caption === lines.at(-1)?.text) continue;
      const cue = w.carnage?.cues.findLast((c) => !!c.contact);
      const contact = cue?.at === w.time ? cue.contact?.grade : undefined;
      lines.push({ time: w.time, text: w.caption, contact });
    }
    return lines;
  } finally {
    arena.dispose();
  }
}

void test('the Farm press gets one line while on stage. The two pianos keep theirs', async () => {
  await initPhysics();
  const press = CATASTROPHES.farm[0];
  if (!press) assert.fail('Missing baler');
  const script = AFTERMATHS.cartwheel;
  const lines = show(10, 'secondary');
  const trap = lines.filter((l) => l.text === press.punchline);
  assert.equal(trap.length, 1);
  const first = trap[0];
  if (!first) assert.fail('The baler lost its line');
  assert.ok(Math.abs(first.time - press.beat) < STEP);
  for (const text of [script.warning, script.arrival, script.verdict]) {
    const index = lines.findIndex((l) => l.text === text);
    const line = lines[index];
    if (!line) assert.fail(text);
    assert.ok((lines[index + 1]?.time ?? 13) - line.time > 1.25, text);
  }
  assert.equal(new Set(lines.map((l) => l.text)).size, lines.length);
  assert.equal(
    lines.some((l) => l.text === AFTERMATHS.dignified.verdict),
    false,
    'a stray helmet and a chorus ghost cannot steal the last word',
  );
  const old = show(9, 'secondary');
  assert.equal(old.filter((l) => l.text === press.punchline).length, 3);
});

void test('the first paid swings belong to the actual crew instead of repeating a generic dance call', async () => {
  await initPhysics();
  const lines = show(10, 'primary', 6);
  const early = lines.find((l) => l.text.endsWith('+300'));
  const next = lines.find((l) => l.text.endsWith('+600'));
  assert.match(early?.text ?? '', /EGG|OMELETTE/);
  assert.doesNotMatch(next?.text ?? '', /SWING YOUR PARTNER/);
  assert.equal(next?.text.endsWith('+600'), true);
});

void test('winning through a detonation and an automatic rider keeps the villain’s last word over a paid swing', async () => {
  await initPhysics();
  const { wreck: arena } = drop({
    version: 10,
    boss: true,
    world: 'moon',
    ability: 'dynamite',
    flips: 2,
  });
  try {
    for (let i = 0; i < 144; i++) {
      if (i === 19) arena.action('secondary');
      arena.step(STEP);
      arena.drain();
    }
    assert.equal(arena.snapshot().bossHits, 1);
    arena.action('primary');
    const first = arena.snapshot();
    assert.equal(first.bossHits, 2);
    assert.equal(first.show?.polka?.friend, 'moonique');
    assert.match(first.caption, /\+300/);
    assert.doesNotMatch(first.caption, /TITS/);
    until(arena, 2.79);
    arena.action('primary');
    const receipt = arena.snapshot();
    assert.equal(receipt.bossHits, 3);
    assert.equal(receipt.show?.calls, 2);
    assert.equal(receipt.show?.polka?.chain, 2);
    assert.match(receipt.caption, /TITS.*\+600/);
    for (let i = 0; i < 137; i++) {
      if (i === 36) arena.action('secondary');
      arena.step(STEP);
      arena.drain();
    }
    assert.equal(arena.snapshot().caption, receipt.caption);
    for (let i = 0; i < 86; i++) {
      arena.step(STEP);
      arena.drain();
    }
    const later = arena.snapshot();
    assert.equal(later.show?.calls, 2);
    assert.doesNotMatch(later.caption, /MILKY WAY/);
  } finally {
    arena.dispose();
  }
});

void test('one rider award attached to a boss cannot come back as a second announcement', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({ version: 10, world: 'moon' });
  t.after(() => wreck.dispose());
  const open = wreck.snapshot().show;
  if (!open?.antics) assert.fail('Missing active crew');
  const log = new CarnageLog(state, wreck);
  const polka = {
    index: 0,
    friend: 'moonique' as const,
    at: 0.1,
    chain: 1,
    bodyId: 7,
    leadId: 8,
  };
  wreck.elapsed = polka.at;
  log.announce('OLD RIDER +300');
  wreck.elapsed = 0.21;
  log.bossHit = { at: wreck.elapsed, hits: 3, id: 0 };
  const show = { ...open, polka };
  const last = log.commentary(show);
  assert.match(last, /TITS.*\+300/);
  wreck.elapsed = 1.9;
  assert.equal(log.commentary(show), last);
  log.announce('NEW RIDER +600');
  assert.equal(log.commentary(show), 'NEW RIDER +600');
});

void test('a score stays readable through disassembly, spring release and the trap', async () => {
  await initPhysics();
  const lines = show(10, 'primary', 2);
  const paid = lines.find((l) => l.text.includes('+300'));
  if (!paid) assert.fail('Missing paid partner');
  assert.equal(lines.at(-1)?.text, paid.text);
});

void test('a boost triggered by alternating fingers cannot hide the points earned by the other hand', async () => {
  await initPhysics();
  const lines = show(10, 'both', 1.5);
  const partner = lines.find((l) => l.text.includes('+300'));
  if (!partner) assert.fail('Missing partner');
  assert.equal(lines.at(-1)?.text, partner.text);
});

function track(pad?: 'secondary') {
  const road: number[][] = [];
  const jaw: (CrashFrame['bodies'][number] | undefined)[] = [];
  const blows: CarnageCue[] = [];
  const lines = show(10, pad, 13, 'cartwheel', (frame) => {
    road.push([frame.focusX, frame.focusY, frame.havoc]);
    jaw.push(frame.bodies.find((body) => body.id === frame.headId));
    for (const cue of frame.carnage?.cues ?? [])
      if (cue.contact && cue.at === frame.time) blows.push(cue);
  });
  return { lines, road, jaw, blows };
}

void test('fresh hand and damage both affect the low-priority retort, without changing the physics', async (t) => {
  await initPhysics();
  const right = track('secondary');
  const idle = track();
  const idleLines = new Set(idle.lines.map((l) => l.text));
  const quips = right.lines.filter((l) => !idleLines.has(l.text));
  assert.ok(quips.length >= 2, JSON.stringify(quips));
  for (const q of quips) {
    assert.ok((q.contact ?? 0) > 0 && q.text.length <= 39, q.text);
  }
  assert.ok(new Set(quips.map((q) => q.contact)).size >= 2);
  // A fart can move the loose jaw and change when it hits the road.
  // It still cannot alter the driver's route or pay for another bounce.
  assert.deepEqual(right.road, idle.road);
  assert.notDeepEqual(right.jaw, idle.jaw);

  // Isolate the commentary by replaying both inputs with only that voice
  // muted. Keep every contact including ones that never reached the strip.
  t.mock.method(CarnageLog.prototype, 'heckle', () => {});
  for (const [normal, pad] of [
    [right, 'secondary'],
    [idle, undefined],
  ] as const) {
    const muted = track(pad);
    assert.notDeepEqual(muted.lines, normal.lines);
    assert.deepEqual(muted.road, normal.road);
    assert.deepEqual(muted.jaw, normal.jaw);
    assert.deepEqual(muted.blows, normal.blows);
    for (const line of normal.lines) {
      const blow = muted.blows.findLast((hit) => hit.at === line.time);
      assert.equal(blow?.contact?.grade, line.contact);
    }
  }
});

void test('a pirouette cannot award fictional tens over the live judges', async () => {
  await initPhysics();
  const ballet = show(10, undefined, 5, 'ballet');
  assert.equal(
    ballet.find((line) => line.time > 2.5)?.text,
    'BREAK A LEG. FUCK IT, ALL FOUR.',
  );
  assert.equal(
    show(9, undefined, 4, 'ballet').at(-1)?.text,
    AFTERMATHS.ballet.warning,
  );
});

void test('the moving glove, the fart demon and a spent hand each have distinct reactions to the three forces', () => {
  const fresh = new Set<string>();
  const punched = eggOn(quiet, 'primary', 10, false);
  const gassed = eggOn(punched, 'secondary', 10.14, false);
  const paid = eggOn(quiet, 'primary', 10.14, true);
  const seen = new Set<string>();
  for (const grade of [1, 2, 3] as const) {
    const plain = heckle(grade, quiet, 10.3, 79, fresh);
    assert.equal(heckle(grade, paid, 10.3, 79, fresh), plain);
    assert.equal(heckle(grade, gassed, 11, 79, fresh), plain);
    assert.equal(
      heckle(grade, gassed, 10.84, 79, fresh),
      heckle(grade, gassed, 10.3, 79, fresh),
    );
    assert.equal(heckle(grade, punched, 10.52, 79, fresh), plain);
    for (const hands of [quiet, punched, gassed]) {
      for (let i = 0; i < 3; i++) {
        const spoken = heckle(grade, hands, 10.3, 79, seen);
        if (!spoken) assert.fail('Ran out of lines early');
        assert.ok(spoken.length <= 39);
        seen.add(spoken);
      }
      assert.equal(heckle(grade, hands, 10.3, 178, seen), undefined);
    }
  }
  assert.equal(seen.size, 27);
});

void test('closing acts keep the strip when late debris lands on a stopped horse', async (t) => {
  await initPhysics();
  const { state, wreck } = drop({ version: 10 });
  t.after(() => wreck.dispose());
  const open = wreck.snapshot().show;
  if (!open?.bank) assert.fail('Missing active bank');
  const log = new CarnageLog(state, wreck);
  log.mark('after-arrival');
  const opening = log.caption;
  const blow = log.gore('impact', 0, 0, 1);
  blow.contact = { grade: 3, nx: 0, ny: 1, speed: 30, slide: 1 };
  log.heckle({ ...open, bank: { ...open.bank, state: 'banked' } });
  assert.equal(log.caption, opening);
  log.heckle(open);
  assert.notEqual(log.caption, opening);
});

void test('the spring gets one opening line while its release still kicks on time', async (t) => {
  await initPhysics();
  for (const version of [9, 10]) {
    const { wreck } = drop({ version, ability: 'spring' });
    t.after(() => wreck.dispose());
    const opening = wreck.snapshot().caption;
    until(wreck, 0.21);
    assert.equal(
      wreck.drain().some((e) => e.sound === 'rebound'),
      false,
    );
    until(wreck, 0.23);
    assert.equal(wreck.drain().filter((e) => e.sound === 'rebound').length, 1);
    assert.equal(wreck.snapshot().caption, 'SPINAL TAP. THE SEQUEL.');
    assert.equal(
      opening,
      version === 9 ? 'YOUR SPINE IS BUFFERING…' : wreck.snapshot().caption,
    );
  }
});

void test('the toilet warning opens with the drain and its spout cannot erase a paid rider', async (t) => {
  await initPhysics();
  const { wreck } = drop({
    version: 10,
    ability: 'flush',
    passives: ['lifering'],
    world: 'vault',
    seed: 117246,
  });
  t.after(() => wreck.dispose());
  const opening = wreck.snapshot().caption;
  until(wreck, 0.26);
  wreck.action('primary');
  const rider = wreck.snapshot().caption;
  assert.match(rider, /\+300/);
  wreck.drain();
  until(wreck, 0.81);
  assert.ok(wreck.drain().some((e) => e.sound === 'water'));
  assert.equal(wreck.snapshot().caption, rider);
  assert.match(opening, /TOILET/);
});
