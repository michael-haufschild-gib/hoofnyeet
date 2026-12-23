import { expect, openArena, test, type Page } from './fixtures';

// Order of actual landing gestures on a 320px Farm run. Each trio fell in
// one clock tick. Before the fix the last baler pinned the horse in place
// for thirty more presses. Keep the timing independent of Playwright's CPU.
const hits = `
RLU RLU LUR RLU LUL LUL LUR LUR LRU RLU RUL RLU RUL LUR URL ULR
RUL RLU ULR RLU LUR URL LUL ULL LUR LUR RLU LUR LRU RUL RLU LRU
ULR RLU ULR LRU RLU RUL ULR LRU ULL ULL LUR LUR URL RLU LRU LRU
LRU LRU RUL LUR LRU URL LUR LRU URL URL LLU ULL LUR LUR LRU URL
ULR RLU RUL RLU URL LRU ULR RUL ULR RLU RUL RLU LUL LLU LUR LUR
URL RLU RLU RLU RUL LRU RUL ULR URL RLU ULR RLU LUR LUR ULL ULL
LUR LUR RUL LUR ULR LRU URL ULR LRU LRU RUL URL LRU LRU LUR RUL
LLU LLU LUR LUR LRU LRU ULR RUL URL RLU ULR RLU LUR URL ULR ULR
LUR RLU URL LRU
`
  .trim()
  .split(/\s+/);
const arrows = new Map([
  ['L', 'ArrowLeft'],
  ['U', 'ArrowUp'],
  ['R', 'ArrowRight'],
]);

async function advance(page: Page, ms: number, until = '') {
  return page.evaluate(
    async ({ ms, until }) => {
      const path = '/lib/game/session/frame-loop.ts';
      const {
        advanceFrame,
      }: typeof import('../../lib/game/session/frame-loop') = await import(
        path
      );
      const c = window.__hoof;
      c.exporting = false;
      try {
        for (let i = 0; i < 100; i++) {
          advanceFrame(c, c.last + ms);
          if (!until || c.state.phase === until) break;
        }
      } finally {
        c.exporting = true;
      }
      const s = c.snapshot(),
        w = c.state.wreck,
        show = w?.show;
      return {
        phase: s.phase,
        distance: s.distance,
        gap: s.jump.center - s.x,
        speed: s.speed,
        x: w?.focusX,
        height: -(w?.focusY ?? 0),
        stopped: !!show?.stomp,
        time: w?.time,
        shoe: show?.stomp?.strike,
        bounces: show?.bounces,
        punch: show?.antics?.punchTaps,
        gas: show?.antics?.fartTaps,
        splat: c.state.special?.use,
      };
    },
    { ms, until },
  );
}

async function farm(page: Page) {
  const errors = await openArena(page);
  await page.evaluate(async () => {
    const c = window.__hoof;
    c.startRun('quick');
    if (!c.run) throw Error('No run');
    Object.assign(c.run, {
      seed: 337455602,
      world: 'farm',
      ability: 'spring',
      passives: [],
    });
    await c.launch();
    c.setExporting(true);
    cancelAnimationFrame(c.raf);
    c.last = performance.now();
  });
  let read = await advance(page, 98, 'runup');
  await page.keyboard.down('ArrowRight');
  for (let i = 0; i < 90 && read.gap > read.speed / 60; i++)
    read = await advance(page, read.gap > 75 ? 97 : 1000 / 60);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.up('ArrowRight');
  await advance(page, 97, 'flight');
  const landing = await advance(page, 96, 'landing');
  expect(landing.phase).toBe('landing');
  // Every attraction in the way costs her a few frames of hit-stop.
  expect(landing.distance).toBeCloseTo(461.2, 0);
  return { errors, landing };
}

test('mashing all three keys carries Buttercup through the baler and into the last skips', async ({
  page,
}) => {
  const { errors, landing } = await farm(page);
  let last = landing;
  let late = 0;
  for (const combo of hits) {
    for (const hand of combo)
      await page.keyboard.press(arrows.get(hand) ?? hand);
    const now = await advance(page, 81);
    if ((last.time ?? 0) > 14.3) {
      expect(now.x).toBeGreaterThan(last.x ?? 0);
      late++;
    }
    last = now;
  }
  expect(late).toBeGreaterThan(7);
  expect(last.distance - landing.distance).toBeGreaterThan(1200);
  expect(last.bounces).toBe(10);
  expect(last.punch).toBeGreaterThan(95);
  expect(last.gas).toBeGreaterThan(95);
  expect(last.splat).toBe(hits.length);
  const finish = await advance(page, 75, 'results');
  expect(finish.phase).toBe('results');
  expect(finish.shoe?.energy).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

async function coast(page: Page, play: boolean) {
  const { errors, landing } = await farm(page);
  let frame = landing,
    shots = 0,
    apices = 0,
    high = 0,
    samples = 0;
  let peak = 0,
    trough = 0,
    fired = -2;
  const pads = ['ArrowLeft', 'ArrowRight', 'ArrowUp'];
  while (frame.phase === 'landing' && !frame.stopped && samples < 210) {
    const t = frame.time ?? 0;
    const h = frame.height;
    if (h >= 120) high++;
    trough = Math.min(trough, h);
    if (h >= 170 && h > trough + 70) peak = Math.max(peak, h);
    if (peak && h < peak - 65) {
      apices++;
      peak = 0;
      trough = h;
    }
    if (play && h >= 182 && t - fired > 1.03 && shots < 9) {
      await page.keyboard.press(pads[shots % pads.length]!);
      fired = t;
      shots++;
    }
    samples++;
    frame = await advance(page, 65);
  }
  expect(errors).toEqual([]);
  expect(frame.stopped).toBe(true);
  return {
    apices,
    high: high / samples,
    shots,
    seconds: frame.time ?? 0,
    distance: frame.distance - landing.distance,
    bounces: frame.bounces ?? 0,
    splat: frame.splat ?? 0,
  };
}

test('a good trampoline jump keeps rebounding hands off, and three midair moves carry it farther', async ({
  page,
}) => {
  const idle = await coast(page, false);
  const flying = await coast(page, true);
  const trace = JSON.stringify({ idle, flying });
  expect(idle.apices, trace).toBeGreaterThanOrEqual(3);
  expect(idle.high, trace).toBeGreaterThan(0.58);
  expect(idle.bounces).toBe(0);
  expect(idle.splat).toBe(0);
  expect(idle.distance).toBeGreaterThan(200);
  expect(flying.shots, trace).toBeGreaterThanOrEqual(6);
  expect(flying.splat).toBe(Math.floor(flying.shots / 3));
  expect(flying.seconds).toBeGreaterThan(idle.seconds);
  expect(flying.distance, trace).toBeGreaterThan(idle.distance * 1.35);
  expect(flying.high, trace).toBeGreaterThan(0.62);
});
