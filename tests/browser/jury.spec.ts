import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';
import type { Container } from 'pixi.js';
import { writeProof } from './proof';

test('hungry score paddles preserve the verdict, swallow only their own judge and replay exactly', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  const report = await page.evaluate(async () => {
    const c = window.__hoof,
      r = c.renderer;
    c.setExporting(true);
    c.screen = 'game';
    c.publish();
    await r.prepareLevel('farm', 'buttercup');
    const simPath = '/lib/game/simulation.ts',
      routinePath = '/lib/game/routine.ts',
      crashPath = '/lib/game/crash.ts';
    const { createGame } = await import(simPath);
    const { newRoutine } = await import(routinePath);
    const { CrashWorld, initPhysics } = await import(crashPath);
    await initPhysics();
    const s = Object.assign(createGame(), {
      phase: 'landing',
      launched: true,
      x: 2400,
      impactX: 2400,
      y: 0,
      vx: 400,
      reactive: true,
      routine: {
        ...newRoutine(),
        completed: 3,
        counts: { tuck: 1, axel: 1, star: 1 },
        bestChain: 3,
        settled: true,
        cleanFinish: true,
        verdictAt: 3,
      },
    });
    const physics = new CrashWorld(s);
    s.wreck = physics.snapshot();
    physics.dispose();
    const rig = r as unknown as {
      routineShow: {
        front: Container;
        judges: {
          bird: Container;
          paddle: Container;
          grade: { text: string };
          mouth: Container;
        }[];
      };
    };
    const count = (v: Container): number =>
      1 + v.children.reduce((n, child) => n + count(child), 0);
    s.time = s.sceneTime = 5.2;
    s.wreck.time = 2.2;
    r.draw(s, 0, s.time);
    const countBefore = count(rig.routineShow.front),
      saved = JSON.stringify(s.routine);
    const shots: { name: string; data: string }[] = [];
    const checks = [];
    for (const gentle of [false, true]) {
      r.gentle = r.reduced = gentle;
      for (const age of [2.2, 2.95, 3.31, 3.76]) {
        s.time = s.sceneTime = 3 + age;
        s.wreck.time = age;
        r.reset();
        r.draw(s, 0, s.time);
        const before = r.canvas.toDataURL();
        r.draw(s, 0.3, 800);
        const exact = before === r.canvas.toDataURL();
        const judges = rig.routineShow.judges.map((j) => ({
          mouth: j.mouth.visible,
          scale: Math.abs(j.bird.scale.x),
          grade: j.grade.text,
          bounds: j.paddle.getBounds().rectangle,
        }));
        checks.push({ age, gentle, exact, judges });
        shots.push({
          name: `${gentle ? 'gentle' : 'normal'}-${age}`,
          data: before,
        });
        s.time = s.sceneTime = 7.65;
        s.wreck.time = 4.65;
        r.draw(s, 0, s.time);
        s.time = s.sceneTime = 3 + age;
        s.wreck.time = age;
        r.draw(s, 0, s.time);
        checks.push({
          age,
          gentle,
          exact: before === r.canvas.toDataURL(),
          judges,
        });
      }
    }
    const beforeRestore = r.canvas.toDataURL();
    r.restoreGraphics();
    r.draw(s, 0, s.time);
    const restored = beforeRestore === r.canvas.toDataURL();
    const sameCount = countBefore === count(rig.routineShow.front);
    const stageCount = count(r.app.stage);
    r.reset();
    return {
      shots,
      checks,
      restored,
      sameCount,
      stageCount,
      width: r.app.screen.width,
      unchanged: saved === JSON.stringify(s.routine),
      reset: !rig.routineShow.front.visible,
    };
  });
  for (const c of report.checks) {
    expect(c.exact, `${c.gentle}/${c.age}`).toBe(true);
    expect(c.judges.map((j) => j.grade)).toEqual(['4.9', '6.5', '0.8']);
    expect(c.judges.filter((j) => j.mouth).length).toBe(c.age < 2.4 ? 0 : 1);
    for (const judge of c.judges) {
      expect(judge.bounds.x).toBeGreaterThanOrEqual(0);
      expect(judge.bounds.x + judge.bounds.width).toBeLessThanOrEqual(
        report.width,
      );
    }
    if (c.age > 3.56) {
      expect(c.judges[1].scale).toBe(0);
      expect(c.judges[0].scale).toBeGreaterThan(0);
      expect(c.judges[2].scale).toBeGreaterThan(0);
    }
  }
  expect(report.unchanged).toBe(true);
  expect(report.sameCount).toBe(true);
  expect(report.stageCount).toBeLessThan(1024);
  expect(report.restored).toBe(true);
  expect(report.reset).toBe(true);
  for (const shot of report.shots)
    await writeProof(
      `output/playwright/polish-20260910/jury-${info.project.name}-${shot.name}.png`,
      Buffer.from(shot.data.split(',')[1], 'base64'),
    );
});

test('Buttercup gets the impact before all three named verdicts clear her face', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const frames = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const crash = '/lib/game/crash.ts';
    const sample = '/tests/support/landing.ts';
    const routine = '/lib/game/routine.ts';
    const jury = '/lib/game/acts/jury.ts';
    const { initPhysics }: typeof import('../../lib/game/crash') = await import(
      crash
    );
    const { drop }: typeof import('../support/landing') = await import(sample);
    const { newRoutine }: typeof import('../../lib/game/routine') =
      await import(routine);
    const { scoreJury }: typeof import('../../lib/game/acts/jury') =
      await import(jury);
    await initPhysics();
    const { wreck, state: s } = drop({ version: 10, speed: 810, quality: 1 });
    s.routine = { ...newRoutine(), completed: 3, settled: true, verdictAt: 0 };
    const views = [];
    try {
      await r.prepareLevel(s.world, 'buttercup');
      for (const at of [0.2, 0.72, 2.1, 2.94, 3.35, 3.87]) {
        while (wreck.elapsed < at) {
          if (wreck.elapsed === 0) wreck.action('primary');
          wreck.step(1 / 120);
        }
        s.wreck = wreck.snapshot();
        s.time = s.phaseTime = s.sceneTime = wreck.elapsed;
        scoreJury(s);
        for (const [w, h, hud, caption] of [
          [320, 353, 80, 33],
          [320, 471, 80, 33],
          [568, 255, 80, 24],
          [667, 310, 80, 24],
        ] as const) {
          r.resize(w, h, caption);
          r.hudInset = hud;
          r.reduced = w === 568;
          r.reset();
          r.draw(s, 0, s.time);
          const head =
            s.wreck.headId === undefined
              ? undefined
              : r.bodySprites.get(s.wreck.headId);
          if (!head) throw Error('Missing Buttercup');
          const face = head.getBounds();
          const front = r.routineShow.front;
          const badges = front.children
            .filter((v) => v.visible && front.visible)
            .map((v) => {
              const label = v.getChildByLabel('juror-taste', true) as
                | import('pixi.js').Text
                | null;
              const grade = v.getChildByLabel('juror-grade', true);
              const mouth = v.getChildByLabel('juror-mouth', true);
              const box = v.getBounds();
              return {
                taste: label?.visible ? label.text : '',
                gap: box.left - face.right,
                fit: Math.min(
                  box.top - hud,
                  w - box.right,
                  h - caption - box.bottom,
                ),
                size: grade?.getBounds().height ?? 0,
                readable:
                  !!grade &&
                  !!mouth &&
                  (!mouth.visible ||
                    mouth.getBounds().top >= grade.getBounds().bottom),
              };
            });
          views.push({ w, h, at, badges });
        }
      }
      // A mark during the fade belongs to the panel. The same seat can
      // still cheer a new tap after the panel leaves.
      const panel = r.routineShow;
      const result = s.routine.jury;
      if (!result?.cameo) throw Error('Missing live marks');
      result.at = [4.54, 4.54, 4.54];
      panel.update(s, 4.86, r);
      const stale = panel.front.visible;
      result.at = [4.81, 4.81, 4.81];
      panel.update(s, 4.86, r);
      return { views, stale, fresh: panel.front.visible };
    } finally {
      wreck.dispose();
    }
  });
  expect(frames.stale).toBe(false);
  expect(frames.fresh).toBe(true);
  for (const frame of frames.views) {
    const detail = JSON.stringify(frame);
    const scores = frame.badges;
    if (frame.at < 1) expect.soft(scores, detail).toHaveLength(0);
    else {
      expect
        .soft(
          scores.map((s) => s.taste),
          detail,
        )
        .toEqual(['SPIN', 'FILTH', 'WRECK']);
      expect
        .soft(
          scores.every(
            (s) => s.gap > 0 && s.fit >= 0 && s.size >= 16 && s.readable,
          ),
          detail,
        )
        .toBe(true);
    }
  }
  expect(errors).toEqual([]);
});
