import { quickCountdown } from './inputs';
import { expect, openArena, type Page } from './fixtures';

// Preview the mounted card once to locate real targets. Reuse the exact
// course and viewport on both sides of the last wreck frame.
export async function course(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await openArena(page);
  await page.evaluate(async () => {
    const c = window.__hoof;
    await c.start('farm');
    c.setExporting(true);
    const path = '/lib/game/run.ts';
    const { newRun }: typeof import('../../lib/game/run') = await import(path);
    c.run = { ...newRun('tour'), status: 'pitstop' };
    if (!c.physics) throw Error('Course did not load');
    Object.assign(c.state, {
      launched: true,
      distance: 1234,
      flightDistance: 345,
      phase: 'results',
    });
    const world = new c.physics(c.state);
    const frame = world.snapshot();
    world.dispose();
    c.state.wreck = {
      ...frame,
      time: 19,
      show: {
        bounces: 10,
        perfect: 10,
        waiting: [],
        calls: 3,
        volunteers: 0,
        bank: {
          turn: 10,
          state: 'banked',
          untimed: true,
          pot: 0,
          closedAt: 12,
          paid: 11000,
        },
      },
    };
    // Give Replay real frames. An empty incident ignores replay requests.
    c.frames = [0, 19].map((time) => ({ ...c.state, phase: 'landing', time }));
    c.recordTime = 19;
    c.newStamps = ['farm:flight'];
    c.screen = 'results';
    c.publish();
    await document.fonts.ready;
  });
  await expect(page.locator('.verdict-stage')).toBeVisible();
  return errors;
}

export async function location(page: Page, name: RegExp) {
  const button = page.getByRole('button', { name });
  const b = await button.boundingBox();
  if (!b) throw Error('Missing ' + name.source);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

export async function stage(page: Page, results: boolean) {
  await page.evaluate((results) => {
    const c = window.__hoof;
    c.state.phase = results ? 'results' : 'landing';
    c.screen = results ? 'results' : 'game';
    c.publish();
  }, results);
  await page.waitForSelector(results ? '.verdict-stage' : '.play-controls', {
    state: 'attached',
  });
}

export function press(page: Page, touch: boolean) {
  return ({ x, y }: { x: number; y: number }) =>
    touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
}

/** A real failed course with three paid paddles, two taps and no turns. */
export async function scoreWithoutSpins(page: Page) {
  const errors = await openArena(page);
  await quickCountdown(page);
  const saved = await page.evaluate(async () => {
    const c = window.__hoof;
    c.setExporting(true);
    const sim = '/lib/game/simulation.ts',
      runs = '/lib/game/run.ts',
      crew = '/lib/game/catalogue/crew.ts';
    const {
      act,
      land,
      applyCrashFrame,
      STEP,
      stepGame,
    }: typeof import('../../lib/game/simulation') = await import(sim);
    const { newRun }: typeof import('../../lib/game/run') = await import(runs);
    const { boardingOrder }: typeof import('../../lib/game/catalogue/crew') =
      await import(crew);
    const s = c.state;
    if (!c.physics) throw Error('Missing course');
    Object.assign(s, {
      phase: 'flight',
      launched: true,
      x: 6500,
      y: -156,
      vx: 710,
      vy: 120,
      ability: 'honk',
      crew: boardingOrder(s.world, s.seed),
    });
    act(s, 'primary');
    for (let n = 0; n < 25; n++) stepGame(s);
    act(s, 'primary');
    land(s);
    const w = (c.crash = new c.physics(s));
    for (let i = 0; i < 26 * 120 && s.phase === 'landing'; i++) {
      w.step(STEP);
      s.time += STEP;
      s.phaseTime += STEP;
      if (i % 87 === 0) w.action('secondary');
      if (i % 10 === 0) applyCrashFrame(s, w.snapshot());
    }
    if (s.phase !== 'results' || !s.routine?.jury)
      throw Error('Missing verdict');
    c.run = Object.assign(newRun('tour', 71), {
      stage: 1,
      status: 'briefing' as const,
      insurance: 2,
      score: 126777,
    });
    c.newHats = ['brain', 'disco'];
    c.screen = 'results';
    c.publish();
    return { style: s.style, jury: s.routine.jury };
  });
  return { errors, ...saved };
}
