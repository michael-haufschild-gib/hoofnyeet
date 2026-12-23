import { expect, test, type Page } from './fixtures';

async function openGame(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
}

async function runUp(page: Page) {
  await page.getByRole('button', { name: 'Quick play', exact: true }).click();
  await page.waitForFunction(() => window.__hoof.state.phase === 'runup');
  const canvas = page.locator('canvas');
  await canvas.focus();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Game field is missing');
  const y = box.y + box.height * 0.55;
  return {
    left: { x: box.x + box.width * 0.25, y },
    right: { x: box.x + box.width * 0.75, y },
  };
}

test('native touch uses the two halves of the field while mouse buttons work on either side', async ({
  page,
}, info) => {
  await openGame(page);
  const { left, right } = await runUp(page);
  const touch = info.project.name.startsWith('phone');
  if (touch) await page.touchscreen.tap(right.x, right.y);
  else await page.mouse.click(left.x, left.y, { button: 'right' });
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(1);
  if (touch) await page.touchscreen.tap(left.x, left.y);
  else await page.mouse.click(right.x, right.y);
  const after = await page.evaluate(() => ({
    phase: window.__hoof.state.phase,
    taps: window.__hoof.state.taps,
    held: [...window.__hoof.held],
  }));
  expect(after).toEqual({ phase: 'approach', taps: 1, held: [] });
});

test('one lost capture leaves the second assisted finger and physical keyboard working until cancellation', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'phone-landscape');
  await openGame(page);
  await page.evaluate(() => window.__hoof.setPreference('assisted', true));
  const { left, right } = await runUp(page);
  const session = await page.context().newCDPSession(page);
  const points = [
    { ...right, id: 1 },
    { x: right.x + 30, y: right.y, id: 2 },
  ];
  try {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: points,
    });
    const heldFingers = await page.evaluate(() =>
      [...window.__hoof.held].filter((key) => key.startsWith('field-')),
    );
    expect(heldFingers).toHaveLength(2);
    // Capture takes effect on the first event after pointerdown. Activate
    // both fingers before manually releasing only the first capture.
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: points.map((point) => ({ ...point, y: point.y + 12 })),
    });
    await page.keyboard.down('ArrowRight');
    await page.locator('canvas').evaluate((canvas) => {
      const key = [...window.__hoof.held].find((key) =>
        key.startsWith('field-'),
      );
      if (!key) throw new Error('No field capture');
      const pointerId = Number(key.split('-')[1]);
      canvas.releasePointerCapture(pointerId);
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: points.map((point) => ({ ...point, y: point.y + 34 })),
    });
    // Chromium can acknowledge touchMove a frame before delivering the
    // coalesced pointermove and lostpointercapture to the canvas.
    await expect
      .poll(() => page.evaluate(() => [...window.__hoof.held].sort()))
      .toEqual(['ArrowRight', heldFingers[1]]);
    await page.keyboard.up('ArrowRight');
    const taps = await page.evaluate(() => window.__hoof.state.taps);
    await page.waitForFunction(
      (prior) => window.__hoof.state.taps > prior,
      taps,
    );
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: points.map((point) => ({
        ...point,
        x: point.x + left.x - right.x,
      })),
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    expect(await page.evaluate(() => [...window.__hoof.held])).toEqual([]);
    expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(false);
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: points,
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchCancel',
      touchPoints: [],
    });
    expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(true);
    expect(await page.evaluate(() => [...window.__hoof.held])).toEqual([]);
  } finally {
    await session.detach();
  }
});

test('a pen press on the right can release on the left without cancelling a held keyboard key', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'chromium');
  await openGame(page);
  const { left, right } = await runUp(page);
  await page.keyboard.down('ArrowRight');
  const session = await page.context().newCDPSession(page);
  try {
    await session.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      pointerType: 'pen',
      button: 'left',
      buttons: 1,
      clickCount: 1,
      ...right,
    });
    expect(await page.evaluate(() => [...window.__hoof.held])).toEqual([
      'ArrowRight',
      expect.stringMatching(/^field-\d+-primary$/),
    ]);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      pointerType: 'pen',
      buttons: 1,
      ...left,
    });
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      pointerType: 'pen',
      button: 'left',
      buttons: 0,
      clickCount: 1,
      ...left,
    });
    expect(await page.evaluate(() => [...window.__hoof.held])).toEqual([
      'ArrowRight',
    ]);
    await page.keyboard.up('ArrowRight');
  } finally {
    await session.detach();
  }
});

test('Escape cancels remapping first, invalid keys stay editable, and a saved P binding survives reload', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('phone'));
  await openGame(page);
  await page.getByRole('button', { name: 'Settings and hats' }).click();
  const buttons = page.locator('.remap-buttons button');
  const primary = buttons.first();
  await primary.click();
  await expect(primary).toBeFocused();
  const message = page.locator('#key-message');
  await expect(message).toContainText('Press a key');
  await page.keyboard.press('ArrowRight');
  await expect(message).toContainText('Run uses →');
  await page.keyboard.press('d');
  await expect(message).toContainText('Run keeps →');
  await page.keyboard.press('F8');
  await expect(message).toContainText('arrow or Space');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(primary).toContainText('← / A');
  await primary.click();
  await page.keyboard.press('Tab');
  await expect(primary).toContainText('← / A');
  await expect(primary).not.toBeFocused();
  await primary.click();
  await page.keyboard.press('p');
  await expect(primary.locator('kbd')).toHaveText('P');
  await page.evaluate(() => {
    const c = window.__hoof;
    c.setPreference('primaryKey', 'Escape');
    c.setPreference('secondaryKey', 'KeyP');
    c.setPreference('secondaryKey', 'Key1');
  });
  await expect(primary.locator('kbd')).toHaveText('P');
  await expect(buttons.last()).toContainText('→ / D');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await page.waitForFunction(() => window.__hoof?.ready);
  await runUp(page);
  await page.keyboard.press('d');
  await page.keyboard.press('p');
  expect(await page.evaluate(() => window.__hoof.state.taps)).toBe(1);
  expect(await page.evaluate(() => window.__hoof.state.phase)).toBe('approach');
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(false);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(true);
});

test('editable controls, nested menu contents, and browser shortcuts retain their native keys', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('phone'));
  await openGame(page);
  await runUp(page);
  const claimed = await page.evaluate(() => {
    const consumed: string[] = [];
    function dispatch(
      el: Element,
      code: string,
      flags: KeyboardEventInit = {},
    ) {
      const event = new KeyboardEvent('keydown', {
        code,
        bubbles: true,
        cancelable: true,
        ...flags,
      });
      if (!el.dispatchEvent(event))
        consumed.push(el.outerHTML.slice(0, 50) + ' ' + code);
    }
    for (const tag of [
      'input',
      'textarea',
      'select',
      'button',
      'a',
      'div',
      'section',
      'article',
    ]) {
      const owner = document.createElement(tag);
      if (tag === 'a') owner.setAttribute('href', '#');
      if (tag === 'div') owner.setAttribute('contenteditable', '');
      if (tag === 'section')
        owner.setAttribute('contenteditable', 'plaintext-only');
      if (tag === 'article') owner.setAttribute('role', 'menu');
      const target = ['input', 'textarea', 'select'].includes(tag)
        ? owner
        : owner.appendChild(document.createElement('span'));
      document.body.append(owner);
      for (const code of ['ArrowLeft', 'ArrowRight', 'KeyP'])
        dispatch(target, code);
      owner.remove();
    }
    const canvas = document.querySelector('canvas');
    if (!canvas) throw new Error('Missing field');
    dispatch(canvas, 'KeyP', { ctrlKey: true });
    dispatch(canvas, 'ArrowLeft', { metaKey: true });
    dispatch(canvas, 'ArrowRight', { altKey: true });
    dispatch(canvas, 'ArrowLeft', { isComposing: true });
    return {
      consumed,
      taps: window.__hoof.state.taps,
      paused: window.__hoof.state.paused,
      held: [...window.__hoof.held],
    };
  });
  expect(claimed).toEqual({ consumed: [], taps: 0, paused: false, held: [] });
});

test('a 15 Hz field publishes the first green jump frame without waiting on the normal HUD interval', async ({
  page,
}) => {
  await openGame(page);
  await runUp(page);
  await page.evaluate(async () => {
    const path = '/lib/game/simulation.ts';
    const { jumpTarget, PHYSICS } = await import(path);
    const c = window.__hoof;
    c.setExporting(true);
    c.state.speed = PHYSICS.maxSpeed;
    c.state.x = jumpTarget(c.state).start - c.state.speed * 0.02;
    c.publish();
  });
  const pad = page.locator('.action-pad.secondary');
  await expect(pad).not.toHaveClass(/hot/);
  const green = await page.evaluate(async () => {
    const frame = '/lib/game/session/frame-loop.ts';
    const { advanceFrame } = await import(frame);
    const c = window.__hoof;
    c.last = c.lastPublish = 1000;
    c.exporting = false;
    advanceFrame(c, 1000 + 1000 / 15);
    c.exporting = true;
    return c.snapshot().jump.ready;
  });
  expect(green).toBe(true);
  await expect(pad).toHaveClass(/hot/);
  await expect(pad).toContainText('NOW!');
});

test('assigning Space on an active remap button consumes its release only once', async ({
  page,
}) => {
  await openGame(page);
  await page.getByRole('button', { name: 'Settings and hats' }).click();
  const keys = page.locator('.remap-buttons button');
  const primary = keys.first();
  await primary.click();
  await expect(primary).toHaveAttribute('aria-pressed', 'true');
  // Key repeat, like a recent tap, can leave the native button active
  // after the remap prompt takes the first Space press.
  await page.keyboard.down('Space');
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await expect(primary.locator('kbd')).toHaveText('Space');
  await expect(primary).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Space');
  await expect(primary).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(primary.locator('kbd')).toHaveText('Space');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
