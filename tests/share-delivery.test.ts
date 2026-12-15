import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as delivery from '../lib/game/sharing/delivery';

const movie = new Blob(['rain'], { type: 'video/webm;codecs=vp9,opus' });
const challenge = {
  url: 'https://example.org/pony/?seed=84&target=0',
  score: 0,
};

function shareSheet(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sheet = Promise.withResolvers<void>();
  const offers: ShareData[] = [],
    downloads: string[] = [],
    copies: string[] = [];
  const platform = {
    navigator: {
      canShare: () => true,
      share: (data: ShareData) => {
        offers.push(data);
        return sheet.promise;
      },
      clipboard: {
        async writeText(text: string) {
          copies.push(text);
        },
      },
    },
    document: {
      createElement() {
        return {
          download: '',
          click() {
            downloads.push(this.download);
          },
          remove() {},
        };
      },
      body: { appendChild() {} },
    },
  };
  for (const [key, value] of Object.entries(platform)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  t.after(() => {
    t.mock.timers.tick(10_000);
  });
  return {
    sheet,
    offers,
    copies,
    downloads,
    clipboard: platform.navigator.clipboard,
  };
}

void test('a delayed phone share refusal cannot download an old movie after the player switches clips', async (t) => {
  const { sheet, offers, downloads } = shareSheet(t);
  const stale = new AbortController();
  const previous = delivery.shareFile(movie, 'old.webm', stale.signal);
  assert.equal(offers[0]?.files?.[0]?.name, 'old.webm');
  assert.equal(offers[0]?.files?.[0]?.type, 'video/webm');
  stale.abort();
  sheet.reject(new DOMException('Unavailable', 'NotAllowedError'));
  await previous;
  await delivery.shareFile(movie, 'retired.webm', stale.signal);
  await delivery.shareFile(movie, 'current.webm');
  assert.deepEqual(downloads, ['current.webm']);
  assert.equal(offers.length, 2);
});

void test('a dismissed native sheet never downloads the movie or copies a challenge', async (t) => {
  const { sheet, downloads, copies } = shareSheet(t);
  const signal = new AbortController().signal;
  const video = delivery.shareFile(movie, 'cancelled.webm', signal);
  sheet.reject(new DOMException('Dismissed', 'AbortError'));
  await video;
  assert.equal(await delivery.shareChallenge(challenge, signal), undefined);
  assert.deepEqual(downloads, []);
  assert.deepEqual(copies, []);
});

void test('only a current challenge recovers from a broken share sheet by copying its exact zero-score link', async (t) => {
  const { sheet, offers, copies, clipboard } = shareSheet(t);
  const old = new AbortController();
  const stale = delivery.shareChallenge(challenge, old.signal);
  old.abort();
  sheet.reject(new DOMException('Sharing unavailable', 'NotAllowedError'));
  assert.equal(await stale, undefined);
  assert.deepEqual(copies, []);
  const signal = new AbortController().signal;
  const notice = await delivery.shareChallenge(challenge, signal);
  assert.equal(offers[1]?.url, challenge.url);
  assert.match(offers[1]?.text ?? '', /0 points/);
  assert.deepEqual(copies, [challenge.url]);
  assert.match(notice ?? '', /link copied/i);
  clipboard.writeText = async () => {
    throw new DOMException('Clipboard disabled', 'SecurityError');
  };
  assert.equal(
    await delivery.shareChallenge(challenge, signal),
    'Copy this challenge: ' + challenge.url,
  );
});
