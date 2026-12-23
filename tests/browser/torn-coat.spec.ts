import { test, expect } from './fixtures';
import { openFrozenScene } from './scene-fixture';

test('a torn coat spans the whole tumble, travels with the jaw and vanishes under the boot', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('butchery.webp')) requests.push(r.url());
  });
  const errors = await openFrozenScene(page);
  expect(requests).toHaveLength(0);
  const proof = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const castingPath = '/lib/game/acts/casting.ts',
      landing = '/tests/support/landing.ts';
    const { casting }: typeof import('../../lib/game/acts/casting') =
      await import(castingPath);
    const { rollingDrop }: typeof import('../support/landing') = await import(
      landing
    );
    const { state: s, wreck, step } = await rollingDrop();
    const bill = casting(s.seed, 0, 11);
    s.bill = bill;
    s.outfit = { ponyId: 'pistachio', hat: 'crown' };
    const marks = new Set<string>();
    function sample(frame: ReturnType<typeof wreck.snapshot>) {
      s.wreck = frame;
      s.time = s.phaseTime = s.sceneTime = frame.time;
      r.draw(s, 0, s.time);
      const view = r.anatomy.view;
      const body = view?.getChildByLabel('torn-coat');
      const cast = view?.getChildByLabel('organ-escape');
      if (frame.show?.stomp?.strike) {
        if (view?.visible) throw Error('hoof left the coat visible');
        marks.add('strike');
        return;
      }
      if (!frame.tumble || !view?.visible || !body)
        throw Error('missing torso');
      const box = body.getBounds();
      if (
        !Number.isFinite(box.width) ||
        box.width < 15 ||
        box.maxX < 0 ||
        box.minX > r.w
      )
        throw Error('off stage at ' + frame.time);
      const shanks = body.children.filter(
        (limb) => limb.label?.includes('Leg') && limb.visible,
      );
      if (shanks.length !== 4) throw Error('missing legs');
      marks.add('tier' + frame.tumble.tear.level);
      if (cast?.visible) marks.add('guest');
    }
    try {
      await r.prepareHat(s.outfit.hat);
      await r.prepareLevel(
        s.world,
        s.outfit.ponyId,
        undefined,
        s.ability,
        undefined,
        bill,
        s.equipment,
      );
      let first: ReturnType<typeof wreck.snapshot> | undefined;
      for (let i = 0; i < 2600; i++) {
        // Keep the wreck playing through the third injury and then let
        // it settle. A hands-off landing can now run out of road early.
        if (i === 143 || i === 340) wreck.action('primary');
        if (i === 205 || i === 408) wreck.action('secondary');
        wreck.step(step);
        wreck.drain();
        if (i % 7 !== 0) continue;
        const frame = wreck.snapshot();
        if (frame.show?.stomp?.strike) {
          sample(frame);
          break;
        }
        if (!frame.tumble) continue;
        first ??= frame;
        sample(frame);
      }
      if (!first) throw Error('no rewind target');
      r.reset();
      sample(first);
      const coat = r.anatomy.view?.getChildByLabel('torn-coat');
      const layers = coat?.children.filter(
        (node) => node.label === 'tumble-flank' && node.visible,
      );
      return { marks: Array.from(marks), layers: layers?.length };
    } finally {
      wreck.dispose();
    }
  });
  expect(proof.marks).toEqual(
    expect.arrayContaining(['tier1', 'tier2', 'tier3', 'guest', 'strike']),
  );
  expect(proof.layers).toBe(1);
  expect(requests).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('a missing wound sheet leaves an articulated pony, retries on the next preparation and obeys Gentle and Reduced Motion', async ({
  page,
}) => {
  const errors = await openFrozenScene(page);
  const results = await page.evaluate(async () => {
    const r = window.__hoof.renderer;
    const landing = '/tests/support/landing.ts';
    const { rollingDrop }: typeof import('../support/landing') = await import(
      landing
    );
    const { state: s, wreck, step } = await rollingDrop();
    const load = r.artwork.load.bind(r.artwork);
    let requests = 0;
    r.artwork.load = async (path) => {
      if (path.includes('butchery.webp') && ++requests === 1)
        throw Error('offline decoration');
      return load(path);
    };
    const path = '/arcade/butchery.webp';
    function pose() {
      r.draw(s, 0, s.time);
      const view = r.anatomy.view;
      if (!view?.visible) throw Error('no fallback pony');
      const guest = view.getChildByLabel('organ-escape');
      const legs = view
        .getChildByLabel('torn-coat')
        ?.children.filter((n) => n.visible && n.label.includes('Leg')).length;
      return {
        requests,
        warning: r.special.standIns.waiting.has(path),
        visible: guest?.visible,
        legs,
      };
    }
    try {
      r.gentle = true;
      await r.prepareLevel(s.world, 'buttercup', undefined, s.ability);
      await r.anatomy.prepare(r, 'buttercup');
      for (let i = 0; i < 480; i++) {
        wreck.step(step);
        const shot = wreck.snapshot();
        if (
          shot.tumble?.tear.emerged &&
          shot.time - shot.tumble.tear.emerged > 0.36
        ) {
          s.wreck = shot;
          break;
        }
      }
      if (!s.wreck) throw Error('missing reaction time');
      s.time = s.phaseTime = s.sceneTime = s.wreck.time;
      const gentle = pose();
      r.gentle = false;
      await r.anatomy.prepare(r, 'buttercup');
      const unavailable = pose();
      const retryLater = pose();
      await r.anatomy.prepare(r, 'buttercup');
      const available = pose();
      r.reduced = true;
      const reduced = pose();
      r.reduced = false;
      r.gentle = true;
      const toggled = pose();
      return { gentle, unavailable, retryLater, available, reduced, toggled };
    } finally {
      r.artwork.load = load;
      wreck.dispose();
    }
  });
  expect(results.gentle).toEqual({
    requests: 0,
    warning: false,
    visible: false,
    legs: 4,
  });
  expect(results.unavailable).toEqual({
    requests: 1,
    warning: true,
    visible: false,
    legs: 4,
  });
  expect(results.retryLater).toEqual(results.unavailable);
  expect(results.available).toEqual({
    requests: 2,
    warning: false,
    visible: true,
    legs: 4,
  });
  expect(results.reduced).toEqual({ ...results.available, visible: false });
  expect(results.toggled).toEqual(results.reduced);
  expect(errors).toEqual([]);
});
