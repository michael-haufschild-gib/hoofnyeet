import { test, expect, type Page } from './fixtures';
import { openFrozenScene } from './scene-fixture';

async function openImpacts(page: Page) {
  const errors = await openFrozenScene(page);
  const stage = await page.evaluateHandle(async () => {
    const path = '/lib/game/simulation.ts';
    const { createGame }: typeof import('../../lib/game/simulation') =
      await import(path);
    const support = '/tests/support/impact-stage.ts';
    const { impactPose }: typeof import('../support/impact-stage') =
      await import(support);
    const r = window.__hoof.renderer;
    return { r, createGame, read: () => impactPose(r.impactEffects) };
  });
  return { errors, stage };
}

test('impact graphics and pony motion freeze together and slow replay uses recorded time', async ({
  page,
}) => {
  const { errors, stage } = await openImpacts(page);
  const proof = await stage.evaluate(({ r: effects, createGame, read }) => {
    effects.reset();
    const s = createGame();
    Object.assign(s, {
      phase: 'flight',
      x: 2200,
      y: -200,
      vx: 650,
      vy: -50,
      sceneTime: 8,
      time: 10,
    });
    effects.draw(s, 0, s.time);
    effects.event({
      id: 'freeze-review',
      kind: 'land',
      x: 2200,
      y: -70,
      time: 10,
      sceneTime: 8,
    });
    effects.draw(s, 1 / 60, s.time);
    const scene = () => ({
      impact: read(),
      pony: Object.values(effects.ponyParts).map((part) => [
        part.x,
        part.y,
        part.rotation,
        part.scale.x,
        part.scale.y,
      ]),
    });
    const pose = scene();
    const burst = pose.impact.bursts[0];
    if (!burst) throw new Error('Missing flash during the freeze');
    const frozenAge = burst.age;
    const frozenProgress = burst.progress;
    for (let i = 1; i <= 12; i++) {
      s.time = 10 + i / 60;
      effects.draw(s, 1 / 60, s.time);
    }
    const frozen = scene();
    for (let i = 1; i <= 30; i++) {
      s.sceneTime = 8 + i / 120;
      s.time = 10.2 + i / 60;
      effects.draw(s, 1 / 60, s.time);
    }
    const world = effects.actors.parent;
    const front = effects.impactEffects.container.parent;
    if (!world || !front) throw new Error('Missing effect layer');
    return {
      pose,
      frozen,
      frozenAge,
      frozenProgress,
      replay: scene(),
      raysBehindPony:
        world.getChildIndex(effects.impactEffects.backdrop) <
        world.getChildIndex(effects.actors),
      effectsInFront:
        world.getChildIndex(front) > world.getChildIndex(effects.actors),
    };
  });
  await stage.dispose();
  expect(proof.frozen).toEqual(proof.pose);
  expect(proof.pose.pony.length).toBeGreaterThan(3);
  const flash = proof.replay.impact.bursts[0];
  if (!flash) throw new Error('Missing flash after the freeze');
  expect(flash.age - proof.frozenAge).toBeCloseTo(0.25, 6);
  expect(flash.progress).toBeGreaterThan(proof.frozenProgress);
  expect(errors).toEqual([]);
  expect(proof.raysBehindPony).toBe(true);
  expect(proof.effectsInFront).toBe(true);
});

test('contact shaders and debris keep identical poses at different rendering rates and ignore duplicate events', async ({
  page,
}) => {
  const { errors, stage } = await openImpacts(page);
  const report = await stage.evaluate(({ r, createGame, read }) => {
    const fx = r.impactEffects;
    const poses = [];
    const lens = fx.lens.filter;
    let passes = 0;
    const apply = lens.apply.bind(lens);
    lens.apply = (...args) => {
      passes++;
      apply(...args);
    };
    const events = [
      {
        id: 'clock-land',
        kind: 'land' as const,
        x: 2210,
        y: -60,
        sceneTime: 5,
        time: 9,
      },
      {
        id: 'clock-explosion',
        kind: 'crunch' as const,
        sound: 'explosion',
        x: 2240,
        y: -30,
        sceneTime: 5.16,
        time: 9.16,
      },
    ] as const;
    for (const fps of [15, 30, 60, 120]) {
      r.reset();
      const state = createGame();
      Object.assign(state, {
        phase: 'flight',
        phaseTime: 3,
        x: 2200,
        y: -140,
        vx: 420,
        vy: 0,
      });
      const sequence = events.values();
      let next = sequence.next();
      for (let tick = 0; tick <= Math.ceil(fps * 0.65); tick++) {
        const time = Math.min(5.4, 4.75 + tick / fps);
        while (!next.done && next.value.sceneTime <= time) {
          r.event(next.value);
          next = sequence.next();
        }
        state.sceneTime = time;
        r.draw(state, 1 / fps, 100 + time);
      }
      if (!fx.lens.filter.enabled)
        throw new Error('Contact refraction was not rendered');
      const pose = read();
      r.event(events[1]);
      r.draw(state, 0, 999);
      poses.push([pose, read()]);
    }
    passes = 0;
    r.app.render();
    const enabled = passes;
    lens.enabled = false;
    r.app.render();
    lens.apply = apply;
    r.reset();
    return {
      poses,
      enabled,
      disabled: passes - enabled,
      reset: {
        motes: read().motes.length,
        lens: fx.lens.filter.enabled,
      },
    };
  });
  await stage.dispose();
  const first = report.poses[0]?.[0];
  if (!first) throw new Error('Missing first contact pose');
  expect(first.motes.filter(Boolean).length).toBeGreaterThan(0);
  expect(first.bursts).toHaveLength(1);
  expect(first.waves[0]?.[3]).toBeGreaterThan(0);
  for (const pose of report.poses.flat()) expect(pose).toEqual(first);
  expect(report.enabled).toBe(1);
  expect(report.disabled).toBe(0);
  expect(report.reset).toEqual({ motes: 0, lens: false });
  expect(errors).toEqual([]);
});

test('ability vortex renders its charge and release, respects reduced motion and survives graphics recovery', async ({
  page,
}) => {
  const { errors, stage } = await openImpacts(page);
  const report = await stage.evaluate(async ({ r, createGame, read }) => {
    const crashPath = '/lib/game/crash.ts';
    const { CrashWorld }: typeof import('../../lib/game/crash') = await import(
      crashPath
    );
    const state = createGame();
    Object.assign(state, {
      phase: 'landing',
      reactive: true,
      x: 2800,
      impactX: 2800,
      vx: 250,
      vy: 500,
      ability: 'blackhole',
    });
    const crash = new CrashWorld(state);
    state.wreck = crash.snapshot();
    state.wreck.abilityReady = false;
    const fx = r.impactEffects;
    const lens = fx.lens.filter;
    const sample = () => {
      r.draw(state, 0, state.time);
      return read().portal;
    };
    const stages = [];
    for (const age of [0.15, 0.7, 1.12]) {
      state.wreck.abilityAge = age;
      state.time = state.sceneTime = age;
      r.reset();
      const live = sample();
      if (!live || !lens.enabled) throw new Error('Ability shader not active');
      stages.push({ age, live, paused: sample() });
    }
    r.reduced = true;
    const reduced = sample();
    const dimmed = !lens.enabled;
    r.reduced = false;
    fx.density = 0.55;
    const budget = sample();
    const economical = !lens.enabled;
    fx.density = 1;
    const before = sample();
    r.restoreGraphics();
    const after = sample();
    const restored = r.scene.filters?.[0] === lens && lens.enabled;
    state.wreck.abilityAge = 1.31;
    state.time = state.sceneTime = 1.31;
    const expired = sample() === null && !lens.enabled;
    crash.dispose();
    return {
      stages,
      reduced,
      dimmed,
      budget,
      economical,
      before,
      after,
      restored,
      expired,
    };
  });
  await stage.dispose();
  for (const { age, live, paused } of report.stages) {
    expect(live.age).toBe(age);
    expect(live.spin).toBe(age);
    expect(live.opacity).toBeGreaterThan(0);
    expect(paused).toEqual(live);
  }
  expect(report.dimmed).toBe(true);
  expect(report.reduced).toMatchObject({ age: 0.5, spin: 0 });
  expect(report.economical).toBe(true);
  expect(report.budget).toEqual(report.before);
  expect(report.restored).toBe(true);
  expect(report.after).toEqual(report.before);
  expect(report.expired).toBe(true);
  expect(errors).toEqual([]);
});

test('a replay cut opens with the same living particles and pressure wave without restarting them', async ({
  page,
}) => {
  const { errors, stage } = await openImpacts(page);
  const proof = await stage.evaluate(async ({ r, createGame, read }) => {
    const replayPath = '/lib/game/replay.ts';
    const { replayLeadIn } = await import(replayPath);
    const state = createGame();
    Object.assign(state, {
      phase: 'flight',
      x: 2210,
      y: -150,
      vx: 430,
      vy: 0,
      time: 10.7,
      sceneTime: 8.7,
    });
    const frames = [{ ...state, time: 10, sceneTime: 8 }, state];
    const events = [
      {
        id: 'cut-impact',
        kind: 'land' as const,
        x: 2210,
        y: -60,
        time: 10.4,
        sceneTime: 8.4,
      },
      {
        id: 'cut-flap',
        kind: 'flap' as const,
        x: 2210,
        y: -130,
        time: 10.5,
        sceneTime: 8.5,
      },
    ];
    r.reset();
    for (const event of events) r.event(event);
    r.draw(state, 0, state.time);
    const live = read();
    r.reset();
    for (const event of replayLeadIn(events, frames, state.time))
      r.event(event);
    r.draw(state, 0, state.time);
    const cut = read();
    r.reset();
    r.draw(state, 0, state.time);
    const missing = read();
    return { live, cut, missing };
  });
  await stage.dispose();
  expect(proof.live.motes.filter(Boolean).length).toBeGreaterThan(0);
  expect(proof.live.waves[0]?.[3]).toBeGreaterThan(0);
  expect(proof.live.bursts).toHaveLength(1);
  expect(proof.cut).toEqual(proof.live);
  expect(proof.missing).toEqual({
    motes: [],
    waves: [],
    bursts: [],
    portal: null,
  });
  expect(errors).toEqual([]);
});
