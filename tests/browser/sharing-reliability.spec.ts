import { expect, test } from './fixtures';
import type { GameRenderer } from '../../lib/game/renderer';
import type { HorseAudio } from '../../lib/game/audio';
import type { Incident } from '../../lib/game/sharing';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
});

test('a blocked archive upgrade returns promptly, drops abandoned writes and can reopen after the other tab closes', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const path = '/lib/game/sharing.ts';
    const sharing: typeof import('../../lib/game/sharing') = await import(path);
    const name = 'hoof-incidents-v2';
    const blocker = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open(name, 1);
      open.onupgradeneeded = () =>
        open.result.createObjectStore('incidents', { keyPath: 'id' });
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const row: Incident = {
      id: 'blocked',
      created: 1,
      distance: 120,
      havoc: 100,
      name: 'Lost in transit',
      recording: { duration: 1, frames: [], events: [] },
    };
    const report = (request: Promise<unknown>) =>
      request.then(
        () => 'unexpected success',
        (error: unknown) =>
          error instanceof Error ? 'rejected' : 'missing diagnostic',
      );
    const blocked = await Promise.race([
      Promise.all([
        sharing.listIncidents(),
        sharing.saveIncident(row),
        report(sharing.listIncidentCards()),
        report(sharing.loadIncident(row.id)),
      ]),
      new Promise((resolve) => setTimeout(() => resolve('stuck'), 1500)),
    ]);
    blocker.close();
    // Wait for the browser to retire the abandoned upgrade before retrying.
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open(name);
      open.onsuccess = () => {
        open.result.close();
        resolve();
      };
      open.onerror = () => reject(open.error);
    });
    const saved = await sharing.saveIncident({ ...row, id: 'next' });
    const rows: Incident[] = await sharing.listIncidents();
    return { blocked, saved, ids: rows.map((r) => r.id) };
  });
  expect(result).toEqual({
    blocked: [[], false, 'rejected', 'rejected'],
    saved: true,
    ids: ['next'],
  });
});

test('native file sharing uses the original tap and plain MIME type, respects cancellation and recovers from a broken capability probe', async ({
  page,
}) => {
  const report = await page.evaluate(async () => {
    const path = '/lib/game/sharing.ts';
    const { shareFile } = await import(path);
    let tapping = false,
      failProbe = false;
    const offered: { type: string; tapping: boolean }[] = [];
    const downloads: { file: string; attached: boolean }[] = [];
    Object.defineProperty(navigator, 'canShare', {
      value: () => {
        if (failProbe)
          throw new DOMException('File sharing unavailable', 'NotAllowedError');
        return true;
      },
    });
    Object.defineProperty(navigator, 'share', {
      value: (data: ShareData) => {
        const file = data.files?.[0];
        if (!file) throw new Error('No video offered to the share sheet');
        offered.push({ tapping, type: file.type });
        return Promise.reject(new DOMException('User dismissed', 'AbortError'));
      },
    });
    HTMLAnchorElement.prototype.click = function () {
      downloads.push({ file: this.download, attached: this.isConnected });
    };
    const file = new Blob(['test'], {
      type: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    });
    tapping = true;
    const pending = shareFile(file, 'cancelled.mp4');
    tapping = false;
    await pending;
    failProbe = true;
    await shareFile(file, 'fallback.mp4');
    return { offered, downloads };
  });
  expect(report).toEqual({
    offered: [{ type: 'video/mp4', tapping: true }],
    downloads: [{ file: 'fallback.mp4', attached: true }],
  });
});

test('a returned challenge keeps the hosted game path and replaces the previous target with the new score', async ({
  page,
}) => {
  await page.evaluate(() => {
    const c = window.__hoof;
    c.startRun('quick');
    if (!c.run) throw new Error('Quick Play was not ready');
    c.run.status = 'won';
    c.run.seed = 567;
    c.run.score = 0;
    c.run.target = 1234;
    c.run.world = 'office';
    c.screen = 'results';
    c.state.phase = 'results';
    c.frames = [1, 4].map((time) => ({ ...c.state, time }));
    history.replaceState(null, '', '/arcade/pony/?target=1234&old=1#stale');
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        document.body.dataset.challenge = data.url;
      },
    });
    c.publish();
  });
  await page.getByRole('button', { name: /^share$/i }).click();
  await page.getByRole('button', { name: /challenge a friend/i }).click();
  const shared = new URL(
    await page.evaluate(() => document.body.dataset.challenge ?? ''),
  );
  expect(shared.pathname).toBe('/arcade/pony/');
  expect(shared.hash).toBe('');
  expect(shared.searchParams.has('old')).toBe(false);
  expect(shared.searchParams.get('seed')).toBe('567');
  expect(shared.searchParams.get('world')).toBe('office');
  expect(shared.searchParams.get('target')).toBe('0');

  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => {
    Object.defineProperties(navigator, {
      share: { value: undefined },
      clipboard: { value: undefined },
    });
  });
  await page.getByRole('button', { name: /challenge a friend/i }).click();
  const manual = page.getByRole('dialog').locator('.inline-notice');
  await expect(manual).toContainText(shared.href);
  expect(await manual.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
});

test('gesture unlock precedes lazy rendering, which can be cancelled both before and during its first load', async ({
  page,
}) => {
  const results = await page.evaluate(async () => {
    const path = '/lib/game/session/incident-output.ts';
    const sharing = await import(path);
    const c = window.__hoof;
    c.setExporting(true);
    const audio: HorseAudio = Object.getPrototypeOf(c.audio);
    const renderer: GameRenderer = Object.getPrototypeOf(c.renderer);
    const unlock = Reflect.get(audio, 'unlock');
    const load = Reflect.get(renderer, 'load');
    const dispose = Reflect.get(audio, 'dispose');
    const release = Reflect.get(renderer, 'dispose');
    const calls: boolean[] = [];
    let stopAtLoad: AbortController | undefined;
    let tapping = false,
      retired = 0,
      loaded = 0,
      released = 0;
    audio.unlock = function () {
      calls.push(tapping);
      return new Promise<void>(() => {});
    };
    renderer.load = () => {
      loaded++;
      stopAtLoad?.abort();
      return new Promise<void>(() => {});
    };
    audio.dispose = function () {
      retired++;
      Reflect.apply(dispose, this, []);
    };
    renderer.dispose = function () {
      released++;
      Reflect.apply(release, this, []);
    };
    const frames = [0, 4].map((time) => ({ ...c.state, time }));
    async function attempt(
      action: 'already cancelled' | 'cancel' | 'hide' | 'loading',
    ) {
      const abort = new AbortController();
      if (action === 'already cancelled') abort.abort();
      if (action === 'loading') stopAtLoad = abort;
      tapping = true;
      const pending: Promise<Blob> = sharing.exportClip(
        { frames, duration: 4, events: [] },
        {
          portrait: true,
          captions: true,
          signal: abort.signal,
          progress: () => {},
        },
      );
      tapping = false;
      if (action === 'cancel') abort.abort();
      if (action === 'hide') {
        Object.defineProperty(document, 'hidden', {
          configurable: true,
          value: true,
        });
        document.dispatchEvent(new Event('visibilitychange'));
      }
      return Promise.race([
        pending.then(
          () => 'unexpected video',
          (e: Error) => (e.name === 'AbortError' ? e.name : e.message),
        ),
        new Promise<string>((resolve) =>
          setTimeout(() => resolve('stuck'), 750),
        ),
      ]);
    }
    try {
      const first = await attempt('already cancelled');
      const second = await attempt('cancel');
      const third = await attempt('hide');
      Reflect.deleteProperty(document, 'hidden');
      const immediate = { loaded, released };
      const fourth = await attempt('loading');
      return {
        first,
        second,
        third,
        fourth,
        immediate,
        calls,
        retired,
        loaded,
        released,
      };
    } finally {
      Reflect.deleteProperty(document, 'hidden');
      renderer.load = load;
      renderer.dispose = release;
      audio.unlock = unlock;
      audio.dispose = dispose;
      c.setExporting(false);
    }
  });
  expect(results.first).toBe('AbortError');
  expect(results.second).toBe('AbortError');
  expect(results.third).toMatch(/visible/);
  expect(results.immediate).toEqual({ loaded: 0, released: 0 });
  expect(results.fourth).toBe('AbortError');
  expect(results.calls).toEqual([true, true, true]);
  expect(results.retired).toBe(3);
  expect(results.loaded).toBe(1);
  expect(results.released).toBe(1);
});

test('the exported stream carries live picture and sound, stays off the speakers and releases both tracks', async ({
  page,
}) => {
  const report = await page.evaluate(async () => {
    const path = '/lib/game/session/incident-output.ts';
    const { exportClip } = await import(path);
    const c = window.__hoof;
    c.setExporting(true);
    const prototype = AudioNode.prototype;
    const connect = Reflect.get(prototype, 'connect');
    const tracks: MediaStreamTrack[] = [];
    const started: string[] = [];
    let speakerConnections = 0;
    Object.defineProperty(prototype, 'connect', {
      configurable: true,
      value: function (
        this: AudioNode,
        node: AudioNode | AudioParam,
        ...ports: number[]
      ) {
        if (node instanceof AudioDestinationNode) speakerConnections++;
        return Reflect.apply(connect, this, [node, ...ports]);
      },
    });
    const start = Reflect.get(MediaRecorder.prototype, 'start');
    MediaRecorder.prototype.start = function (...options) {
      Reflect.apply(start, this, options);
      for (const track of this.stream.getTracks()) {
        started.push(`${track.kind}:${track.readyState}:${track.enabled}`);
        tracks.push(track);
      }
    };
    try {
      const frames = [0, 0.6].map((time) => ({
        ...c.state,
        time,
        phase: 'flight',
        x: 2200 + time * 100,
        y: -100,
      }));
      const blob: Blob = await exportClip(
        {
          frames,
          duration: 0.6,
          events: [{ kind: 'flap', time: 0.1, x: 2210, y: -100 }],
        },
        {
          portrait: false,
          captions: true,
          signal: new AbortController().signal,
          progress: () => {},
        },
      );
      return {
        size: blob.size,
        started: started.sort(),
        speakerConnections,
        ended: tracks.map((track) => track.readyState),
      };
    } finally {
      Object.defineProperty(prototype, 'connect', {
        configurable: true,
        value: connect,
      });
      MediaRecorder.prototype.start = start;
      c.setExporting(false);
    }
  });
  expect(report.started).toEqual(['audio:live:true', 'video:live:true']);
  expect(report.speakerConnections).toBe(0);
  expect(report.ended).toEqual(['ended', 'ended']);
  expect(report.size).toBeGreaterThan(1000);
});
