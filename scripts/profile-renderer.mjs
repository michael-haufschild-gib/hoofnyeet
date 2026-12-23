import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';
import { localUrl } from './local-url.mjs';

// Isolate the renderer from test locators and input automation. All variants
// play the same recorded crash transforms and semantic events at native RAF.
const headed = process.env.HOOF_HEADED === '1';
const cpuRate = Number(process.env.HOOF_CPU_RATE ?? 1);
const world = process.env.HOOF_PROFILE_WORLD ?? 'farm';
const browser = await chromium.launch({
  headless: !headed,
  args:
    process.env.HOOF_GPU === '1'
      ? ['--mute-audio', '--enable-gpu']
      : ['--mute-audio'],
});
try {
  const page = await browser.newPage({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  if (cpuRate > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
  }
  await fs.mkdir('output/playwright', { recursive: true });
  await page.addInitScript(() => {
    window.__hoofPreload = true;
  });
  await page.goto(localUrl());
  await page.waitForFunction(() => window.__hoof?.ready);
  const adaptiveOnly = process.env.HOOF_ADAPTIVE === '1';
  const fiery = process.env.HOOF_PROFILE_FIRE === '1';
  const arcade = process.env.HOOF_PROFILE_ARCADE === '1';
  // Keep layout boxes for measurement while removing animated overlays and
  // ensuring the canvas remains visible to the compositor during replay.
  await page.addStyleTag({
    content: `
    .tour-home, .topbar { display: none !important }
    .arena > :not(canvas), .play-controls { visibility: hidden !important }
    .arena > canvas { visibility: visible !important }
    *, *::before, *::after { transition: none !important; animation: none !important }
  `,
  });
  const reports = await page.evaluate(
    async (options) => {
      const c = window.__hoof;
      c.setExporting(true);
      cancelAnimationFrame(c.raf);
      // Indirect path: a runtime import the dev server resolves and transforms.
      const harnessPath = '/scripts/profile-harness.js';
      const harness = await import(harnessPath);
      const layout = async (state) => {
        const r = c.renderer;
        if (!options.arcade) {
          // Original portrait benchmark used this exact logical surface.
          r.canvas.style.width = '368px';
          r.canvas.style.height = '780px';
          r.hudInset = 80;
          r.resize(368, 780, 0);
          return;
        }
        // Give React the recorded first pose, then use the live control row
        // and HUD geometry. No game loop runs alongside the measurement.
        c.screen = 'game';
        c.state = state;
        c.publish();
        for (let i = 0; !c.hud && i < 120; i++)
          await new Promise(requestAnimationFrame);
        if (!c.hud) throw new Error('Could not measure the game HUD');
        await document.fonts.ready;
        await new Promise(requestAnimationFrame);
        const top = r.canvas.getBoundingClientRect().top;
        r.hudInset = Math.max(
          80,
          c.hud.getBoundingClientRect().bottom - top + 12,
        );
        r.resize(
          undefined,
          undefined,
          c.caption?.getBoundingClientRect().height ?? 0,
        );
      };
      return harness.profile({ ...options, layout });
    },
    { adaptiveOnly, fiery, cpuRate, world, arcade },
  );
  await fs.writeFile(
    `output/playwright/renderer-profile${arcade ? '-arcade' : ''}${adaptiveOnly ? '-auto' : ''}${headed ? '-headed' : ''}${fiery ? '-fire' : ''}${cpuRate > 1 ? `-cpu${cpuRate}` : ''}${world !== 'farm' ? `-${world}` : ''}.json`,
    JSON.stringify(reports, null, 2),
  );
  console.log(JSON.stringify(reports, null, 2));
} finally {
  await browser.close();
}
