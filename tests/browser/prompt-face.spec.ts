import { expect, openArena, test } from './fixtures';
import { quickCountdown } from './inputs';
import { openFrozenScene } from './scene-fixture';

function expectClear(
  row: { size: number; margin: number; gap: number },
  minimum: number,
) {
  const details = JSON.stringify(row);
  expect.soft(row.size, details).toBeGreaterThanOrEqual(minimum);
  expect.soft(row.margin, details).toBeGreaterThanOrEqual(0);
  expect.soft(row.gap, details).toBeGreaterThan(3);
}

test('sparse clicks and key presses leave the swinging jaw readable', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('phone'), 'touch uses the pads');
  const portrait = info.project.name === 'webkit';
  await page.setViewportSize(
    portrait ? { width: 390, height: 844 } : { width: 1366, height: 768 },
  );
  const errors = await openArena(page);
  await quickCountdown(page);
  const frames = await page.evaluate(async () => {
    const c = window.__hoof;
    c.setExporting(true);
    const fixture = '/tests/support/landing.ts';
    const { drop }: typeof import('../support/landing') = await import(fixture);
    const { state: s, wreck } = drop({
      version: 10,
      quality: 1,
      seed: 3532594026,
      speed: 810,
    });
    const r = c.renderer;
    const rows = [];
    try {
      await r.prepareLevel('farm', 'buttercup');
      c.state = s;
      c.crash = wreck;
      for (const [tick, input] of [
        [64, 'mouse'],
        [150, 'mouse'],
        [271, 'keyboard'],
        [707, 'keyboard'],
        [940, 'mouse'],
        [1396, 'mouse'],
        [1496, 'keyboard'],
      ] as const) {
        while (wreck.elapsed + 1e-7 < tick / 120) {
          const i = Math.round(wreck.elapsed * 120);
          if (i === 93) wreck.action('primary');
          if (i === 324) wreck.action('secondary');
          wreck.step(1 / 120);
          wreck.drain();
        }
        s.wreck = wreck.snapshot();
        s.time = s.phaseTime = s.sceneTime = wreck.elapsed;
        c.playInput = input;
        c.publish();
        await document.fonts.ready;
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        r.reset();
        r.draw(s, 0, s.time);
        const subject = r.bodySprites.get(s.wreck.headId ?? -1);
        const label = document.querySelector<HTMLElement>('.field-prompt span');
        const shot = r.cast.lastShot;
        if (!label || !subject || !shot) throw Error('Missing live stage');
        const field = c.canvas.getBoundingClientRect();
        const b = label.getBoundingClientRect();
        const face = subject.getBounds();
        const left = b.left - field.left;
        const top = b.top - field.top;
        const right = left + b.width;
        const bottom = top + b.height;
        rows.push({
          tick,
          input,
          word: label.innerText,
          size: b.height,
          margin: Math.min(
            left,
            top - shot.top,
            shot.w - right,
            shot.bottom - bottom,
          ),
          gap: Math.max(
            face.left - right,
            left - face.right,
            face.top - bottom,
            top - face.bottom,
          ),
        });
      }
      return rows;
    } finally {
      c.crash = null;
      wreck.dispose();
    }
  });
  for (const row of frames) {
    const details = JSON.stringify(row);
    expect
      .soft(row.word, details)
      .toMatch(row.input === 'mouse' ? /^Click / : /^Press /);
    expectClear(row, 18);
  }
  expect(errors).toEqual([]);
});

test('canvas gold and boost receipts clear the same face through a camera change', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const rows = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const fixture = '/tests/support/landing.ts';
    const crash = '/lib/game/crash.ts';
    const { drop }: typeof import('../support/landing') = await import(fixture);
    const { initPhysics }: typeof import('../../lib/game/crash') = await import(
      crash
    );
    await initPhysics();
    const { state: s, wreck } = drop({
      version: 10,
      speed: 400,
      quality: 0.95,
      catches: 4,
      seed: 1833620780,
      flips: 3,
      finale: 'invasion',
    });
    const views = [];
    try {
      await r.prepareLevel('farm', 'buttercup');
      for (const at of [0.12, 0.45, 1.39, 2.78, 5.1, 8.96, 9.12, 10.8]) {
        while (wreck.elapsed + 1e-7 < at) {
          const i = Math.round(wreck.elapsed * 120);
          if (i % 26 === 2)
            wreck.action(i % 52 === 2 ? 'primary' : 'secondary');
          wreck.step(1 / 120);
          wreck.drain();
        }
        s.wreck = wreck.snapshot();
        s.time = s.phaseTime = s.sceneTime = wreck.elapsed;
        for (const [width, height] of [
          [375, 667],
          [568, 255],
          [1366, 658],
        ] as const) {
          r.resize(width, height, 0);
          r.hudInset = 0;
          r.reduced = width === 568;
          r.reset();
          r.draw(s, 0, s.time);
          const cue = r.cast.encore.timing;
          if (!cue.visible) continue;
          const subject = r.bodySprites.get(s.wreck.headId ?? -1);
          if (!subject) throw Error('Missing projected jaw');
          const face = subject.getBounds();
          const b = cue.getBounds();
          views.push({
            at,
            width,
            label: cue.text,
            size: b.height,
            gap: Math.max(
              face.left - b.right,
              b.left - face.right,
              face.top - b.bottom,
              b.top - face.bottom,
            ),
            margin: Math.min(b.left, b.top, width - b.right, height - b.bottom),
          });
        }
      }
      return views;
    } finally {
      wreck.dispose();
    }
  });
  for (const width of [375, 568, 1366]) {
    const words = rows.filter((f) => f.width === width).map((f) => f.label);
    expect
      .soft(
        words.some((text) => text.startsWith('GOLD ')),
        words.join(),
      )
      .toBe(true);
    expect
      .soft(
        words.some((text) => text.startsWith('BOOST! ')),
        words.join(),
      )
      .toBe(true);
  }
  for (const row of rows) expectClear(row, 14);
  expect(errors).toEqual([]);
});

test('the spring joke and first keyboard command both stay readable on takeoff', async ({
  page,
}, info) => {
  if (!info.project.name.startsWith('phone')) {
    const width = info.project.name === 'webkit' ? 1152 : 1366;
    await page.setViewportSize({ width, height: width === 1152 ? 720 : 768 });
  }
  const errors = await openArena(page);
  await page.evaluate(() => window.__hoof.start('farm'));
  await page.keyboard.down('d');
  await page.locator('.field-prompt[data-action="secondary"] span').waitFor();
  await page.keyboard.press('a');
  const frames = await page.evaluate(async () => {
    const path = '/tests/support/impact-stage.ts';
    const { visibleWords }: typeof import('../support/impact-stage') =
      await import(path);
    const { canvas, renderer: r, state } = window.__hoof;
    const field = canvas.getBoundingClientRect();
    const mark = r.cast.overlay.getChildByLabel('spring-mark');
    const rows = [];
    for (let frame = 0; frame < 300; frame++) {
      await new Promise(requestAnimationFrame);
      if (state.phase !== 'flight') continue;
      if (state.phaseTime > 0.72) break;
      const hint = document.querySelector('.field-prompt:not([hidden]) span');
      const word = visibleWords(r.impactEffects.container).find(
        (node) => node.text === 'SPROING!',
      );
      const stamp = mark?.visible && mark.alpha > 0.1 ? mark : undefined;
      const receipt = stamp ?? word;
      if (!hint || !receipt) continue;
      const text = hint.getBoundingClientRect();
      const b = receipt.getBounds();
      rows.push({
        time: state.phaseTime,
        action: hint.parentElement?.dataset.action,
        key: hint.textContent,
        stamp: !!stamp,
        duplicate: !!(word && stamp),
        gap: Math.max(
          text.left - field.left - b.right,
          b.left - text.right + field.left,
          text.top - field.top - b.bottom,
          b.top - text.bottom + field.top,
        ),
      });
    }
    return rows;
  });
  await page.keyboard.up('d');
  expect(frames.length).toBeGreaterThan(1);
  const worst = frames.reduce((a, b) => (a.gap < b.gap ? a : b));
  // The first airborne command can offer STUNT before a rider opens.
  for (const row of frames)
    expect([
      'primary:Press A',
      'secondary:Press D',
      'special:Press W',
    ]).toContain(row.action + ':' + row.key);
  expect(frames.filter((row) => row.duplicate)).toEqual([]);
  if (info.project.name === 'phone')
    expect(frames.some((row) => row.stamp)).toBe(true);
  expect(worst.gap, JSON.stringify(worst)).toBeGreaterThan(4);
  expect(errors).toEqual([]);
});
