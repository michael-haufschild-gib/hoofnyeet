import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';
import { matinees } from '../../lib/game/acts/openings';
import type { Container, Mesh, WebGLRenderer } from 'pixi.js';
import type { GameState } from '../../lib/game/game-state';

test('all twenty openings draw different pictures and answer a jump with just the single prepared GPU program', async ({
  page,
}) => {
  if ((page.viewportSize()?.width ?? 0) > 1000)
    await page.setViewportSize({ width: 768, height: 432 });
  const errors = await openFrozenScene(page);
  const proof = await page.evaluate(async (names) => {
    const path = '/lib/game/simulation.ts';
    const { createGame }: typeof import('../../lib/game/simulation') =
      await import(path);
    const r = window.__hoof.renderer;
    const native = r.app.renderer as WebGLRenderer;
    const driver = native.shader as unknown as {
      _programDataHash: Record<string, unknown>;
    };
    const numberLinked = () => Object.keys(driver._programDataHash).length;
    const seen = new Set<string>();
    const frames = new Set<number>();
    const s: GameState = {
      ...createGame(),
      time: 3.6,
      phase: 'runup',
      phaseTime: 1.46,
      reactive: true,
      contentVersion: 11,
      x: 471,
      speed: 336,
      vx: 336,
    };
    const stamp = document.createElement('canvas');
    stamp.width = stamp.height = 48;
    const ink = stamp.getContext('2d', { willReadFrequently: true });
    if (!ink) throw Error('Missing print check');
    const read = (stage: Container) => {
      const size = 320 * stage.scale.x;
      const px = r.canvas.width / r.w;
      ink.drawImage(
        r.canvas,
        (stage.x - size * 0.5) * px,
        (stage.y - size * 0.5) * px,
        size * px,
        size * px,
        0,
        0,
        48,
        48,
      );
      const data = ink.getImageData(0, 0, 48, 48).data;
      return data.reduce(
        (value, byte) => Math.imul(value ^ byte, 16777619) >>> 0,
        2166136261,
      );
    };
    const trace = [];
    let old: Container | undefined;
    for (const opening of names) {
      const bill = {
        opening,
        stunt: 'inspector',
        apex: 'shoal',
        finale: 'carriage',
      } as const;
      const before = numberLinked();
      await r.prepareLevel(
        'farm',
        'buttercup',
        undefined,
        'spring',
        undefined,
        bill,
      );
      const ready = numberLinked();
      const stage = r.scene.getChildByLabel('opening-stage', true);
      const mesh = stage?.getChildByLabel('opening-' + opening) as
        | Mesh
        | undefined;
      if (!stage || !mesh?.shader?.glProgram.fragment)
        throw Error('No GPU actor for ' + opening);
      seen.add(mesh.shader.glProgram.fragment);
      const retired = !old || old.destroyed;
      old = mesh;
      r.reset();
      r.draw({ ...s, bill }, 0, s.time);
      const visible =
        stage.visible &&
        stage.eventMode === 'none' &&
        stage.children.length === 3;
      const first = read(stage);
      frames.add(first);
      const bounded = stage.scale.x * 320 <= Math.min(r.w, r.h);
      const launch: GameState = {
        ...s,
        bill,
        phase: 'flight',
        launched: true,
        time: 5.9,
        phaseTime: 0.319,
        quality: 0.97,
        x: 1390,
        y: -185,
        vx: 614,
        vy: -388,
      };
      r.draw(launch, 0, launch.time);
      const after = read(stage);
      const rolled = mesh.shader.resources.cue.uniforms.uAct[3] > 0.71;
      r.reset();
      r.draw({ ...s, bill }, 0, s.time);
      const repeat = read(stage);
      // Paused footage has its own cursor. The saved scene time still
      // drives both the animated sprites and the GPU artwork.
      r.reset();
      const paused = { ...s, bill, paused: true, time: 77, sceneTime: s.time };
      r.draw(paused, 0, paused.time);
      const replay = read(stage);
      r.draw({ ...launch, phaseTime: 2.46 }, 0, launch.time + 2.14);
      trace.push({
        opening,
        visible,
        retired,
        bounded,
        activated: rolled && first !== after,
        repeat: first === repeat,
        replay: first === replay,
        closed: !stage.visible,
        linked: ready - before,
        live: numberLinked() - ready,
        gl: native.gl.getError(),
      });
    }
    return { trace, shaders: seen.size, frames: frames.size };
  }, matinees);
  expect(proof.shaders).toEqual(matinees.length);
  expect(proof.frames).toEqual(matinees.length);
  for (const [i, row] of proof.trace.entries()) {
    expect(row, row.opening).toMatchObject({
      visible: true,
      retired: true,
      bounded: true,
      activated: true,
      repeat: true,
      replay: true,
      closed: true,
      live: 0,
      gl: 0,
    });
    if (i) expect(row.linked, row.opening).toBe(1);
  }
  expect(errors).toEqual([]);
});
