import { EXPRESSIONS } from '../../lib/game/equipment/expressions';
import type { GameState } from '../../lib/game/simulation';
import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';
import { mediaPayload, writeProof } from './proof';

test('all four ponies wear each new expression on the field, with distinct recolours and no mid-run prints', async ({
  page,
}, info) => {
  const errors = await openFrozenScene(page);
  const proof = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const sim = '/lib/game/simulation.ts';
    const crew = '/lib/game/catalogue/crew.ts';
    const { act, createGame }: typeof import('../../lib/game/simulation') =
      await import(sim);
    const initial = createGame();
    const { boardingOrder }: typeof import('../../lib/game/catalogue/crew') =
      await import(crew);
    const ponies = ['buttercup', 'bubblegum', 'pistachio', 'midnight'] as const;
    const poses: [string, Partial<GameState>][] = [
      ['deadpanFace', { vy: 0 }],
      ['aghastFace', { phaseTime: 1 }],
      ['roarFace', { phaseTime: 1.26 }],
      ['clenchFace', { phase: 'runup', x: 110, y: 0, taps: 1 }],
      ['manicFace', { phase: 'approach', x: 900, y: -50, vy: -180 }],
      ['dizzyFace', { flipActive: true, flipProgress: 0.87, rotation: -0.72 }],
      ['furyFace', { flaps: 1 }],
      ['puffFace', { flaps: 0 }],
    ];
    const rows = [];
    const board = document.createElement('canvas');
    board.width = poses.length * 160;
    board.height = ponies.length * 160;
    const context = board.getContext('2d');
    if (!context) throw Error('Missing face proof canvas');
    function samples(data: Uint8ClampedArray) {
      return new DataView(data.buffer, data.byteOffset, data.byteLength);
    }
    for (const [row, ponyId] of ponies.entries()) {
      await r.prepareLevel(initial.world, ponyId);
      const warmed = r.paletteTextures.size;
      const prints = new Set<number>();
      const frames = [];
      for (const [col, [mood, change]] of poses.entries()) {
        const state: GameState = {
          ...initial,
          reactive: true,
          phase: 'flight',
          // Sample the ordinary face before the bite takes over the head.
          phaseTime: 0.8,
          launched: true,
          x: 2140,
          y: -235,
          vx: 460,
          vy: -110,
          time: 5,
          crew: change.phase ? undefined : boardingOrder(initial.world, 157),
          outfit: { ponyId, hat: 'helmet' },
          ...change,
        };
        if (change.flaps !== undefined) act(state, 'primary');
        r.reset();
        r.draw(state, 0, state.time);
        const head = r.flexFace;
        const socket = r.ponyParts.head;
        if (
          !head ||
          !socket ||
          socket.renderable ||
          head.texture !== socket.texture
        )
          throw Error('Expected one articulated face at the head socket');
        const box = head.getBounds();
        const source = r.canvas;
        const sx = source.width / r.w,
          sy = source.height / r.h;
        const side = Math.max(box.width, box.height) * 1.35;
        context.drawImage(
          source,
          ((box.minX + box.maxX - side) / 2) * sx,
          ((box.minY + box.maxY - side) / 2) * sy,
          side * sx,
          side * sy,
          col * 160,
          row * 160,
          160,
          160,
        );
        prints.add(head.texture.source.uid);
        const guest = r.cast.parade.bubble;
        if ((state.phase === 'flight') !== guest.visible)
          throw Error('Guest outside the approach to a boarding gate');
        frames.push({
          mood,
          correct: head.texture === r.ponyTexture(mood),
          visible:
            head.isRenderable &&
            r.pony.visible &&
            box.minX >= 0 &&
            box.minY >= 0 &&
            box.maxX < r.w &&
            box.maxY < r.h,
          width: box.width,
          behind: guest.parent === r.cast.parade.wake,
          clearance: guest.visible
            ? guest.getBounds().minX - box.maxX
            : undefined,
        });
      }
      const rgba = samples(
        context.getImageData(168, row * 160 + 8, 144, 144).data,
      );
      let ink = 0;
      let coat = 0;
      for (let i = 0; i < rgba.byteLength; i += 4) {
        const red = rgba.getUint8(i),
          green = rgba.getUint8(i + 1);
        if (
          rgba.getUint8(i + 3) &&
          red < 68 &&
          green < 68 &&
          rgba.getUint8(i + 2) < 68
        )
          ink++;
        coat += red - green;
      }
      rows.push({
        ponyId,
        ink,
        coat,
        frames,
        prints: prints.size,
        generated: r.paletteTextures.size - warmed,
      });
    }
    // Read the real printed atlas. The eyes and teeth are almost neutral,
    // while the cheek should take some coat colour, never the whole mane.
    const face = (pony: (typeof ponies)[number]) =>
      r.app.renderer.extract.pixels(r.ponyTexture('manicFace', pony));
    const original = face('buttercup');
    const base = samples(original.pixels);
    const width = original.width;
    const palettes = ponies.slice(1).map((pony) => {
      const pixels = samples(face(pony).pixels);
      let whites = 0,
        spared = 0,
        cheeks = 0,
        change = 0;
      for (let i = 0; i < base.byteLength; i += 4) {
        const x = (i / 4) % width,
          y = Math.floor(i / (4 * width));
        if (x < 60 || y < 60 || base.getUint8(i + 3) < 225) continue;
        const red = base.getUint8(i),
          green = base.getUint8(i + 1),
          blue = base.getUint8(i + 2);
        const light = Math.min(red, green, blue);
        const difference =
          (Math.abs(red - pixels.getUint8(i)) +
            Math.abs(green - pixels.getUint8(i + 1)) +
            Math.abs(blue - pixels.getUint8(i + 2))) /
          3;
        if (light > 208 && Math.max(red, green, blue) - light < 25) {
          whites++;
          if (difference < 10) spared++;
        }
        const peach =
          red >= 220 && green >= 120 && green < 204 && blue >= 80 && blue < 180;
        if (peach && x > 100 && y > 100) {
          cheeks++;
          change += difference;
        }
      }
      return {
        pony,
        whites,
        spared: spared / whites,
        cheeks,
        change: change / cheeks,
      };
    });
    return { rows, board: board.toDataURL(), palettes };
  });
  const path = info.outputPath('expressions.png');
  await writeProof(path, mediaPayload(proof.board));
  await info.attach('expressions', { path, contentType: 'image/png' });
  await writeProof(
    info.outputPath('palettes.json'),
    Buffer.from(JSON.stringify(proof.palettes)),
  );
  for (const palette of proof.palettes) {
    const context = JSON.stringify(proof.palettes);
    expect(palette.whites, context).toBeGreaterThan(1000);
    expect(palette.spared, context).toBeGreaterThan(0.9);
    expect(palette.cheeks, context).toBeGreaterThan(1000);
    expect(palette.change, context).toBeGreaterThan(15);
    expect(palette.change, context).toBeLessThan(56);
  }
  expect(new Set(proof.rows.map((row) => row.coat)).size).toBe(4);
  for (const row of proof.rows) {
    expect(row.ink).toBeGreaterThan(50);
    expect(row.generated).toBe(0);
    expect(row.prints).toBe(1);
    for (const frame of row.frames) {
      expect(frame.correct, row.ponyId + ' ' + frame.mood).toBe(true);
      expect(frame.visible, row.ponyId + ' ' + frame.mood).toBe(true);
      expect(frame.width).toBeGreaterThan(24);
      // The roar coincides with the catch at 1.25 s. At contact the
      // guest should pass under the horse, then leave the stage on rewind.
      if (frame.mood === 'roarFace') expect(frame.behind).toBe(true);
      else if (frame.clearance !== undefined)
        expect(frame.clearance, JSON.stringify(row.frames)).toBeGreaterThan(0);
    }
  }
  expect(errors).toEqual([]);
});

test('a scarred crowned face survives the pile but never the boot, even in gentle play', async ({
  page,
}, info) => {
  const errors = await openFrozenScene(page);
  const proof = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const path = '/lib/game/simulation.ts';
    const physics = '/lib/game/crash.ts';
    const landing = '/tests/support/landing.ts';
    const { STEP }: typeof import('../../lib/game/simulation') = await import(
      path
    );
    const { initPhysics }: typeof import('../../lib/game/crash') = await import(
      physics
    );
    const { drop }: typeof import('../support/landing') = await import(landing);
    await initPhysics();
    const { state: s, wreck: crash } = drop({ version: 10 });
    s.outfit = { ponyId: 'pistachio', hat: 'crown' };
    const times = [0.57, 1.31, 1.65, 2.7, 4.15, 6.69, 9.56, 13.75, 21];
    const board = document.createElement('canvas');
    board.width = times.length * 160;
    board.height = 320;
    const context = board.getContext('2d');
    if (!context) throw Error('Missing wreck proof canvas');
    const frames = [];
    let tick = 0;
    try {
      await r.prepareHat(s.outfit.hat);
      await r.prepareLevel(
        s.world,
        s.outfit.ponyId,
        undefined,
        s.ability,
        undefined,
        s.bill,
        s.equipment,
      );
      for (const [index, at] of times.entries()) {
        while (crash.elapsed < at - 1e-8 && !s.wreck?.settled) {
          if (tick === 144 || (tick > 228 && tick % 47 === 0))
            crash.action('primary');
          if (tick > 234 && tick % 61 === 0) crash.action('secondary');
          crash.step(STEP);
          if (crash.elapsed >= 13) s.wreck = crash.snapshot();
          tick++;
        }
        crash.drain();
        s.wreck = crash.snapshot();
        if (s.wreck.headId === undefined) throw Error('Missing head');
        s.phaseTime = s.wreck.time;
        s.time = 6 + s.phaseTime;
        for (const [row, gentle] of [false, true].entries()) {
          r.gentle = gentle;
          r.reset();
          r.draw(s, 0, s.time);
          const head = r.bodySprites.get(s.wreck.headId);
          if (!head) throw Error('Missing mounted head');
          const hat = r.crashHeadwear.view;
          if (s.wreck.show?.stomp?.strike) {
            if (head.visible || hat.visible || head.alpha)
              throw Error('The crown or jaw escaped');
            context.drawImage(r.canvas, index * 160, row * 160, 160, 160);
            frames.push({ at: s.phaseTime, gentle, crushed: true });
            continue;
          }
          const box = head.getBounds();
          const sx = r.canvas.width / r.w;
          const sy = r.canvas.height / r.h;
          const side = Math.max(box.width, box.height) * 1.75;
          context.drawImage(
            r.canvas,
            ((box.minX + box.maxX - side) / 2) * sx,
            ((box.minY + box.maxY - side) / 2) * sy,
            side * sx,
            side * sy,
            index * 160,
            row * 160,
            160,
            160,
          );
          frames.push({
            at: s.phaseTime,
            gentle,
            live:
              head.visible &&
              head.alpha > 0 &&
              box.minX < r.w &&
              box.maxX > 0 &&
              box.minY < r.h &&
              box.maxY > 0,
            crown:
              hat.visible &&
              hat.zIndex > head.zIndex &&
              hat.x === head.x &&
              hat.y === head.y,
            front: head.zIndex > s.wreck.bodies.length,
            face: head.texture.label,
          });
        }
      }
    } finally {
      crash.dispose();
    }
    return { frames, board: board.toDataURL() };
  });
  const path = info.outputPath('aftershock.png');
  await writeProof(path, mediaPayload(proof.board));
  await info.attach('aftershock', { path, contentType: 'image/png' });
  expect(proof.frames[0]?.face).toBe('bruisedFace');
  expect(proof.frames[1]?.face).toBe('dizzyFace');
  expect(proof.frames.at(-1)?.at).toBeGreaterThan(13.4);
  expect(proof.frames.filter((f) => f.crushed)).toHaveLength(2);
  const stages = new Set<string>();
  for (const frame of proof.frames) {
    if (frame.crushed) continue;
    if (frame.gentle) {
      expect([
        ...EXPRESSIONS.slice(12),
        'skullFace',
        'springFace',
      ]).not.toContain(frame.face);
    } else {
      const scar = frame.face?.match(/^(bruised|peeled|socket|brain)/);
      if (!scar) throw Error('Wound lost ' + JSON.stringify(frame));
      stages.add(scar[0]);
    }
    expect(frame.crown, JSON.stringify(frame)).toBe(true);
    if (frame.at > 1.5) {
      expect(frame.live, JSON.stringify(frame)).toBe(true);
      expect(frame.front, JSON.stringify(frame)).toBe(true);
    }
  }
  expect([...stages]).toEqual(['bruised', 'peeled', 'socket', 'brain']);
  expect(errors).toEqual([]);
});
