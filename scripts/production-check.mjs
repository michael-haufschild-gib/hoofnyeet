import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';
import { driveRound } from './round-driver.mjs';
import { seedPreview, trackPreviewAssets } from './browser-assets.mjs';
import { localUrl } from './local-url.mjs';

const browser = await chromium.launch({
  headless: process.env.HOOF_HEADED !== '1',
  args:
    process.env.HOOF_GPU === '1'
      ? ['--mute-audio', '--enable-gpu']
      : ['--mute-audio'],
});
const viewport = {
  width: Number(process.env.HOOF_WIDTH ?? 1280),
  height: Number(process.env.HOOF_HEIGHT ?? 720),
};
const mobile = process.env.HOOF_MOBILE === '1';
const page = await browser.newPage({
  ignoreHTTPSErrors: true,
  viewport,
  isMobile: mobile,
  hasTouch: mobile,
  deviceScaleFactor: mobile ? 2 : 1,
});
const failures = [];
page.on('pageerror', (error) => failures.push(error.message));
const track = trackPreviewAssets(page, failures);
try {
  await fs.mkdir('output/playwright', { recursive: true });
  await seedPreview(page);
  const url = localUrl('preview');
  const response = await page.goto(url);
  if (!response?.ok())
    throw new Error(
      `Production preview returned ${response?.status()} at ${url}. Start pnpm preview first.`,
    );
  const quick = page.getByRole('button', { name: 'Quick play', exact: true });
  await quick.and(page.locator('button:enabled')).waitFor();
  await page.waitForLoadState('networkidle');
  const title = await track();
  const { assets } = title;
  const download = {
    ...title,
    developmentHooks: await page.evaluate(() => '__hoof' in window),
  };
  if (
    assets.some(
      ({ path }) =>
        path.endsWith('.wasm') ||
        path.endsWith('/sprites/torso.webp') ||
        // crash-show is shared catalogue data used by the title.
        /^\/assets\/(pixi|rapier|renderer|crash(?!-show-))-[^/]+\.js$/.test(
          path,
        ),
    )
  )
    throw new Error('The title loaded the game engine or the pony sheet.');
  // The legacy CSS transform and the popup's own offset must combine to
  // a single centering step in the minified bundle, including on phones.
  await page.getByRole('button', { name: 'How to play', exact: true }).click();
  const guide = page.getByRole('dialog', { name: 'How to play', exact: true });
  const inside = await guide.evaluate((el) => {
    const b = el.getBoundingClientRect();
    return (
      b.left >= 0 &&
      b.top >= 0 &&
      b.right <= innerWidth &&
      b.bottom <= innerHeight
    );
  });
  if (!inside)
    throw new Error('The production guide sits outside the viewport.');
  await guide.getByRole('button', { name: 'Close', exact: true }).click();
  await quick.click();
  const guideReady = page.getByRole('button', {
    name: 'LET’S GO',
    exact: true,
  });
  await guideReady.waitFor();
  await page.locator('.arena.screen-game:not([data-preparing])').waitFor();
  await page.locator('.action-pad.primary').waitFor({ state: 'attached' });
  const beforeStart = await track();
  if (beforeStart.fullSheets)
    failures.push('Full company sheets arrived before first play.');
  // A bundler can eagerly register Pixi's pointer ticker despite explicit
  // opt-out. Once the guide settles there must be a break in JS frame work.
  const sleeps = await page.evaluate(async () => {
    const request = window.requestAnimationFrame;
    let scheduled = false;
    window.requestAnimationFrame = (callback) => {
      scheduled = true;
      return request.call(window, callback);
    };
    try {
      for (let turn = 0; turn < 12; turn++) {
        scheduled = false;
        await new Promise((done) => request.call(window, done));
        if (!scheduled) return true;
      }
      return false;
    } finally {
      window.requestAnimationFrame = request;
    }
  });
  if (!sleeps) failures.push('Frame loop remained active under the guide.');
  await guideReady.click();
  const pads = mobile
    ? await Promise.all(
        [0, 1].map(async (slot) => {
          const box = await page.locator('.action-pad').nth(slot).boundingBox();
          if (!box) throw new Error(`Missing touch control ${slot}`);
          return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        }),
      )
    : null;
  const tap = async (left) => {
    if (pads) {
      const point = pads[left ? 0 : 1];
      await page.touchscreen.tap(point.x, point.y);
    } else await page.keyboard.press(left ? 'ArrowLeft' : 'ArrowRight');
  };
  await page.evaluate(() => {
    window.__frameMeasurement = {
      durations: [],
      phases: {},
      longFrames: [],
      longTasks: [],
      longAnimationFrames: [],
      started: performance.now(),
      last: 0,
      active: true,
      observers: [],
    };
  });
  // Each observer is installed by its own evaluate call. Splitting them keeps
  // every serialized callback small enough to read, and a browser that lacks
  // one entry type still gets the other.
  await page.evaluate(() => {
    if (!PerformanceObserver.supportedEntryTypes.includes('longtask')) return;
    const frames = window.__frameMeasurement;
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (frames.longTasks.length >= 80) break;
        frames.longTasks.push({
          atMs: entry.startTime - frames.started,
          durationMs: entry.duration,
          name: entry.name,
        });
      }
    });
    observer.observe({ type: 'longtask' });
    frames.observers.push(observer);
  });
  await page.evaluate(() => {
    if (
      !PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')
    ) {
      return;
    }
    const frames = window.__frameMeasurement;
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (frames.longAnimationFrames.length >= 80) break;
        frames.longAnimationFrames.push({
          atMs: entry.startTime - frames.started,
          durationMs: entry.duration,
          blockingDurationMs: entry.blockingDuration,
          scripts: entry.scripts.map((script) => ({
            durationMs: script.duration,
            invoker: script.invoker,
            source: script.sourceURL,
            forcedStyleAndLayoutDurationMs: script.forcedStyleAndLayoutDuration,
          })),
        });
      }
    });
    observer.observe({ type: 'long-animation-frame' });
    frames.observers.push(observer);
  });
  await page.evaluate(() => {
    const frames = window.__frameMeasurement;
    const sample = (now) => {
      if (!frames.active) return;
      if (frames.last) {
        const duration = now - frames.last;
        frames.durations.push(duration);
        const key = frames.phase ?? 'Starting';
        const group = (frames.phases[key] ??= { frames: 0, duration: 0 });
        group.frames++;
        group.duration += duration;
        // Read the UI only for an outlier; continuous DOM sampling would add
        // work to the frame loop we are measuring.
        if (duration > 50 && frames.longFrames.length < 80) {
          frames.longFrames.push({
            atMs: now - frames.started,
            durationMs: duration,
            control: document
              .querySelector('.action-pad.primary')
              ?.textContent.trim(),
            hidden: document.hidden,
          });
        }
      }
      frames.last = now;
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.locator('canvas').focus();
  const { presses, actions } = await driveRound(page, tap);
  for (const action of ['run', 'jump', 'flap', 'trick', 'bounce', 'power']) {
    if (!actions[action]) failures.push('Skipped ' + action);
  }
  const result = page.getByRole('region', { name: 'Attempt results' });
  await result.waitFor();
  const rendering = await page.evaluate(() => {
    const measurement = window.__frameMeasurement;
    measurement.active = false;
    for (const observer of measurement.observers) observer.disconnect();
    const samples = measurement.durations.sort((a, b) => a - b);
    const canvas = document.querySelector('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    const rendererInfo = gl?.getExtension('WEBGL_debug_renderer_info');
    return {
      gpu: rendererInfo
        ? gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL)
        : gl?.getParameter(gl.RENDERER),
      frames: samples.length,
      phases: measurement.phases,
      fps:
        (1000 * samples.length) / samples.reduce((total, ms) => total + ms, 0),
      p95FrameMs: samples[Math.floor(samples.length * 0.95)],
      maxFrameMs: samples.at(-1),
      framesOver50ms: samples.filter((ms) => ms > 50).length,
      longFrames: measurement.longFrames,
      longTasks: measurement.longTasks,
      longAnimationFrames: measurement.longAnimationFrames,
      jsHeapMB: performance.memory?.usedJSHeapSize / 1e6,
      renderScale: (() => {
        const canvas = document.querySelector('canvas');
        return canvas.width / canvas.clientWidth;
      })(),
    };
  });
  const {
    assets: attemptAssets,
    bytes: firstAttemptBytes,
    transferred: firstAttemptTransfer,
  } = await track({
    refined: true,
  });
  const engines = attemptAssets.filter(({ path }) => path.endsWith('.wasm'));
  if (engines.length !== 1)
    throw new Error(
      'Expected one WebAssembly download for a round, got ' + engines.length,
    );
  if (!attemptAssets.some(({ path }) => path.endsWith('/sprites/torso.webp')))
    throw new Error('The course measurement omitted worker-loaded artwork.');
  const report = {
    ...download,
    viewport,
    mobileEmulation: mobile,
    input: mobile ? 'native touch' : 'keyboard',
    beforeStart,
    firstAttemptBytes,
    firstAttemptTransfer,
    actions,
    presses,
    rendering,
    result: await result.innerText(),
    failures,
  };
  await fs.writeFile(
    'output/playwright/production-check.json',
    JSON.stringify(report, null, 2),
  );
  await fs.writeFile(
    `output/playwright/production-check-${viewport.width}x${viewport.height}.json`,
    JSON.stringify(report, null, 2),
  );
  console.log(
    JSON.stringify(
      {
        megabytes: download.bytes / 1e6,
        transferredMB: download.transferred / 1e6,
        beforeStartTransferredMB: beforeStart.transferred / 1e6,
        firstAttemptTransferredMB: firstAttemptTransfer / 1e6,
        beforeStartMegabytes: beforeStart.bytes / 1e6,
        firstAttemptMegabytes: firstAttemptBytes / 1e6,
        requests: download.requests,
        developmentHooks: download.developmentHooks,
        actions,
        presses,
        rendering,
        result: report.result,
        failures,
      },
      null,
      2,
    ),
  );
  if (failures.length || download.bytes > 8e6 || download.developmentHooks)
    process.exitCode = 1;
} finally {
  await browser.close();
}
