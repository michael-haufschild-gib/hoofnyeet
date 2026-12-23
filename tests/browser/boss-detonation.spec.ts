import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';

test('a detonation reveals the actual opponent at the current injury and keeps Buttercup above the hole', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const result = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const crashPath = '/lib/game/crash.ts',
      samplePath = '/tests/support/landing.ts';
    const { CrashWorld, initPhysics }: typeof import('../../lib/game/crash') =
      await import(crashPath);
    const { drop }: typeof import('../support/landing') = await import(
      samplePath
    );
    await initPhysics();
    const { state: s, wreck: ordinary } = drop({
      world: 'moon',
      version: 10,
      ability: 'dynamite',
      flips: 2,
    });
    ordinary.dispose();
    s.boss = true;
    s.bill = {
      opening: 'inspector',
      apex: 'witness',
      finale: 'carriage',
      boot: { mode: 'tour', campaign: 'classic', stage: 8, clue: 'pilot' },
    };
    const wreck = new CrashWorld(s);
    try {
      await r.prepareLevel(
        s.world,
        'buttercup',
        undefined,
        'dynamite',
        undefined,
        s.bill,
        s.equipment,
      );
      for (let i = 0; i < 80; i++) {
        if (i === 19) wreck.action('secondary');
        wreck.step(1 / 120);
        wreck.drain();
      }
      const hit = wreck.snapshot();
      const rival = hit.bodies.find((b) => b.boss);
      if (!rival) throw Error('No active opponent');
      const breach = r.impactEffects.breach;
      const sample = (hits: number, gentle = false, still = false) => {
        r.reset();
        r.gentle = gentle;
        r.reduced = still;
        s.wreck = {
          ...hit,
          bossHits: hits,
          bossHit: { at: 0.39, id: rival.id, hits },
        };
        s.bossHits = hits;
        s.time = s.sceneTime = 8 + hit.time;
        s.phaseTime = hit.time;
        r.draw(s, 0, s.time);
        const { uCell } = breach.filter.resources.delivery.uniforms;
        return {
          active: breach.open,
          subject:
            breach.filter.resources.uVisitor ===
            r.textures['grudge-moon-0']?.source,
          cell: Math.round(uCell[0] * 3),
          width: Math.round(uCell[1] * 3),
          head: r.bodySprites.get(hit.headId!)?.visible,
        };
      };
      return {
        poses: [sample(0), sample(2), sample(3), sample(3, true), sample(2)],
        still: sample(2, false, true).active,
        duck: !!r.textures['lodger-0'],
      };
    } finally {
      wreck.dispose();
    }
  });
  expect(result.poses.map((p) => p.cell)).toEqual([0, 1, 2, 0, 1]);
  for (const { active, subject, width, head } of result.poses)
    expect({ active, subject, width, head }).toEqual({
      active: true,
      subject: true,
      width: 1,
      head: true,
    });
  expect(result.still).toBe(false);
  expect(result.duck).toBe(false);
  expect(errors).toEqual([]);
});

test('a SPLAT in the first dynamite flash comes through the bathroom wall with Buttercup on a backwards seek', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const result = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const samplePath = '/tests/support/landing.ts',
      physicsPath = '/lib/game/crash.ts';
    const { drop }: typeof import('../support/landing') = await import(
      samplePath
    );
    const { initPhysics }: typeof import('../../lib/game/crash') = await import(
      physicsPath
    );
    await initPhysics();
    const { state: s, wreck } = drop({
      version: 11,
      world: 'farm',
      seed: 1143,
      ability: 'dynamite',
      flips: 2,
    });
    try {
      await r.prepareLevel(
        'farm',
        'buttercup',
        undefined,
        'dynamite',
        undefined,
        s.bill,
        s.equipment,
      );
      r.reduced = false;
      for (let i = 0; i < 82; i++) {
        s.time = i / 120;
        if (i === 19) wreck.action('secondary');
        if (i === 37) wreck.action('special');
        wreck.step(1 / 120);
        wreck.drain();
        s.wreck = wreck.snapshot();
      }
      const hit = s.wreck;
      if (!hit || !s.special?.cue) throw Error('Missing first SPLAT');
      s.phaseTime = hit.time;
      s.sceneTime = s.time;
      const expose = (age: number) => {
        r.reset();
        s.wreck = { ...hit, time: hit.time + age };
        s.sceneTime = s.time + age;
        r.draw(s, 0, s.sceneTime);
        const room = r.impactEffects.breach.open;
        const { front, back } = r.special;
        const layer = r.breakout.renderLayerChildren;
        const head =
          hit.headId === undefined ? undefined : r.bodySprites.get(hit.headId);
        if (!head) throw Error('Missing head');
        const visible = front.visible && back.visible;
        const b = layer.indexOf(back),
          h = layer.indexOf(head),
          f = layer.indexOf(front);
        const pixels = r.canvas.toDataURL();
        front.visible = back.visible = false;
        r.app.render();
        const painted = pixels !== r.canvas.toDataURL();
        return { room, visible, order: b >= 0 && b < h && h < f, painted };
      };
      return {
        move: s.special.cue.move,
        poses: [expose(0), expose(1.65), expose(0)],
      };
    } finally {
      wreck.dispose();
    }
  });
  const hit = { room: true, visible: true, order: true, painted: true };
  expect(result.move).toBe(3);
  expect(result.poses).toEqual([
    hit,
    { room: false, visible: false, order: false, painted: false },
    hit,
  ]);
  expect(errors).toEqual([]);
});
