import { test as base, expect, type Page } from '@playwright/test';
import { isFestive } from '../../lib/game/festive/season';

/** What a pony without any hat of her own wears. */
export const BARE_HEAD = isFestive() ? ['santa-hat'] : [];

/** Test audio may feed a recording track, but never the computer's speakers. */
export const test = base.extend<{ firstRun: boolean; preload: boolean }>({
  preload: [true, { option: true }],
  firstRun: [false, { option: true }],
  context: async ({ context, firstRun, preload }, runFixture) => {
    // Some scene tests paint a supplied pose before ever starting a course.
    // They request the same lazy renderer through the development entry point.
    if (preload)
      await context.addInitScript(() => {
        Reflect.set(window, '__hoofPreload', true);
      });
    if (!firstRun)
      await context.addInitScript(() => {
        try {
          const key = 'hoof-and-yeet:v2';
          const save = JSON.parse(localStorage.getItem(key) || '{"version":2}');
          localStorage.setItem(
            key,
            JSON.stringify({ guide: false, ...save, controlsSeen: true }),
          );
        } catch {
          /* Tests for unavailable storage retain their explicit setup. */
        }
      });
    await context.addInitScript(() => {
      // Clip previews must also remain silent if a test starts native playback.
      // Read through Reflect so the capture is not an unbound method reference:
      // the receiver is supplied explicitly at the Reflect.apply below.
      const nativePlay = Reflect.get(
        HTMLMediaElement.prototype,
        'play',
      ) as HTMLMediaElement['play'];
      HTMLMediaElement.prototype.play = function () {
        this.muted = true;
        return Reflect.apply(nativePlay, this, []);
      };
      // Preserve the native method and explicitly restore its receiver with Reflect.apply.
      const nativeConnect = Reflect.get(
        AudioNode.prototype,
        'connect',
      ) as AudioNode['connect'];
      Object.defineProperty(AudioNode.prototype, 'connect', {
        configurable: true,
        value: function (
          this: AudioNode,
          destination: AudioNode | AudioParam,
          ...ports: number[]
        ) {
          if (
            destination instanceof AudioDestinationNode &&
            !(destination.context instanceof OfflineAudioContext)
          )
            return destination;
          return Reflect.apply(nativeConnect, this, [destination, ...ports]);
        },
      });
    });
    await runFixture(context);
  },
});
export { expect };
export type { Page } from '@playwright/test';

/** A recovered renderer has every layer exactly once, in drawing order. */
export async function expectWholeStage(page: Page) {
  const layers = await page.evaluate(() => {
    const r = window.__hoof.renderer;
    const order = [
      r.scene,
      r.breakout,
      r.deluge?.road.front,
      r.routineShow.front,
      r.playerMarker.parent,
      r.cast.overlay,
    ];
    return r.app.stage.children.map((node) =>
      order.findIndex((layer) => node === layer),
    );
  });
  expect(layers).toEqual([0, 1, 2, 3, 4, 5]);
}

/** Capture errors before the first script and open a ready test arena. */
export async function openArena(page: Page, path = '/', errors: string[] = []) {
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(path);
  await page.waitForFunction(() => window.__hoof?.ready);
  return errors;
}

/** The same, for drawing tests: a shader that fails to compile only prints. */
export async function openStudio(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return openArena(page, '/', errors);
}

/** The start card opens at once and explains the controls while the course
 * is still loading behind it. */
export async function courseBehindCard(page: Page) {
  await expect(page.getByRole('button', { name: 'LET’S GO' })).toBeVisible();
  await page.waitForFunction(
    () => window.__hoof.screen === 'game' && window.__hoof.ready,
  );
}

/** The title is interactive once its menu session has started at this size. */
export async function openTitleAt(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
}

/** Two phone widths plus the short desktop and landscape layouts. */
export function tourViewports(project: string): [number, number][] {
  if (project === 'phone')
    return [
      [375, 667],
      [390, 844],
    ];
  if (project === 'phone-landscape') return [[915, 412]];
  return [
    [1280, 600],
    [1440, 900],
  ];
}

/** Exercise the cramped edges of both phone layouts. */
export async function smallPhone(page: Page, project: string) {
  if (project === 'phone')
    await page.setViewportSize({ width: 320, height: 568 });
  if (project === 'phone-landscape')
    await page.setViewportSize({ width: 667, height: 375 });
}
