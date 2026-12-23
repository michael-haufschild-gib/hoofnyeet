import { expect, openArena, test } from './fixtures';
import { quickCountdown } from './inputs';

import { scoreWithoutSpins } from './result-field';

test('judge reactions and rewards fit beside a failed event on a phone with no spins', async ({
  page,
}) => {
  const { errors, style, jury } = await scoreWithoutSpins(page);
  const button = page.getByRole('button', {
    name: 'Judges and routine breakdown',
  });
  await expect(button).toBeVisible();
  await expect(page.locator('.judge-paddle b')).toHaveText(
    jury.marks.map((v) => v.toFixed(1)),
  );
  await expect(page.locator('.judge-paddle span')).toHaveText([
    'Spin',
    'Filth',
    'Wreck',
  ]);
  await expect(page.locator('.landing-lesson p')).toContainText('BOUNCE');
  expect(jury.paid).toBeGreaterThan(0);
  await expect(button).toContainText('+' + jury.paid.toLocaleString('en-US'));
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getTiming().iterations === 1)
          .map((a) => a.finished.catch(() => null)),
      );
    });
    const blocked = await page
      .locator('.judge-card, .routine-expand, .result-main-actions button')
      .evaluateAll((els) =>
        els
          .filter((el) => {
            const { left, right, top, bottom } = el.getBoundingClientRect();
            // The outside corners are tilted over empty parts of the same button.
            // Both edges must belong to the trigger, and the card itself must be exposed.
            const target = el.closest('button');
            const hit = (y: number) =>
              document.elementFromPoint((left + right) / 2, y);
            return (
              !el.contains(hit((top + bottom) / 2)) ||
              !target?.contains(hit(top + 2)) ||
              !target.contains(hit(bottom - 2))
            );
          })
          .map((el) => el.getAttribute('class')),
      );
    expect.soft(blocked, 'blocked at ' + width).toEqual([]);
  }
  await button.click();
  const ledger = page.getByRole('list', { name: 'Scored tricks' });
  await expect(ledger.locator('.juror-fee')).toHaveCount(3);
  await expect(ledger).toContainText('2 left taps');
  await expect(ledger).toContainText(jury.farts + ' farts');
  await expect(ledger).toContainText('EGG ROLL');
  const sum = await ledger
    .locator('li > b')
    .evaluateAll((els) =>
      els.reduce((n, el) => n + (Number(el.textContent) || 0), 0),
    );
  expect(sum).toBe(style);
  await expect(ledger.locator('.juror-fee').last()).toBeInViewport({
    ratio: 0.98,
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [width, height] of [
    [568, 320],
    [667, 375],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    await button.click();
    await expect(ledger).toBeHidden();
    await button.click();
    await expect(ledger.locator('.juror-fee').last()).toBeInViewport({
      ratio: 0.98,
      timeout: 2000,
    });
    await expect(ledger.locator('.juror-fee').first()).toBeInViewport({
      ratio: 0.98,
    });
  }
  expect(errors).toEqual([]);
});

test('the weakest judge names the actual Run binding and the matching touch or mouse side', async ({
  page,
}) => {
  const { errors } = await scoreWithoutSpins(page);
  for (const [source, expected] of [
    ['keyboard', 'Press Q'],
    ['mouse', 'Click left'],
    ['touch', 'Tap left'],
  ] as const) {
    await page.evaluate((via) => {
      const c = window.__hoof;
      if (!c.run) throw Error('Missing course');
      c.run = { ...c.run, mode: 'quick', stage: 0, status: 'won' };
      c.playInput = via;
      c.save.primaryKey = 'KeyQ';
      c.publish();
    }, source);
    await expect(page.locator('.landing-lesson p')).toContainText(
      `Wreck · She hops solo. ${expected} to BOUNCE higher!`,
    );
    const trigger = page.getByRole('button', {
      name: 'Judges and routine breakdown',
    });
    await trigger.click();
    await expect(page.locator('.juror-fee').nth(1)).toContainText(
      source === 'touch' ? '2 left taps' : '2 × ' + expected,
    );
    await trigger.click();
  }
  expect(errors).toEqual([]);
});

test('close scores show the missing moves, both bindings and the Wreck swap limit', async ({
  page,
}) => {
  const { errors } = await scoreWithoutSpins(page);
  const tip = page.locator('.landing-lesson p');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [rolls, farts, punches, switches, advice] of [
    [
      14,
      16,
      26,
      42,
      'Spin · 3 spins shy of 10! Press → / D midair for EGG ROLL.',
    ],
    [17, 0, 26, 42, 'Filth · Press → / D again after FLOCK. FART on me!'],
    [17, 16, 0, 42, 'Wreck · Press ← / A again after BOUNCE. PUNCH his beak!'],
    [17, 9, 26, 42, 'Filth · 4 farts shy of 10! Press → / D for gas.'],
    [17, 16, 26, 6, 'Wreck · 6/14 swaps. Press ← / A. Press → / D!'],
    [17, 16, 20, 42, 'Wreck · 4 punches shy of 10! Press ← / A mid-bounce.'],
  ] as const) {
    await page.evaluate(
      async ({ rolls, farts, punches, switches }) => {
        const c = window.__hoof,
          s = c.state,
          show = s.wreck?.show;
        if (!c.run || !s.airAct || !s.routine || !show?.antics)
          throw Error('Missing performance');
        const path = '/lib/game/acts/jury.ts';
        const { scoreJury }: typeof import('../../lib/game/acts/jury') =
          await import(path);
        c.run = { ...c.run, mode: 'quick', stage: 0, status: 'won' };
        c.playInput = 'keyboard';
        s.airAct = { ...s.airAct, wings: 26 };
        s.routine = { ...s.routine, completed: rolls };
        show.bounces = 10;
        show.antics = {
          ...show.antics,
          punches,
          farts,
          switches,
          punchTaps: punches,
          fartTaps: farts,
        };
        scoreJury(s);
        c.publish();
      },
      { rolls, farts, punches, switches },
    );
    await expect(tip).toHaveText(advice);
    for (const [width, height] of [
      [320, 450],
      [390, 844],
      [568, 320],
      [812, 375],
      [1440, 1000],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect(tip).toBeInViewport({ ratio: 0.99 });
      expect
        .soft(
          await tip.evaluate(
            (el) =>
              el.scrollHeight <= el.clientHeight + 1 &&
              el.scrollWidth <= el.clientWidth + 1,
          ),
          width + ' × ' + height + ' ' + advice,
        )
        .toBe(true);
    }
  }
  await page.setViewportSize({ width: 320, height: 450 });
  await page
    .getByRole('button', { name: 'Judges and routine breakdown' })
    .click();
  const last = page.locator('.juror-fee').last();
  await expect(last).toContainText(
    '10 bounces · 20 punches · 42 swaps (14 paid)',
  );
  await expect(last).toBeInViewport({ ratio: 0.98 });
  expect(errors).toEqual([]);
});

test('the same three birds react at the edge of play, skate on and keep one hungry paddle', async ({
  page,
}) => {
  const errors = await openArena(page);
  await quickCountdown(page);
  const poses = await page.evaluate(async () => {
    const c = window.__hoof;
    c.setExporting(true);
    const sim = '/lib/game/simulation.ts';
    const crew = '/lib/game/catalogue/crew.ts';
    const {
      act,
      land,
      stepGame,
      applyCrashFrame,
      STEP,
    }: typeof import('../../lib/game/simulation') = await import(sim);
    const { boardingOrder }: typeof import('../../lib/game/catalogue/crew') =
      await import(crew);
    const r = c.renderer,
      s = c.state;
    if (!c.physics) throw Error('Missing Rapier');
    Object.assign(s, {
      phase: 'flight',
      phaseTime: 0,
      launched: true,
      x: 6000,
      y: -245,
      vx: 530,
      vy: -120,
      crew: boardingOrder(s.world, s.seed),
    });
    function shot(name: string) {
      s.sceneTime = s.time;
      r.reset();
      r.draw(s, 0, s.time);
      const visibleBirds = () =>
        r.routineShow.front.children
          .filter((j) => j.visible && r.routineShow.front.visible)
          .map((j) => {
            const goose = j.getChildByLabel('juror') as
              | import('pixi.js').Sprite
              | null;
            const mark = j.getChildByLabel('juror-grade', true) as
              | import('pixi.js').Text
              | null;
            const { left, right, top, bottom } = j.getBounds();
            return {
              face: goose?.texture.label,
              mark: mark?.text,
              left,
              right,
              top,
              bottom,
            };
          });
      const birds = visibleBirds();
      r.draw(s, 0.21, 222);
      const front = r.routineShow.front;
      const visibleOverWreck =
        front.parent === r.app.stage &&
        r.app.stage.getChildIndex(front) > r.app.stage.getChildIndex(r.scene) &&
        r.app.stage.getChildIndex(front) <
          r.app.stage.getChildIndex(r.cast.overlay);
      return {
        name,
        birds,
        visibleOverWreck,
        w: r.w,
        h: r.h,
        top: r.hudInset,
        bottom: r.h - r.captionInset,
        marks: s.routine?.jury?.marks,
        redrawn: visibleBirds(),
      };
    }
    act(s, 'primary');
    for (let i = 0; i < 22; i++) stepGame(s);
    const air = shot('flap');
    for (let i = 0; i < 70; i++) stepGame(s);
    act(s, 'secondary');
    for (let i = 0; i < 170 && !s.flips; i++) stepGame(s);
    for (let i = 0; i < 19; i++) stepGame(s);
    const spin = shot('spin');
    land(s);
    const w = (c.crash = new c.physics(s));
    // Keep rolling through the panel with actual inputs. An abandoned
    // landing can finish before the Wreck judge gets a solo reaction.
    const taps = [0.9, 1.31, 2.67, 3.08, 4.44, 4.85];
    let turn = 0;
    const until = (at: number) => {
      while (w.elapsed < at) {
        if (w.elapsed >= (taps[turn] ?? Infinity)) {
          w.action(turn % 2 ? 'secondary' : 'primary');
          turn++;
        }
        w.step(STEP);
        s.time += STEP;
        s.phaseTime += STEP;
      }
      applyCrashFrame(s, w.snapshot());
    };
    until(2.08);
    const judges = shot('three');
    until(3.04);
    const bite = shot('hungry');
    until(6.4);
    if (s.wreck?.show?.stomp) throw Error('Paddles outlived the tumble');
    const count = s.wreck?.show?.bounces ?? 0;
    w.action('primary');
    applyCrashFrame(s, w.snapshot());
    if (s.wreck?.show?.bounces !== count + 1) throw Error('Bounce failed');
    until(6.58);
    const bounce = shot('bounce');
    r.reduced = true;
    const still = shot('still');
    return [air, spin, judges, bite, bounce, still];
  });
  for (const p of poses) {
    expect(
      p.visibleOverWreck,
      p.name + ' must read above gore and behind inputs',
    ).toBe(true);
    expect(p.redrawn, p.name).toEqual(p.birds);
    const group = p.name === 'three' || p.name === 'hungry';
    expect.soft(p.birds.length, p.name).toEqual(group ? 3 : 1);
    const seats = group
      ? [0, 1, 2]
      : [p.name === 'flap' ? 1 : p.name === 'spin' ? 0 : 2];
    for (const [i, b] of p.birds.entries()) {
      const seat = seats[i];
      if (seat === undefined) throw Error('Unexpected bird');
      expect(b.face, p.name).toMatch(
        new RegExp(
          '^' + ['spin', 'filth', 'wreck'][seat] + '(Judge|Ecstatic)$',
        ),
      );
      expect(b.mark, p.name).toBe(p.marks?.[seat]?.toFixed(1));
      expect(b.left, p.name).toBeGreaterThanOrEqual(0);
      expect(b.right, p.name).toBeLessThanOrEqual(p.w);
      if (!group) {
        expect(b.top, p.name).toBeGreaterThanOrEqual(p.top - 1);
        expect(b.bottom, p.name).toBeLessThanOrEqual(p.bottom);
      }
    }
  }
  expect(errors).toEqual([]);
});
