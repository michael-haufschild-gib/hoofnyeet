import { applyCrashFrame, TRACK } from '../../lib/game/simulation';
import { hudAttempt, touchDown, type Course } from '../support/hud';
import { test, expect, openArena, type Page } from './fixtures';

test.use({ preload: false });
async function publish(
  page: Page,
  state: ReturnType<typeof hudAttempt>,
  paused = true,
) {
  await page.evaluate(
    async ({ run, game, paused }) => {
      const c = window.__hoof;
      if (c.screen !== 'game') await c.prepareField();
      c.setExporting(true);
      c.run = run;
      c.screen = 'game';
      Object.assign(c.state, game, { paused });
      c.publish();
    },
    { ...state, paused },
  );
}

async function display(
  page: Page,
  course: Course,
  chain: number,
  bounces?: number,
) {
  const state = hudAttempt(course, chain);
  if (bounces !== undefined) touchDown(state.game, bounces);
  await publish(page, state);
  if (bounces !== undefined)
    await expect(page.locator('.sprint > small')).toHaveText(
      bounces + (bounces === 1 ? ' bounce' : ' bounces'),
    );
  else
    await expect(page.locator('.style-readout strong')).toHaveText(
      state.game.style.toLocaleString(),
    );
  return page.locator('.run-details').evaluate((root) => {
    if (!(root instanceof HTMLElement)) throw Error('Missing scorecard');
    const hud = document.querySelector('.hud');
    const task =
      root.querySelector<HTMLElement>('.skill-progress, .boss-progress') ??
      root.querySelector<HTMLElement>('.hud-metric');
    if (!hud || !task) throw Error('Missing metres or paused objective');
    const rect = hud.getBoundingClientRect();
    const frame = root.getBoundingClientRect();
    const overflow = [...root.children].filter(
      (n) =>
        n.scrollWidth > n.clientWidth + 1 ||
        n.getBoundingClientRect().right > frame.right + 1,
    );
    return {
      goal: task.innerText,
      text: root.innerText,
      overflow: overflow.map((n) => n.className),
      cleared: task.classList.contains('is-clear'),
      position: [rect.left, rect.top, rect.width, rect.bottom].map(Math.round),
    };
  });
}

function sizes(project: string): [number, number][] {
  if (project === 'phone')
    return [
      [390, 844],
      [320, 568],
      [375, 667],
      [768, 1024],
    ];
  if (project === 'phone-landscape')
    return [
      [568, 320],
      [540, 300],
      [667, 375],
      [915, 412],
    ];
  return [
    [1280, 720],
    [1024, 768],
    [861, 550],
    [1110, 680],
    [651, 950],
  ];
}

test('a lesson has one distance mark and keeps its place as a link and five digits arrive', async ({
  page,
}, info) => {
  const errors = await openArena(page);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  for (const [width, height] of sizes(info.project.name)) {
    await page.setViewportSize({ width, height });
    const first = await display(page, 'rider', 0);
    const linked = await display(page, 'rider', 2);
    const full = await display(page, 'rider', 10);
    const tag = width + '×' + height;
    expect.soft(first.text.match(/280 m/g), tag).toHaveLength(1);
    expect.soft(first.goal, tag).toContain('EGG ROLL + rider');
    expect.soft(full.goal, tag).toMatch(/✓\s*Trick \+ rider/i);
    expect.soft(full.goal, tag).toMatch(/✓\s*280 m/);
    const ground = await display(page, 'rider', 10, 10);
    for (const motion of [first, linked, full, ground]) {
      expect.soft(motion.position, tag).toEqual(first.position);
      expect.soft(motion.overflow, tag).toEqual([]);
    }
    const boss = await display(page, 'boss', 0);
    const allies = await display(page, 'boss', 6);
    const dent = await display(page, 'boss', 6, 1);
    const missed = await display(page, 'boss', 0, 2);
    expect.soft(missed.goal, tag).toContain('Missed catch');
    expect.soft(dent.goal, tag).toContain('✓ Sent Gordon Bleech');
    const win = await display(page, 'boss', 6, 10);
    expect.soft(boss.goal, tag).toContain('EGG ROLL → Catch');
    expect.soft(boss.goal, tag).toContain('Riders auto-fire');
    expect.soft(boss.goal, tag).toContain('380 m');
    for (const motion of [boss, allies, dent, missed, win]) {
      expect.soft(motion.position, tag + ' boss').toEqual(boss.position);
      expect.soft(motion.overflow, tag + ' boss').toEqual([]);
    }
    expect.soft(allies.goal, tag).toMatch(/✓\s*Catch/);
    expect.soft(allies.goal, tag).toContain('0/3 hits');
    expect.soft(allies.goal, tag).toContain('0/800 havoc');
    expect.soft(dent.goal, tag).toContain('1/2 bounces');
    expect.soft(dent.goal, tag).toContain('2/3 hits');
    expect.soft(dent.cleared, tag).toBe(false);
    expect.soft(win.goal, tag).toContain('3/3 hits');
    expect.soft(win.goal, tag).toContain('✓ Sent');
    expect.soft(win.goal, tag).toContain('✓ Clear');
    expect.soft(win.goal, tag).toContain('pts');

    expect.soft(win.cleared, tag).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('stampede stars in Pause stay legible without shaping a new glyph', async ({
  page,
}, info) => {
  const errors = await openArena(page);
  for (const [width, height] of sizes(info.project.name)) {
    await page.setViewportSize({ width, height });
    await display(page, 'opening', 6);
    const seats = page.locator('.signed-on > .fever-seat');
    await expect(seats).toHaveCount(2);
    await expect(seats.first()).toBeVisible();
    const badge = await seats.first().evaluate((seat) => {
      const star = getComputedStyle(seat, '::after');
      return {
        text: star.content,
        image: star.backgroundImage,
        top: parseFloat(star.top),
        size: Math.min(parseFloat(star.width), parseFloat(star.height)),
        face: seat.getBoundingClientRect().height,
      };
    });
    expect(badge.text).toBe('""');
    expect(badge.image).not.toBe('none');
    expect(badge.top).toBeGreaterThanOrEqual(badge.face * 0.45);
    expect(badge.size).toBeGreaterThanOrEqual(12);
    expect(badge.size).toBeLessThan(badge.face * 0.75);
  }
  expect(errors).toEqual([]);
});

test('pickups leave the live distance in place and Pause keeps a short rollout target', async ({
  page,
}) => {
  const errors = await openArena(page);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  for (const [width, height, course] of [
    [540, 960, 'opening'],
    [320, 568, 'secondLeg'],
    [480, 300, 'secondLeg'],
  ] as const) {
    await page.setViewportSize({ width, height });
    const solo = await display(page, course, 0);
    const pair = await display(page, course, 2);
    const crowd = await display(page, course, 6);
    expect(pair.position).toEqual(solo.position);
    expect(crowd.position).toEqual(solo.position);
    for (const snapshot of [solo, pair, crowd])
      expect(snapshot.overflow).toEqual([]);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const short = await display(page, 'opening', 0, 0);
  expect(short.goal).toContain('120 m target');
  const passed = await display(page, 'opening', 0, 1);
  expect(passed.goal).toContain('m after landing');
  expect(errors).toEqual([]);
});

test('the Tour distance and unit stay on one line without moving the camera as metres climb', async ({
  page,
}) => {
  const errors = await openArena(page);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  for (const [width, height] of [
    [375, 667],
    [320, 568],
    [667, 375],
    [915, 310],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    const state = hudAttempt('rider', 6);
    state.game.distance = 1716.2;
    touchDown(state.game, 1);
    const { wreck } = state.game;
    if (!wreck) throw Error('Expected a landing');
    const digits = page.locator('.hud .metres');
    let bottom: number | undefined;
    for (const metres of [2999.9, 3009.4, 3103.8, 9999.9, 10000, 40000]) {
      applyCrashFrame(state.game, {
        ...wreck,
        focusX: TRACK.trampoline + metres * 10,
      });
      await publish(page, state, false);
      await expect(digits).toHaveText(metres.toFixed(1) + ' m');
      const bounds = await digits.evaluate((line) => {
        const card = line.parentElement!;
        const hud = card.closest('.hud')!;
        return {
          lines: Math.round(
            line.getBoundingClientRect().height /
              parseFloat(getComputedStyle(line).lineHeight),
          ),
          overflow: Math.max(0, card.scrollWidth - card.clientWidth),
          bottom: hud.getBoundingClientRect().bottom,
        };
      });
      bottom ??= bounds.bottom;
      expect
        .soft(bounds, width + '×' + height + ' at ' + metres + ' m')
        .toEqual({
          lines: 1,
          overflow: 0,
          bottom,
        });
    }
  }
  expect(errors).toEqual([]);
});

test('the optional stamp uses current gear and stays pending until results', async ({
  page,
}) => {
  const errors = await openArena(page);
  await page.setViewportSize({ width: 375, height: 667 });
  const pair = hudAttempt('boss', 6);
  const { game, run } = pair;
  run.world = game.world = 'uranus';
  touchDown(game, 3);
  const field = page.getByRole('group', { name: 'Boss objective' });
  await publish(page, pair);
  await expect(field).toContainText('✓ Clear');
  await expect(field).toContainText('Bonus stamp');
  await expect(field).toContainText('3/5 bounces');
  const show = game.wreck?.show;
  if (!show?.bank) throw Error('Expected a running bank');
  show.perfect = show.bounces = show.bank.turn = 5;
  show.bank.pot = 500;
  await publish(page, pair);
  await expect(field).toContainText('FLOCK');
  await expect(field).not.toContainText('BOOST');
  show.bank.boosts = [{ at: 3, points: 500, bounces: 5, perfect: 5, chain: 5 }];
  show.bank.pot = 0;
  await publish(page, pair);
  await expect(field).toContainText('Stamp pending');
  await expect(field).toContainText('pts');
  const home = page.getByRole('button', { name: 'Home', exact: true });
  const warning = 'Home scraps this attempt. Results save rewards.';
  await expect(home).toHaveAccessibleDescription(warning);
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription(warning);
  await page.setViewportSize({ width: 568, height: 215 });
  await expect(page.getByText(warning)).toBeInViewport({ ratio: 1 });
  await expect(home).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => {
    window.__hoof.save.stamps = ['uranus:boss'];
  });
  await publish(page, pair);
  await expect(field).toContainText('✓ Clear');
  await expect(field).not.toContainText('Stamp');
  expect(errors).toEqual([]);
});
test('a running scene draws only outlined metres and pause above the action', async ({
  page,
}) => {
  const errors = await openArena(page);
  await page.setViewportSize({ width: 320, height: 568 });
  const pair = hudAttempt('boss', 6);
  const surface = page.locator('.hud');
  const top = page.locator('.arena-top');
  for (const landing of [false, true]) {
    if (landing) touchDown(pair.game, 3);
    await publish(page, pair, false);
    const metric = surface.locator('strong');
    await expect(metric).toHaveCount(1, { timeout: 1500 });
    await expect(surface).toHaveText(pair.game.distance.toFixed(1) + ' m');
    await expect(top).toHaveText('');
    await expect(
      top.getByRole('button', { name: 'Pause game' }),
    ).toBeInViewport({ ratio: 1 });
    const reading = await metric.evaluate((el) => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        border: style.borderWidth,
        fill: style.backgroundColor,
        outline: Number.parseFloat(style.webkitTextStrokeWidth),
        high: rect.height,
        width: rect.width,
      };
    });
    expect(reading.border).toBe('0px');
    expect(reading.fill).toBe('rgba(0, 0, 0, 0)');
    expect(reading.outline).toBeGreaterThanOrEqual(2);
    expect(reading.high).toBeLessThan(45);
    expect(reading.width).toBeLessThan(180);
  }
  expect(errors).toEqual([]);
});
