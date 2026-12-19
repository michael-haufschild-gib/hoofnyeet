import { test, expect, openArena } from './fixtures';
import { nativeActions } from './inputs';
import type { CrashWorld } from '../../lib/game/crash';
import type { RigidBody } from '@dimforge/rapier2d-compat';

test('a late right-click or touch ability survives the old cutoff, pause and another kick before settling once', async ({
  page,
}, info) => {
  const errors = await openArena(page);
  // The three kick controls belong to saved courses before automatic
  // impact powers. A random modern loadout can also carry a fourth kick.
  await page.evaluate(() => window.__hoof.start('farm'));
  await page.evaluate(async () => {
    const simPath = '/lib/game/simulation.ts',
      physicsPath = '/lib/game/crash.ts';
    const sim = await import(simPath),
      physics = await import(physicsPath);
    const c = window.__hoof;
    c.setExporting(true);
    Object.assign(c.state, {
      contentVersion: 7,
      launched: true,
      x: 3120,
      vx: 720,
      vy: 650,
      seed: 31,
      disaster: 2,
      ability: 'spring',
    });
    sim.land(c.state);
    c.state.landing = 'accordion';
    const crash: CrashWorld = new physics.CrashWorld(c.state);
    (c as unknown as { crash: CrashWorld }).crash = crash;
    for (let i = 0; i < 1500; i++) {
      sim.stepGame(c.state, sim.STEP);
      crash.step(sim.STEP);
      sim.applyCrashFrame(c.state, crash.snapshot());
      crash.drain();
    }
    const rig = crash as unknown as {
      controlled: RigidBody;
      disassemble(): void;
    };
    rig.disassemble();
    rig.controlled.setTranslation({ x: 150, y: -1 }, true);
    rig.controlled.setLinvel({ x: 0, y: 0 }, true);
    rig.controlled.setAngvel(0, true);
    rig.controlled.setGravityScale(1, true);
    c.state.hitStop = 0;
    c.publish();
    c.setExporting(false);
  });
  await page.locator('canvas').focus();
  const tap = await nativeActions(
    page,
    info.project.name.startsWith('phone'),
    true,
  );
  await page.waitForFunction(() => window.__hoof.state.wreck!.time >= 13.7);
  const before = await page.evaluate(() => ({
    distance: window.__hoof.state.distance,
    y: window.__hoof.state.wreck!.focusY,
  }));
  expect(before.y).toBeGreaterThan(-65);
  await tap('secondary');
  await page.waitForFunction(() => window.__hoof.state.wreck!.time >= 14.5);
  expect(await page.evaluate(() => window.__hoof.state.phase)).toBe('landing');
  expect(
    await page.evaluate(() => window.__hoof.state.wreck!.focusY),
  ).toBeLessThan(before.y - 80);
  expect(
    await page.evaluate(() => window.__hoof.state.distance),
  ).toBeGreaterThan(before.distance + 15);
  await page.getByRole('button', { name: 'Pause game', exact: true }).click();
  const paused = await page.evaluate(() => window.__hoof.state.wreck!.time);
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => window.__hoof.state.wreck!.time)).toBe(
    paused,
  );
  await page.getByRole('button', { name: 'RESUME', exact: true }).click();
  await page.locator('canvas').focus();
  await tap('primary');
  expect(await page.evaluate(() => window.__hoof.state.wreck!.kicks)).toBe(2);
  await page.screenshot({
    path: `output/playwright/late-launch-${info.project.name}.png`,
  });
  await expect(
    page.getByRole('region', { name: 'Attempt results' }),
  ).toBeVisible({ timeout: 25000 });
  const result = await page.evaluate(() => {
    const c = window.__hoof,
      recording = c.recording();
    return {
      settled: c.state.wreck!.settled,
      rounds: c.save.rounds,
      distance: c.state.distance,
      final: recording.frames.at(-1)!.distance,
      time: c.state.wreck!.time,
    };
  });
  expect(result.settled).toBe(true);
  expect(result.time).toBeGreaterThan(16);
  expect(result.distance).toBeGreaterThan(before.distance + 40);
  expect(result.final).toBeCloseTo(result.distance, 1);
  expect(result.rounds).toBe(1);
  await page.getByRole('button', { name: 'Replay', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  expect(await page.evaluate(() => window.__hoof.save.rounds)).toBe(1);
  expect(errors).toEqual([]);
});

test('hands off on the Moon brings the shoe and receipt through pause to results, with spare fuel', async ({
  page,
}) => {
  const errors = await openArena(page);
  const frozen = await page.evaluate(async () => {
    const c = window.__hoof;
    await c.start('moon', ['dynamite']);
    c.setExporting(true);
    const simPath = '/lib/game/simulation.ts',
      fixture = '/tests/support/landing.ts';
    const sim: typeof import('../../lib/game/simulation') = await import(
      simPath
    );
    const { drop }: typeof import('../support/landing') = await import(fixture);
    const { state, wreck } = drop({
      version: 10,
      world: 'moon',
      ability: 'dynamite',
      quality: 0.94,
      speed: 270,
      catches: 2,
      seed: 490,
    });
    await c.renderer.prepareLevel(
      state.world,
      'buttercup',
      undefined,
      state.ability,
      undefined,
      state.bill,
      state.equipment,
    );
    c.state = state;
    c.crash = wreck;
    // Resume a real two-tap landing on the first tick of the final rattle.
    for (let tick = 0; tick < 1810; tick++) {
      if (tick === 10 || tick === 404) wreck.action('primary');
      sim.stepGame(state, sim.STEP);
      wreck.step(sim.STEP);
      sim.applyCrashFrame(state, wreck.snapshot());
      wreck.drain();
      state.events.length = 0;
    }
    c.previousSimTime = state.time;
    state.hitStop = 0;
    c.pause(true);
    c.setExporting(false);
    return state.wreck?.time;
  });
  await expect(
    page.getByRole('button', { name: 'RESUME', exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(450);
  expect(await page.evaluate(() => window.__hoof.state.wreck?.time)).toBe(
    frozen,
  );
  await page.getByRole('button', { name: 'RESUME', exact: true }).click();
  await page.waitForFunction(
    () => window.__hoof.screen === 'results',
    undefined,
    { timeout: 8500 },
  );
  const result = await page.evaluate(() => {
    const w = window.__hoof.state.wreck;
    const boot = w?.show?.stomp;
    return {
      hits: w?.show?.bounces,
      settled: w?.settled,
      at: boot?.at,
      paid: boot?.strike?.points,
      end: w?.time,
    };
  });
  expect(result.hits).toBe(2);
  expect(result.settled).toBe(true);
  expect(result.at).toBeGreaterThan(15.48);
  expect(result.at).toBeLessThan(16.45);
  expect(result.end).toBeLessThan(17.95);
  expect(result.paid).toBe(4500);
  await expect(page.getByText(/\+4,500 BOOT/)).toBeVisible();
  expect(errors).toEqual([]);
});
