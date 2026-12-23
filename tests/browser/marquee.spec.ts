import { readFileSync } from 'node:fs';
import {
  AtlasAttachmentLoader,
  MixBlend,
  MixDirection,
  Physics,
  RegionAttachment,
  Skeleton,
  SkeletonJson,
  TextureAtlas,
  type Slot,
} from '@esotericsoftware/spine-core';
import { expect, openTitleAt, test, type Page } from './fixtures';

test.use({ preload: false, reducedMotion: 'no-preference' });

function reference(name = 'buttercup') {
  const art = 'assets/source-art/marquee/' + name;
  const atlas = new TextureAtlas(readFileSync(art + '.atlas', 'utf8'));
  const reader = new SkeletonJson(new AtlasAttachmentLoader(atlas));
  return new Skeleton(
    reader.readSkeletonData(readFileSync(art + '.json', 'utf8')),
  );
}

function inkBounds(slot: Slot): [number, number, number, number] {
  const region = slot.getAttachment();
  if (!(region instanceof RegionAttachment)) throw Error(slot.data.name);
  const corners = new Float32Array(8);
  region.computeWorldVertices(slot, corners, 0, 2);
  const x = corners.filter((_, i) => i % 2 === 0);
  const y = corners.filter((_, i) => i % 2 === 1);
  return [Math.min(...x), -Math.max(...y), Math.max(...x), -Math.min(...y)];
}

interface Cue {
  flight?: number;
  letterpress?: number;
  booped?: number;
}

function sample(skeleton: Skeleton, cue: Cue) {
  skeleton.setToSetupPose();
  for (const [name, time] of Object.entries(cue)) {
    const clip = skeleton.data.findAnimation(name);
    if (!clip) throw Error('Missing animation ' + name);
    clip.apply(
      skeleton,
      -1,
      time,
      false,
      [],
      1,
      MixBlend.replace,
      MixDirection.mixIn,
    );
  }
  skeleton.updateWorldTransform(Physics.none);
  return skeleton.slots.map((slot) => ({
    name: slot.data.name,
    alpha: slot.color.a,
    bounds: inkBounds(slot),
  }));
}

// Compare every projected corner envelope in stage pixels, including
// nested rotations, pupil travel, the closed-eye cel and the tap recoil.
async function compare(page: Page, skeleton: Skeleton, cue: Cue) {
  const { width, height } = skeleton.data;
  const slots = sample(skeleton, cue);
  const root = cue.letterpress === undefined ? '.boop' : '.wordmark';
  const drift = await page.locator(root).evaluate(
    (stage, pose) => {
      const sheet = stage.querySelector('img')?.currentSrc;
      const box = stage.getBoundingClientRect();
      for (const run of stage.getAnimations({ subtree: true })) {
        if (!(run instanceof CSSAnimation)) continue;
        // The stamp on the title kicks everything. Only the rig is measured.
        if (!run.animationName.startsWith('pony-')) {
          run.cancel();
          continue;
        }
        const tap = run.animationName.startsWith('pony-booped-');
        run.pause();
        run.currentTime =
          (tap
            ? (pose.cue.booped ?? 0)
            : (pose.cue.letterpress ?? pose.cue.flight ?? 0)) * 1000;
      }
      return pose.slots.map(({ name, bounds, alpha }) => {
        const part = stage.querySelector('.m-' + name);
        if (!part || !sheet) throw Error('Missing ' + name + ' or sheet');
        const ink = getComputedStyle(part);
        if (
          !ink.backgroundImage.includes(sheet) ||
          Number(ink.opacity) !== alpha
        )
          throw Error('Wrong attachment or visibility for ' + name);
        const b = part.getBoundingClientRect();
        const scaleX = pose.width / box.width;
        const scaleY = pose.height / box.height;
        const error = Math.max(
          Math.abs((b.left - box.left) * scaleX - bounds[0]),
          Math.abs((b.top - box.top) * scaleY - bounds[1]),
          Math.abs((b.right - box.left) * scaleX - bounds[2]),
          Math.abs((b.bottom - box.top) * scaleY - bounds[3]),
        );
        return { name, error };
      });
    },
    { width, height, slots, cue },
  );
  for (const { name, error } of drift) {
    const message = name + ' at ' + JSON.stringify(cue);
    // Spine approximates the authored Bezier with line segments while
    // the browser evaluates it continuously. Allow subpixel differences.
    expect(error, message).toBeLessThan(3);
  }
}

test('the native title rig matches the Spine pose in flight, blinking and on a boop', async ({
  page,
}) => {
  // Without its picture the seasonal hat stays off and the bare rig on show.
  await page.route('**/festive-head.*', (route) => route.abort());
  await openTitleAt(page, 390, 844);
  const rig = reference();
  const picture = page.locator('.boop picture:not(.m-dressed) img');
  await picture.evaluate((image) => {
    if (!(image instanceof HTMLImageElement)) throw Error('Missing painting');
    return image.decode();
  });
  await expect(page.locator('.boop i:not(.m-helmet, .m-santa)')).toHaveCount(
    13,
  );
  for (const flight of [0, 0.88, 1.33, 2.72, 3.05, 4.15])
    await compare(page, rig, { flight });
  await page.getByRole('button', { name: 'Boop Buttercup' }).click();
  await expect(page.locator('.sky-surprise')).toBeVisible();
  await compare(page, rig, { flight: 3.1, booped: 0.18 });
});

test(
  'all nine letters, both eyeballs and the glints match their Spine performance',
  { tag: '@controls' },
  async ({ page }) => {
    await openTitleAt(page, 390, 844);
    const logo = page.getByRole('heading', { name: 'Hoof & Yeet' });
    await expect(logo).toBeVisible();
    await logo.locator('img').evaluate(async (image) => {
      if (!(image instanceof HTMLImageElement))
        throw Error('Missing letterpress');
      await image.decode();
    });
    const rig = reference('wordmark');
    await expect(logo.locator('i')).toHaveCount(14);
    for (const letterpress of [
      0, 0.17, 0.49, 1.52, 1.88, 2.84, 3.15, 3.78, 4.72,
    ])
      await compare(page, rig, { letterpress });
    await page.getByRole('button', { name: 'Boop Buttercup' }).click();
    await compare(page, rig, { letterpress: 2.5, booped: 0.12 });
  },
);
