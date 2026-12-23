import { expect, test, type Page } from './fixtures';
import { frozenRunway, controlTick } from './inputs';

test.use({ preload: false });

async function point(page: Page, selector: string, id = 1) {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error('Missing ' + selector);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, id };
}

function held(page: Page) {
  return page.evaluate(() => [...window.__hoof.held]);
}

test('middle click jumps during a real right mouse hold and releases independently', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('phone'), 'Mouse');
  const errors = await frozenRunway(page);
  const target = await point(page, 'canvas');
  await page.mouse.move(target.x, target.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.wheel(0, 200);
  await page.mouse.wheel(0, -200);
  expect(await page.evaluate(() => window.__hoof.state.special)).toBe(
    undefined,
  );
  await page.mouse.down({ button: 'middle' });
  await expect(page.locator('.special-pad')).toHaveAttribute('data-held', '');
  const jump = await controlTick(page);
  expect(jump.phase).toBe('approach');
  expect(jump.armed).toBe(true);
  expect(jump.held).toHaveLength(2);
  await page.mouse.up({ button: 'middle' });
  expect(await held(page)).toEqual([expect.stringMatching(/-right-primary$/)]);
  await page.mouse.up({ button: 'right' });
  expect(await held(page)).toEqual([]);
  await expect(page.locator('.special-pad')).toHaveAccessibleName('YEET');
  expect(errors).toEqual([]);
});

test('the active field and pads consume wheel-button autoscroll but release it outside play', async ({
  page,
}) => {
  await frozenRunway(page);
  const cancelled = () =>
    page.evaluate(() => {
      const send = (type: string, node: Element) =>
        !node.dispatchEvent(
          new MouseEvent(type, { bubbles: true, cancelable: true, button: 1 }),
        );
      return [...document.querySelectorAll('canvas,.play-controls button')].map(
        (node) => [send('mousedown', node), send('auxclick', node)],
      );
    });
  expect(await cancelled()).toEqual(
    Array.from({ length: 4 }, () => [true, true]),
  );
  expect(await page.evaluate(() => window.__hoof.state.special)).toBe(
    undefined,
  );
  await page.evaluate(() => window.__hoof.pause(true));
  expect((await cancelled()).flat().some(Boolean)).toBe(false);
});

test('W arms an ordinary jump and a repeated keydown never leaks into flight', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('phone'), 'Keyboard');
  await frozenRunway(page);
  await page.keyboard.down('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  expect((await controlTick(page)).phase).toBe('approach');
  await page.keyboard.down('w');
  expect((await controlTick(page)).armed).toBe(true);
  await expect(page.locator('.special-pad kbd')).toHaveText('W');
  await page.evaluate(() => {
    const c = window.__hoof;
    Object.assign(c.state, {
      phase: 'flight',
      launched: true,
      special: undefined,
    });
    c.publish();
  });
  await page.keyboard.down('w');
  expect(await page.evaluate(() => window.__hoof.state.special)).toBe(
    undefined,
  );
  await page.keyboard.up('w');
  await page.keyboard.down('ArrowUp');
  await expect(page.locator('.special-pad kbd')).toHaveText('↑');
  expect(await page.evaluate(() => window.__hoof.state.special?.pending)).toBe(
    true,
  );
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  expect(await held(page)).toEqual([]);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ArrowUp');
});

test('pressing YEET through assistive activation dispatches once and describes its phase', async ({
  page,
}) => {
  await frozenRunway(page);
  const button = page.getByRole('button', { name: 'YEET', exact: true });
  await expect(button).toHaveAccessibleDescription(
    /Jump with a trick.*Udder Pressure.*middle click/,
  );
  const seen = await button.evaluate((node: HTMLButtonElement) => {
    const c = window.__hoof;
    const press = c.action.bind(c);
    const calls: string[] = [];
    c.action = (...args) => {
      calls.push(args[0]);
      press(...args);
    };
    try {
      node.click();
    } finally {
      c.action = press;
    }
    return calls;
  });
  expect(seen).toEqual(['special']);
  expect((await controlTick(page)).armed).toBe(true);
  await expect(button).toHaveAccessibleDescription(
    /Jump with a trick.*Udder Pressure/,
  );
});

test('a second thumb can drag off and lose capture without stealing a held Run', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'phone-landscape', 'Multi-touch Chromium');
  await frozenRunway(page);
  const first = await point(page, '.action-pad.primary', 1);
  const second = await point(page, '.special-pad', 2);
  const touches = await page.context().newCDPSession(page);
  const move = (y: number) =>
    touches.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [first, { ...second, y }],
    });
  try {
    await touches.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [first, second],
    });
    const contacts = await held(page);
    expect(contacts).toHaveLength(2);
    expect((await controlTick(page)).armed).toBe(true);
    await move(second.y - 40);
    await page.locator('.special-pad').evaluate((button) => {
      const key = [...window.__hoof.held].find((id) => id.endsWith('-special'));
      if (!key) throw new Error('Missing middle thumb');
      button.releasePointerCapture(Number(key.split('-')[1]));
    });
    await move(second.y - 112);
    await expect
      .poll(() => held(page))
      .toEqual([contacts.find((id) => id.endsWith('-primary'))]);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await held(page)).toHaveLength(1);
    expect(await page.evaluate(() => window.__hoof.state.paused)).toBe(false);
    await page.evaluate(() => window.__hoof.pause(true));
    expect(await held(page)).toEqual([]);
    await touches.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
  } finally {
    await touches.detach();
  }
});

test('a version ten course retains its two buttons and ignores third-action inputs', async ({
  page,
}) => {
  await frozenRunway(page, 10);
  await expect(page.locator('.special-pad')).toHaveCount(0);
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down('w');
  const target = await point(page, 'canvas');
  await page.mouse.down({ button: 'middle' });
  await page.mouse.up({ button: 'middle' });
  await page.mouse.click(target.x, target.y, { button: 'middle' });
  expect(await held(page)).toEqual([]);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('w');
  expect((await controlTick(page)).phase).toBe('runup');
  await page.keyboard.press('ArrowLeft');
  expect((await controlTick(page)).phase).toBe('approach');
});

test('a layout change clears held controls and a paused remap replaces both defaults', async ({
  page,
}, info) => {
  test.skip(info.project.name.startsWith('phone'), 'Keyboard layout change');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'keyboard', {
      value: new EventTarget(),
      configurable: true,
    });
  });
  await frozenRunway(page);
  await page.keyboard.down('d');
  expect(await held(page)).toEqual(['KeyD']);
  await page.evaluate(() => {
    if ('keyboard' in navigator && navigator.keyboard instanceof EventTarget)
      navigator.keyboard.dispatchEvent(new Event('layoutchange'));
  });
  expect(await held(page)).toEqual([]);
  await page.keyboard.up('d');
  await page.getByRole('button', { name: 'Pause game', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: /Change Yeet key/ }).click();
  await page.keyboard.press('q');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.locator('.pause-legend kbd').nth(1)).toHaveText('Q');
  await page.getByRole('button', { name: 'RESUME', exact: true }).click();
  await page.keyboard.press('w');
  await page.keyboard.press('ArrowUp');
  expect((await controlTick(page)).phase).toBe('runup');
  await page.keyboard.press('q');
  expect((await controlTick(page)).armed).toBe(true);
});
