// Measure uncached title interactivity, settled GPU traffic and the first tap.
// pnpm build && HOOF_PREVIEW_URL=http://... node scripts/profile-home.mjs
import { chromium } from '@playwright/test';
import { seedPreview, trackPreviewAssets } from './browser-assets.mjs';
import { localUrl } from './local-url.mjs';

const runs = Number(process.env.HOOF_RUNS ?? 3);
const throttle = Number(process.env.HOOF_CPU_RATE ?? 4);
const browser = await chromium.launch({
  args:
    process.env.HOOF_GPU === '1'
      ? ['--mute-audio', '--enable-gpu']
      : ['--mute-audio'],
});

function installCounters() {
  const gl = { calls: 0, points: 0, uploads: 0 };
  window.hoofProbe = gl;
  const instrument = (proto, method, observe) => {
    const original = proto[method];
    proto[method] = function (...args) {
      observe(args);
      return Reflect.apply(original, this, args);
    };
  };
  const draw = (index) => (args) => {
    gl.calls++;
    gl.points += args[index];
  };
  const upload = () => gl.uploads++;
  for (const type of [WebGLRenderingContext, WebGL2RenderingContext]) {
    instrument(type.prototype, 'drawArrays', draw(2));
    instrument(type.prototype, 'drawElements', draw(1));
    instrument(type.prototype, 'texImage2D', upload);
    instrument(type.prototype, 'texSubImage2D', upload);
  }
  const check = () => {
    const quick = document.querySelector('button.quick-play');
    if (quick && !quick.disabled) gl.ready = performance.now();
    else requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
}

// Take both timestamps in the page. A browser automation wait can add
// hundreds of milliseconds, and the practice pads appear before WebGL.
function observeQuickPlay() {
  const resume = () => {
    const start = performance.now();
    const times = {};
    const measure = () => {
      const ms = performance.now() - start;
      if (
        times.tapToCardMs === undefined &&
        document.querySelector('.start-card .start-steps')
      )
        times.tapToCardMs = ms;
      const game =
        document.querySelector('.arena.screen-game:not([data-preparing])') &&
        document.querySelector('.action-pad.primary');
      const go = document.querySelector('.start-card .arcade-button:enabled');
      if (!game || go?.textContent.trim() !== 'LET’S GO') {
        requestAnimationFrame(measure);
        return;
      }
      times.tapToGuideMs = ms;
      // A presentation opportunity after the complete course is ready.
      requestAnimationFrame(() => {
        times.tapToNextFrameMs = performance.now() - start;
        window.hoofProbe.launch = times;
      });
    };
    requestAnimationFrame(measure);
  };
  document.querySelector('.quick-play').addEventListener('click', resume, {
    once: true,
    capture: true,
  });
}

async function launch(page, mobile) {
  await page.evaluate(observeQuickPlay);
  const quick = page.getByRole('button', { name: 'Quick play', exact: true });
  if (mobile) await quick.tap();
  else await quick.click();
  await page.waitForFunction(() => window.hoofProbe.launch);
  const times = await page.evaluate(() => window.hoofProbe.launch);
  if (times.tapToCardMs === undefined)
    throw new Error('The first launch omitted the practice pads.');
  return times;
}

async function metrics(client) {
  const { metrics } = await client.send('Performance.getMetrics');
  return Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
}

async function sample(page, client) {
  const gl = await page.evaluate(() => window.hoofProbe);
  const cpu = await metrics(client);
  await page.waitForTimeout(2000);
  const idle = await metrics(client);
  const pic = await page.evaluate(() => window.hoofProbe);
  const sec = idle.Timestamp - cpu.Timestamp;
  return {
    interactiveMs: gl.ready,
    drawsPerSec: (pic.calls - gl.calls) / sec,
    verticesPerSec: (pic.points - gl.points) / sec,
    textureUploads: gl.uploads,
    heapMB: cpu.JSHeapUsedSize / 1e6,
    mainThreadMsPerSec: ((idle.TaskDuration - cpu.TaskDuration) * 1000) / sec,
    scriptMsPerSec: ((idle.ScriptDuration - cpu.ScriptDuration) * 1000) / sec,
  };
}

async function run(mobile) {
  const page = await browser.newPage({
    hasTouch: mobile,
    isMobile: mobile,
    ignoreHTTPSErrors: true,
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1280, height: 720 },
    deviceScaleFactor: mobile ? 2 : 1,
  });
  try {
    const client = await page.context().newCDPSession(page);
    await client.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    await client.send('Performance.enable');
    const failed = [];
    page.on('pageerror', (error) => failed.push(error.message));
    const track = trackPreviewAssets(page, failed);
    await seedPreview(page);
    await page.addInitScript(installCounters);
    await page.goto(localUrl('preview'));
    await page.waitForFunction(() => window.hoofProbe.ready);
    await page.waitForLoadState('networkidle');
    const result = await sample(page, client);
    const title = await track();
    result.titleRequests = title.requests;
    result.titleBytes = title.bytes;
    result.titleTransfer = title.transferred;
    Object.assign(result, await launch(page, mobile));
    const before = await track();
    if (before.fullSheets)
      throw new Error('Full company sheets arrived before first play.');
    result.beforeStartBytes = before.bytes;
    result.beforeStartTransfer = before.transferred;
    result.beforeStartRequests = before.requests;
    const go = page.getByRole('button', { name: 'LET’S GO', exact: true });
    if (mobile) await go.tap();
    else await go.click();
    const refined = await track({ refined: true });
    result.refinedCourseBytes = refined.bytes;
    result.refinedCourseTransfer = refined.transferred;
    result.refinedCourseRequests = refined.requests;
    result.fullSheets = refined.fullSheets;
    if (failed.length) throw new Error(failed.join('\n'));
    return result;
  } finally {
    await page.context().close();
  }
}

function median(rows) {
  const report = {};
  for (const key of Object.keys(rows[0])) {
    const values = rows.map((row) => row[key]).sort((a, b) => a - b);
    report[key] = Number(values[Math.floor(values.length / 2)].toFixed(2));
  }
  return report;
}

try {
  for (const mobile of [false, true]) {
    const results = [];
    for (let i = 0; i < runs; i++) results.push(await run(mobile));
    console.log(
      JSON.stringify(
        { mobile, runs, throttle, median: median(results), results },
        null,
        2,
      ),
    );
  }
} finally {
  await browser.close();
}
