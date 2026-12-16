import { test, expect, openArena } from './fixtures';
import { streamFrames } from './proof';
import type { GameState } from '../../lib/game/simulation';
import type { CarnageEffects } from '../../lib/game/effects/slapstick/carnage-effects';

test('six boss cartoons have staged births, rooted props and recorded-clock playback', async ({
  page,
}, info) => {
  const errors = await openArena(page);
  await streamFrames(page, info, 'boss');
  const proof = await page.evaluate(async () => {
    const simPath = '/lib/game/simulation.ts',
      geometryPath = '/lib/game/art/geometry.ts',
      mechanismPath = '/lib/game/catalogue/machinery.ts';
    const { createGame } = await import(simPath);
    const { fitArt } = await import(geometryPath);
    const { bossPose } = await import(mechanismPath);
    const c = window.__hoof;
    c.setExporting(true);
    const r = c.renderer;
    const effects = (r as unknown as { carnageEffects: CarnageEffects })
      .carnageEffects;
    const parts = {
      farm: 'baler',
      candy: 'jaws',
      carnival: 'piano',
      office: 'officeGoose',
      moon: 'ufo',
      afterlife: 'reaper',
    } as const;
    const image = () => r.canvas.toDataURL('image/webp', 0.9);
    let freeze = true,
      replay = true,
      immutable = true,
      bounded = true;
    const births: { world: string; time: number; count: number }[] = [];
    const inkBounds: number[] = [];
    const freezeFailures: string[] = [];
    for (const [world, part] of Object.entries(parts)) {
      await r.loadWorld(world as GameState['world']);
      const shape = { part, ...fitArt(part, 190, 180) };
      const initial = bossPose(world, 2, shape);
      const s = createGame() as GameState;
      Object.assign(s, {
        phase: 'landing',
        world,
        x: 3300,
        impactX: 2900,
        reactive: true,
        boss: true,
      });
      s.wreck = {
        bodies: [
          {
            id: 1,
            part: 'skeletal-torso',
            x: 3275,
            y: -42,
            w: 108,
            h: 75,
            angle: -0.1,
            tint: 0xffffff,
            alpha: 1,
            boss: false,
            injury: 2,
          },
          {
            id: 2,
            ...shape,
            x: 2900 + initial.x,
            y: initial.y,
            angle: 0,
            tint: 0xffffff,
            alpha: 1,
            boss: true,
          },
        ],
        focusId: 1,
        focusX: 3275,
        focusY: -42,
        time: 2,
        kicks: 0,
        abilityReady: false,
        abilityAge: 20,
        havoc: 600,
        bossHits: 9,
        caption: '',
        flash: 0,
        synergy: '',
        carnage: {
          attachments: [],
          cues: [
            {
              id: `${world}-boss`,
              kind: 'boss',
              at: 2,
              x: 2900 + initial.x,
              y: initial.y,
              seed: 31,
              power: 2,
              world: world as GameState['world'],
              bodyId: 2,
            },
          ],
        },
      };
      for (const age of [0.1, 0.36, 0.76, 1.1, 2.55, 3.9, 4.65, 5.5]) {
        const at = bossPose(world, 2 + age, shape);
        const b = s.wreck.bodies[1];
        b.x = 2900 + at.x;
        b.y = at.y;
        s.time = s.sceneTime = s.wreck.time = 2 + age;
        r.reset();
        const before = JSON.stringify(s);
        r.draw(s, 0, s.time);
        const matches = window.__freezeFrame();
        const live = ![0.36, 0.76].includes(age) ? image() : undefined;
        const actors = effects.front.getChildByLabel(
          'carnage-sprite-pool',
          true,
        );
        if (!actors)
          throw new Error('Missing cast in front of the legacy stage');
        const count = actors.children.filter(
          (p) =>
            p.visible &&
            p.alpha > 0.001 &&
            (world === 'farm'
              ? p.label.startsWith('boss-farm-package')
              : p.label === 'boss-show-ghost-head'),
        ).length;
        if (['farm', 'afterlife'].includes(world) && age < 1.2)
          births.push({ world, time: age, count });
        r.draw(s, 0.3, s.time);
        const frozen = matches();
        if (!frozen) {
          freezeFailures.push(`${world}-${age}`);
          await window.__attachFrame(`${world}-${age}-second`, image());
        }
        freeze &&= frozen;
        r.reset();
        r.draw({ ...s, time: 80, sceneTime: s.time }, 0, 80);
        replay &&= matches();
        if (live) await window.__attachFrame(`${world}-${age}`, live);
        immutable &&= JSON.stringify(s) === before;
        bounded &&= effects.stats().visibleSprites <= 192;
        const ink = effects.front.getChildByLabel(
          'animated-mouths-and-machinery',
          true,
        );
        if (!ink) throw new Error('Missing front-stage ink');
        const bounds = ink.getLocalBounds();
        if (bounds.width)
          inkBounds.push(Math.abs(bounds.x - s.wreck.bodies[1].x));
      }
      const b = s.wreck.bodies[1];
      b.angle = Math.PI * 0.6;
      s.time = s.sceneTime = s.wreck.time = 5.9;
      r.reset();
      r.draw(s, 0, s.time);
      await window.__attachFrame(`${world}-rotated`, image());
      r.gentle = r.reduced = true;
      r.reset();
      r.draw(s, 0, s.time);
      await window.__attachFrame(`${world}-gentle-reduced`, image());
      r.gentle = r.reduced = false;
    }
    r.reset();
    const reset = effects.stats().visibleSprites === 0;
    c.dispose();
    return {
      freeze,
      replay,
      immutable,
      bounded,
      reset,
      births,
      inkBounds,
      freezeFailures,
    };
  });
  expect(proof.freeze, proof.freezeFailures.join(', ')).toBe(true);
  expect(proof.replay).toBe(true);
  expect(proof.immutable).toBe(true);
  expect(proof.bounded).toBe(true);
  expect(proof.reset).toBe(true);
  for (const b of proof.births)
    expect(b.count).toBe(
      Math.min(4, Math.floor(b.time / (b.world === 'farm' ? 0.25 : 0.35)) + 1),
    );
  expect(Math.max(...proof.inkBounds)).toBeLessThan(900);
  expect(errors).toEqual([]);
});
