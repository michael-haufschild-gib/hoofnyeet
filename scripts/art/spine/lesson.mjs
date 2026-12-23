// node scripts/art/spine/lesson.mjs [address of the dev server]
// Prints the start card's little film from the live game: Buttercup's own
// gallop, the biting trampoline and what comes back down. One sheet per season.
// It photographs a running dev server, so prepare-arcade.mjs leaves it out.
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { key } from '../mayhem/key.mjs';
import { CLOSE_UP, savePicture } from '../mayhem/sheet.mjs';

const base = process.argv[2] ?? 'http://hoofnyeet.localhost:1355/';
const CELL = { width: 336, height: 264 };
const COLUMNS = 8;
const clear = '#00000000';

/** Runs in the page. Poses the real rig off screen and photographs it. */
async function shoot({ width, height, wipeout }) {
  const game = window.__hoof;
  const r = game.renderer;
  game.pause(true);
  const source = await (await fetch('/lib/game/mayhem/puppet.ts')).text();
  const { Container, Graphics, Rectangle } = await import(
    source.match(/from "([^"]*pixi__js[^"]*)"/)[1]
  );
  const { poseHorse } = await import('/lib/game/renderer/pony-rig.ts');
  const { hoofPosition } =
    await import('/lib/game/catalogue/encores/runway.ts');
  const { TRACK } = await import('/lib/game/simulation.ts');
  const s = structuredClone(game.state);
  Object.assign(s, { paused: false, phase: 'runup', taps: 8, speed: 200 });
  delete s.firstRun;
  delete s.startLine;
  // The programme is drawn by lot. Print the same one every time.
  s.bill = { ...s.bill, mouth: 'dentures', wipeout };
  await r.clinic.prepare(r, wipeout, 'buttercup');

  function photograph(actors, x, y, scale) {
    const box = new Container();
    const homes = actors.map((actor) => [
      actor,
      actor.parent,
      actor.parent?.getChildIndex(actor),
      actor.x,
      actor.y,
    ]);
    box.addChild(...actors);
    const picture = r.app.renderer.extract.canvas({
      target: box,
      frame: new Rectangle(x, y, width / scale, height / scale),
      resolution: scale,
    });
    for (const [actor, parent, at, left, top] of homes) {
      actor.position.set(left, top);
      if (parent) parent.addChildAt(actor, at);
    }
    return picture.toDataURL('image/png');
  }

  function pony(time) {
    poseHorse(r, s, time);
    const ground = s.phase === 'runup' ? r.pony.y : -72;
    const { x, y } = r.pony;
    r.pony.position.set(0, ground);
    const picture = photograph([r.pony], -118, -192, 1.3);
    r.pony.position.set(x, y);
    return picture;
  }

  // The grin belongs to one stretch of every 440 units of road.
  const road = 90 + 440 + 157;
  const stride = hoofPosition(road);
  const pictures = [];
  for (let i = 0; i < 8; i++) {
    let x = road;
    while (hoofPosition(x) - stride < i / 2) x += 0.25;
    s.x = x;
    s.time = 6 + i * 0.06;
    pictures.push(pony(s.time));
  }
  Object.assign(s, { phase: 'flight', launched: true, phaseTime: 0.12 });
  Object.assign(s, { vx: 700, vy: -700, y: -160 });
  pictures.push(pony(9));
  Object.assign(s, { phaseTime: 0.6, vy: 170 });
  pictures.push(pony(9.2));

  function trampoline(state) {
    const frame = new Graphics();
    r.gnashers.draw(frame, { ...s, ...state }, false);
    const teeth = r.gnashers.view;
    return photograph([frame, teeth], TRACK.trampoline - 168, -224, 1);
  }
  pictures.push(
    trampoline({ phase: 'countdown', phaseTime: 0.4, x: 200, vy: 0 }),
  );
  return pictures;
}

async function film(browser, season, wipeout) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
  });
  await page.route(/festive\/season\.ts/, async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    await route.fulfill({
      response,
      body: body.replace(/SEASON = (['"])\w+\1/, `SEASON = '${season}'`),
    });
  });
  await page.goto(base);
  await page.waitForFunction(() => window.__hoof?.ready);
  await page.evaluate(() => {
    window.__hoof.save.guide = false;
    window.__hoof.save.controlsSeen = true;
    return window.__hoof.start('farm', ['spring']);
  });
  await page.waitForFunction(
    () =>
      window.__hoof.screen === 'game' && window.__hoof.state.phase === 'runup',
  );
  const pictures = await page.evaluate(shoot, { ...CELL, wipeout });
  await page.close();
  return pictures.map((url) => Buffer.from(url.split(',')[1], 'base64'));
}

function inCell(picture, size) {
  return sharp(picture)
    .trim()
    .resize({ ...size, fit: 'inside' })
    .png()
    .toBuffer()
    .then((input) =>
      sharp({ create: { ...CELL, channels: 4, background: clear } })
        .composite([{ input }])
        .png()
        .toBuffer(),
    );
}

function piece(file, left, top, width, height) {
  return sharp('public/arcade/' + file + '.webp')
    .extract({ left, top, width, height })
    .png()
    .toBuffer();
}

/** One drawing from the painted sheet of splashes. */
async function crown() {
  const { data, info } = await key('assets/source-art/mayhem/crown.png', false);
  return sharp(data, { raw: info })
    .extract({ left: 782, top: 44, width: 350, height: 416 })
    .png()
    .toBuffer();
}

/** What is left of her. The helmet is the one part under warranty. */
async function remains() {
  const { data, info } = await key(
    'assets/source-art/mayhem/xmas-helmet.png',
    false,
  );
  const helmet = await sharp(data, { raw: info }).png().toBuffer();
  const size = { width: 190, height: 190 };
  return Promise.all([
    inCell(helmet, size),
    inCell(await piece('butchery', 810, 480, 165, 120), size),
    inCell(await piece('giblets', 0, 0, 192, 192), size),
    inCell(await crown(), CELL),
    inCell(await piece('butchery', 1138, 243, 76, 114), size),
  ]);
}

const browser = await chromium.launch({ args: ['--mute-audio'] });
try {
  const parts = await remains();
  for (const [season, name, wipeout] of [
    ['none', 'lesson', 'pilot'],
    ['christmas', 'festive-lesson', 'pinata'],
  ]) {
    const cells = [...(await film(browser, season, wipeout)), ...parts];
    const sheet = sharp({
      create: {
        width: CELL.width * COLUMNS,
        height: CELL.height * Math.ceil(cells.length / COLUMNS),
        channels: 4,
        background: clear,
      },
    }).composite(
      cells.map((input, i) => ({
        input,
        left: (i % COLUMNS) * CELL.width,
        top: Math.floor(i / COLUMNS) * CELL.height,
      })),
    );
    await savePicture(
      sheet,
      'public/arcade/' + name,
      { quality: 78, alphaQuality: 90, effort: 6 },
      CLOSE_UP,
    );
  }
} finally {
  await browser.close();
}
