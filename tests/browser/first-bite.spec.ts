import { test, expect, type Page } from './fixtures';
import { openFrozenScene } from './scene-fixture';

function farm(page: Page, loading: 'stream' | 'complete') {
  return page.evaluateHandle(async (live) => {
    const sim = '/lib/game/simulation.ts';
    const castingPath = '/lib/game/acts/casting.ts';
    const crossing = '/lib/game/acts/crossing.ts';
    const {
      act,
      createGame,
      stepGame,
      jumpTarget,
      STEP,
    }: typeof import('../../lib/game/simulation') = await import(sim);
    const { casting }: typeof import('../../lib/game/acts/casting') =
      await import(castingPath);
    const { gout }: typeof import('../../lib/game/acts/crossing') =
      await import(crossing);
    const r = window.__hoof.renderer;
    const s = createGame();
    Object.assign(s, { phase: 'runup' });
    s.seed = 136;
    s.reactive = true;
    s.contentVersion = 11;
    s.bill = casting(s.seed, 0, 11);
    // On this sixteenth outcome the property exists but has no wound name.
    await r.prepareLevel(
      'farm',
      'buttercup',
      undefined,
      'spring',
      live ? new AbortController().signal : undefined,
      s.bill,
    );
    const balcony = r.deluge?.balcony;
    if (!balcony) throw Error('No preflight layers');
    return { s, r, stepGame, jumpTarget, act, gout, STEP, balcony };
  }, loading === 'stream');
}

test('Buttercup keeps a clean Spine coat until the airborne bite, including a rewind and a three-button takeoff', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const field = await farm(page, 'complete');
  const result = await field.evaluate(
    ({ s, r, stepGame, jumpTarget, act, gout, STEP, balcony }) => {
      const counts = { runup: 0, approach: 0, compression: 0, flight: 0 };
      const art = balcony.stock.art;
      const props = new Set<string>();
      const sample = (pose: typeof s) => {
        r.draw(pose, 0, pose.time);
        const rope = r.riot?.air.view.getChildByLabel('peristalsis');
        const attacker = balcony.lens.getChildByLabel('sweet-tooth');
        const air = r.riot?.air.view;
        const tangled = air?.visible && rope?.visible;
        if (
          air?.visible &&
          (pose.phase !== 'flight' || pose.phaseTime < gout.rise)
        ) {
          const puppets = air.getChildByLabel('loose-gear');
          for (const sprite of puppets?.children ?? []) {
            if (!sprite.visible || !('texture' in sprite)) continue;
            for (const key of [
              'littleShit',
              'soap',
              'brainRunner',
              'droplet',
              'madMolar',
            ])
              if (sprite.texture === art[key]) props.add(key);
          }
        }
        return {
          fresh: r.ponyParts.torso?.texture === r.ponyTexture('torso'),
          wound: r.ponyParts.torso?.texture === r.anatomy.opening(pose, r),
          bite: !!(balcony.lens.visible && attacker?.visible),
          trail: !!balcony.jet.view.visible,
          rope: !!tangled,
        };
      };
      let flight, contact;
      let clean = true,
        victims = false;
      for (let tick = 0; tick < 1740; tick++) {
        if (s.phase === 'runup') {
          if (s.phaseTime >= s.taps / 5) act(s, 'primary');
          const j = jumpTarget(s);
          if (j.ready && s.x >= j.center) act(s, 'secondary');
        } else if (tick % 13 === 0) {
          for (const action of ['primary', 'secondary', 'special'] as const)
            act(s, action);
        }
        stepGame(s, STEP);
        if (tick % 13 !== 0) continue;
        if (s.phase === 'landing') break;
        const pose = sample(s);
        if (s.phase === 'flight' && s.phaseTime > gout.rise) {
          if (s.phaseTime > gout.rise + 0.29) {
            contact = pose;
            break;
          }
          continue;
        }
        if (
          s.phase === 'runup' ||
          s.phase === 'approach' ||
          s.phase === 'compression' ||
          s.phase === 'flight'
        )
          counts[s.phase]++;
        clean = clean && pose.fresh && !pose.rope && !pose.trail && !pose.wound;
        if (s.phase === 'runup' && balcony.stage.view.children.length > 0)
          victims = true;
        if (s.phase === 'flight' && pose.bite) {
          flight = { ...s };
        }
      }
      if (!flight || !contact)
        throw Error('The test never witnessed the ambush');
      // Swing the same contacted pose through a full roll. The attacker
      // must follow the hip while the face stays out of its mouth.
      let clearance = Infinity;
      for (let i = 0; i < 16; i++) {
        const flipProgress = i / 16;
        sample({
          ...flight,
          phaseTime: gout.rise + 0.01,
          flipActive: i > 0,
          flipProgress,
          rotation: flipProgress * 2 * Math.PI,
        });
        const face = r.cast.lastShot?.face;
        const b = balcony.lens.getChildByLabel('sweet-tooth')?.getBounds();
        if (!face || !b) throw Error('Lost the bite or the head during a spin');
        const dx =
          (b.left + b.right - face.left - face.right) /
          (b.width + face.right - face.left);
        const dy =
          (b.top + b.bottom - face.top - face.bottom) /
          (b.height + face.bottom - face.top);
        clearance = Math.min(clearance, Math.hypot(dx, dy));
      }
      const again = sample(flight);
      r.reduced = true;
      const reduced = sample(s);
      r.reduced = false;
      r.gentle = true;
      const gentle = sample(s);
      return {
        counts,
        clearance,
        props: [...props].sort(),
        classic: !!s.bill && s.bill.wipeout === undefined,
        ready: !!art['rattle-2'],
        victims,
        clean,
        again,
        contact,
        reduced,
        gentle,
      };
    },
  );
  await field.dispose();
  expect(errors).toEqual([]);
  expect(result.clean).toBe(true);
  expect(result.clearance).toBeGreaterThan(0.68);
  expect(result.props).toEqual(['littleShit', 'madMolar', 'soap']);
  for (const frames of Object.values(result.counts))
    expect(frames).toBeGreaterThan(0);
  expect(result).toMatchObject({
    classic: true,
    ready: true,
    victims: true,
    again: { fresh: true, wound: false, bite: true, trail: false, rope: false },
    contact: { fresh: false, wound: true, bite: true, trail: true, rope: true },
    reduced: { fresh: true, bite: false, trail: false, rope: false },
    gentle: { fresh: true, bite: false, trail: false, rope: false },
  });
});

test('a slow jaw sheet cannot stall a launch or change the attacker during its bite', async ({
  page,
}) => {
  const delivery = Promise.withResolvers<void>();
  await page.route('**/arcade/giggle-guts.{avif,webp}', async (route) => {
    await delivery.promise;
    await route.continue();
  });
  const errors = await openFrozenScene(page);
  try {
    const field = await farm(page, 'stream');
    const take = await field.evaluateHandle(
      ({ s, r, stepGame, gout, balcony }) => {
        Object.assign(s, {
          phase: 'compression',
          speed: 320,
          phaseTime: 1,
          quality: 1,
        });
        for (
          let i = 0;
          i < 240 && (s.phase !== 'flight' || s.phaseTime < gout.rise - 0.16);
          i++
        )
          stepGame(s);
        if (s.phase !== 'flight') throw Error('Lost the launch');
        return (restart: boolean, at: number) => {
          if (restart)
            r.draw({ ...s, phase: 'runup', phaseTime: 0.2 }, 0, s.time);
          r.draw({ ...s, phaseTime: gout.rise + at }, 0, s.time);
          const art = balcony.stock.art;
          const props = balcony.lens.getChildByLabel('flying-sauces');
          const plates = props?.children.filter(
            (c) =>
              c.visible &&
              'texture' in c &&
              (c.texture === art.upperPlate || c.texture === art.lowerPlate),
          );
          return {
            ready: !!art['rattle-2'],
            plates: plates?.length,
            guest: balcony.lens.getChildByLabel('sweet-tooth')?.visible,
          };
        };
      },
    );
    expect(await take.evaluate((paint) => paint(false, -0.16))).toEqual({
      ready: false,
      plates: 2,
      guest: false,
    });
    delivery.resolve();
    await page.waitForFunction(
      () => !!window.__hoof.renderer.deluge?.balcony.stock.art['rattle-2'],
    );
    for (const t of [0, 0.18, -0.16])
      expect(await take.evaluate((paint, at) => paint(false, at), t)).toEqual({
        ready: true,
        plates: 2,
        guest: false,
      });
    expect(await take.evaluate((paint) => paint(true, 0))).toEqual({
      ready: true,
      plates: 0,
      guest: true,
    });
    await take.dispose();
    await field.dispose();
    expect(errors).toEqual([]);
  } finally {
    delivery.resolve();
  }
});
