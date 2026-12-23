import { test, expect, openArena } from './fixtures';
import { WORLDS, type WorldId } from '../../lib/game/content';

test.use({ preload: false });

test('a cold title fetches no score, the first 18 courses need no studio takes, and six later courses share one set', async ({
  page,
}) => {
  const reads: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/\/audio\/(score\.ts|house\/|charts\.ts|orchestra\/)/.test(path))
      reads.push(path);
  });
  const errors = await openArena(page);
  expect(reads).toEqual([]);
  const render = await page.evaluateHandle(async () => {
    const source = '/lib/game/audio/arrangement.ts';
    const { Arrangement }: typeof import('../../lib/game/audio/arrangement') =
      await import(source);
    const context = new OfflineAudioContext(1, 16000, 16000);
    return async (worlds: WorldId[]) => {
      const lengths = [];
      for (const world of worlds) {
        const set = new Arrangement(context, world);
        await set.pending;
        if (!set.score) throw Error('No score for ' + world);
        const { band, hook, crowd, failure } = set.score;
        const channels = [band, hook, crowd, failure];
        for (const piece of channels)
          if (
            !piece.getChannelData(0).some((sample) => Math.abs(sample) > 0.05)
          )
            throw Error('Empty channel for ' + world);
        lengths.push(channels.map((piece) => piece.length));
        set.cancel();
      }
      return lengths;
    };
  });
  const run = (ids: WorldId[]) =>
    render.evaluate((mix, selected) => mix(selected), ids);
  const active = WORLDS.map(({ id }) => id);
  const native = [198400, 198400, 198400, 33920];
  expect(await run(active.slice(0, 18))).toEqual(Array(18).fill(native));
  expect(reads).toHaveLength(2);
  expect(new Set(reads.map((path) => path.split('/').pop()))).toEqual(
    new Set(['songbook.ts', 'notation.ts']),
  );
  expect(await run(active.slice(18))).toEqual(Array(6).fill(native));
  expect(reads.filter((path) => path.endsWith('/audio/score.ts'))).toHaveLength(
    1,
  );
  expect(reads.filter((path) => path.endsWith('/soloists.json'))).toHaveLength(
    1,
  );
  expect(
    reads.filter((path) => path.endsWith('/percussion.json')),
  ).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('a failed lazy score download leaves the bundled standby available without allocating an empty native bank', async ({
  page,
}) => {
  await page.route('**/audio/score.ts*', (route) => route.abort());
  const errors = await openArena(page);
  const result = await page.evaluate(async () => {
    const source = '/lib/game/audio/arrangement.ts';
    const { Arrangement }: typeof import('../../lib/game/audio/arrangement') =
      await import(source);
    const context = new OfflineAudioContext(1, 16000, 16000);
    const set = new Arrangement(context, 'morgue');
    await set.pending;
    return !!set.score;
  });
  expect(result).toBe(false);
  expect(errors).toEqual([]);
});

test('Back releases a stalled score, a timed-out course can use its standby, and a late module only warms a fresh course', async ({
  page,
}) => {
  await page.clock.install();
  const errors = await openArena(page);
  const score = '**/audio/score.ts*';
  let resume!: () => void;
  const hold = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route(score, async (route) => {
    await hold;
    await route.continue();
  });
  const read = page.waitForRequest(score);
  const bank = await page.evaluateHandle(async () => {
    const source = '/lib/game/audio/arrangement.ts';
    const { Arrangement }: typeof import('../../lib/game/audio/arrangement') =
      await import(source);
    const context = new OfflineAudioContext(1, 16000, 16000);
    return {
      back: new Arrangement(context, 'morgue'),
      waiting: new Arrangement(context, 'aviary'),
      retry: () => new Arrangement(context, 'noon'),
    };
  });
  try {
    await read;
    await bank.evaluate(async ({ back }) => {
      back.cancel();
      await back.pending;
    });
    await page.clock.fastForward(20_001);
    await bank.evaluate(({ waiting }) => waiting.pending);
  } finally {
    resume();
  }
  const played = await bank.evaluate(async ({ back, waiting, retry }) => {
    const latest = retry();
    await latest.pending;
    return [!!back.score, !!waiting.score, !!latest.score];
  });
  expect(played).toEqual([false, false, true]);
  expect(errors).toEqual([]);
});
