import { test, expect, openArena } from './fixtures';
import { runwayStep, nativeActions, quickCountdown } from './inputs';
import { mediaPayload } from './proof';
import { routineScore } from '../../lib/game/routine';
import type { Container, WebGLRenderer } from 'pixi.js';

test('two native controls build a varied routine and the complete verdict stays usable', async ({
  page,
}, info) => {
  test.setTimeout(85000);
  const errors = await openArena(page);
  await quickCountdown(page);
  await page.locator('canvas').focus();
  const tap = await nativeActions(
    page,
    info.project.name.startsWith('phone'),
    info.project.name === 'firefox',
  );
  let pictured = false;
  for (let i = 0; i < 1500; i++) {
    const s = await page.evaluate(() => {
      const c = window.__hoof,
        s = c.state;
      return {
        phase: s.phase,
        jump: c.snapshot().jump.ready,
        active: s.flipActive,
        progress: s.flipProgress,
        flips: s.flips,
        flaps: s.flaps,
        y: s.y,
        vy: s.vy,
        time: s.time,
        crash: s.wreck?.time ?? 0,
        activeTrick: s.routine?.active?.trick,
      };
    });
    if (s.phase === 'runup') await runwayStep(page, tap, s.jump);
    if (s.phase === 'flight') {
      if (!s.active && (s.vy < 0 || s.y < -260)) await tap('secondary');
      if (
        s.active &&
        s.progress > 0.22 &&
        s.progress < 0.55 &&
        s.flaps > 0 &&
        s.activeTrick !== 'star' &&
        s.activeTrick !== 'bean'
      )
        await tap('primary');
    }
    if (s.phase === 'landing' && s.crash > 1.7 && !pictured) {
      pictured = true;
      await page.screenshot({
        path: `output/playwright/polish-20260910/${info.project.name}-routine-jury.png`,
      });
    }
    if (s.phase === 'results') break;
    await page.waitForTimeout(35);
  }
  await expect(
    page.getByRole('region', { name: 'Attempt results' }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator('.result-screen')
        .evaluate((el) => Number(getComputedStyle(el).opacity)),
    )
    .toBe(1);
  const score = await page.evaluate(() => ({
    routine: window.__hoof.state.routine!,
    beans: window.__hoof.state.equipment.includes('beans'),
    style: window.__hoof.state.style,
  }));
  expect(score.routine.completed).toBeGreaterThanOrEqual(2);
  expect(score.routine.bestChain).toBeGreaterThanOrEqual(2);
  // Quick can deal the bean-powered mid-roll instead of the plain star.
  expect(score.routine.counts[score.beans ? 'bean' : 'star']).toBeGreaterThan(
    0,
  );
  expect(score.style).toBe(routineScore(score.routine));
  expect(score.routine.settled).toBe(true);
  await expect(page.locator('.judge-card')).toHaveCount(3);
  const next = page.getByRole('button', { name: 'AGAIN', exact: true });
  const b = await next.boundingBox();
  expect(b?.height).toBeGreaterThan(0);
  expect(b!.y).toBeGreaterThan(0);
  expect(b!.y + b!.height).toBeLessThan(
    (await page.evaluate(() => innerHeight)) + 1,
  );
  await page.screenshot({
    path: `output/playwright/polish-20260910/${info.project.name}-routine-results.png`,
  });
  await page.getByLabel('Judges and routine breakdown').click();
  await expect(page.getByRole('list', { name: 'Scored tricks' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('performance poses, ribbons and judges sample recorded time and survive graphics restoration', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const shots = await page.evaluate(async () => {
    const c = window.__hoof,
      r = c.renderer;
    c.setExporting(true);
    await r.prepareLevel('farm', 'buttercup');
    const simPath = '/lib/game/simulation.ts',
      routinePath = '/lib/game/routine.ts',
      crashPath = '/lib/game/crash.ts';
    const { createGame } = await import(simPath);
    const { newRoutine, beginTrick, completeTrick, finishRoutine } =
      await import(routinePath);
    const { CrashWorld, initPhysics } = await import(crashPath);
    await initPhysics();
    const shots: { name: string; data: string }[] = [];
    let frozen = true;
    const s = createGame();
    Object.assign(s, {
      phase: 'flight',
      launched: true,
      x: 2400,
      y: -300,
      vx: 500,
      vy: -100,
      time: 4,
      sceneTime: 4,
      flipActive: true,
      flipProgress: 0.4,
    });
    for (const trick of [
      'tuck',
      'corkscrew',
      'layback',
      'spiral',
      'axel',
      'star',
      'bean',
    ]) {
      s.routine = {
        ...newRoutine(),
        active: { trick, at: 3.6, linked: false, height: 300 },
      };
      r.reset();
      r.draw(s, 0, 4);
      const before = r.canvas.toDataURL();
      r.draw(s, 0.5, 400);
      frozen &&= before === r.canvas.toDataURL();
      shots.push({ name: trick, data: before });
    }
    const routine = completeTrick(
      beginTrick(newRoutine(), {
        time: 1,
        y: -400,
        vy: 0,
        flapPose: 0,
        beans: false,
      }),
      { time: 2, x: 2400, y: -100, base: 100 },
    );
    s.routine = finishRoutine(routine, {
      time: 3,
      x: 2400,
      y: 0,
      failed: false,
      interrupted: false,
    });
    Object.assign(s, {
      phase: 'landing',
      impactX: 2400,
      y: 0,
      flipActive: false,
      rotation: 0,
      reactive: true,
    });
    const wreck = new CrashWorld(s);
    s.wreck = wreck.snapshot();
    wreck.dispose();
    s.time = s.sceneTime = 5.1;
    s.wreck.time = 2.1;
    r.reset();
    r.draw(s, 0, 5.1);
    shots.push({ name: 'jury', data: r.canvas.toDataURL() });
    window.__routineFrame = s;
    const count = (v: Container): number =>
      1 + v.children.reduce((n, child) => n + count(child), 0);
    const objects = count(r.app.stage);
    for (let i = 0; i < 30; i++) {
      r.reset();
      r.draw(s, 0, 5.1);
    }
    const sameObjects = objects === count(r.app.stage);
    const loss = (r.app.renderer as WebGLRenderer).gl.getExtension(
      'WEBGL_lose_context',
    );
    window.__contextLoss = loss!;
    return {
      shots,
      frozen,
      sameObjects,
      canLose: !!loss,
      before: r.canvas.toDataURL(),
    };
  });
  expect(shots.frozen).toBe(true);
  expect(shots.sameObjects).toBe(true);
  for (const shot of shots.shots)
    await info.attach(shot.name, {
      body: mediaPayload(shot.data),
      contentType: 'image/png',
    });
  if (shots.canLose) {
    await page.evaluate(() => window.__contextLoss.loseContext());
    await page.waitForFunction(() => window.__hoof.graphicsLost);
    await page.evaluate(() => window.__contextLoss.restoreContext());
    await page.waitForFunction(() => !window.__hoof.graphicsLost);
    const same = await page.evaluate((before) => {
      const r = window.__hoof.renderer,
        s = window.__routineFrame;
      r.draw(s, 0, s.time);
      return before === r.canvas.toDataURL();
    }, shots.before);
    expect(same, 'living routine picture survives context recovery').toBe(true);
  }
});

declare global {
  interface Window {
    __routineFrame: import('../../lib/game/simulation').GameState;
  }
}
