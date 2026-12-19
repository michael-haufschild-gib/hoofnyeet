import type { Page } from './fixtures';
import type { exportClip } from '../../lib/game/session/incident-output';
import type { Incident, IncidentCardSummary } from '../../lib/game/sharing';

interface PendingVideo {
  progress: (value: number) => void;
  signal: AbortSignal;
  finish: () => void;
  fail: () => void;
}

declare global {
  interface Window {
    __clipTest: {
      encode: typeof exportClip;
      jobs: PendingVideo[];
      job: (index: number) => PendingVideo;
      cards: (() => void)[];
      downloads: Blob[];
      revoked: string[];
      list: () => Promise<IncidentCardSummary[]>;
      load: (key: Incident['id']) => Promise<Incident | undefined>;
      hold?: Incident['id'];
      resume?: () => void;
      holdReads: boolean;
      reads: ((name: string) => void)[];
      finishRead: (index: number, name: string) => void;
    };
  }
}

// Hold the two asynchronous boundaries at the UI. The codec and IndexedDB
// have separate integration specs. In particular, MediaRecorder can deliver
// its final blob after the user has already closed or cancelled the export.
export async function holdClipJobs(page: Page) {
  await page.route(
    (url) =>
      url.pathname === '/lib/game/sharing.ts' &&
      !url.searchParams.has('original'),
    (route) =>
      route.fulfill({
        contentType: 'application/javascript',
        body: `
          export * from '/lib/game/sharing.ts?original';
          export const listIncidentCards = () => window.__clipTest.list();
          export const loadIncident = id => window.__clipTest.load(id);
          export const downloadBlob = (blob) => window.__clipTest.downloads.push(blob);
        `,
      }),
  );
  await page.route(
    (url) => url.pathname === '/lib/game/session/incident-output.ts',
    (route) =>
      route.fulfill({
        contentType: 'application/javascript',
        body: `
          export const exportClip = (...args) => window.__clipTest.encode(...args);
          export const incidentCard = (recording) => new Promise((resolve) => {
            const [frame] = recording.frames;
            if (!frame) throw new Error('Missing source frame for image');
            const {distance} = frame;
            window.__clipTest.cards.push(() => resolve(new Blob([String(distance)])));
          });
        `,
      }),
  );
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
  await page.evaluate(() => {
    const films = new Map<Incident['id'], Incident>();
    function incident(
      name: string,
      distance: number,
      duration: number,
    ): IncidentCardSummary {
      const frame = { ...window.__hoof.state, distance };
      const card = { id: name, name, created: distance, distance, havoc: 25 };
      films.set(name, {
        ...card,
        recording: {
          frames: [
            { ...frame, time: 0 },
            { ...frame, time: duration },
          ],
          duration,
          events: [],
        },
      });
      return card;
    }
    const revoked: string[] = [];
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = (url) => {
      revoked.push(url);
      revoke(url);
    };
    window.__clipTest = {
      jobs: [],
      job(index) {
        const job = this.jobs.at(index);
        if (!job) throw new Error('Missing video export ' + index);
        return job;
      },
      cards: [],
      downloads: [],
      revoked,
      holdReads: false,
      reads: [],
      finishRead(index, name) {
        const read = this.reads[index];
        if (!read) throw new Error('Missing scrapbook read ' + index);
        read(name);
      },
      list() {
        if (!this.holdReads)
          return Promise.resolve([
            incident('Duck landing', 123, 19),
            incident('Goose landing', 234, 6),
          ]);
        return new Promise((resolve) => {
          this.reads.push((name) => resolve([incident(name, 345, 15)]));
        });
      },
      load(key) {
        const film = films.get(key);
        if (key !== this.hold) return Promise.resolve(film);
        return new Promise((resolve) => {
          this.resume = () => resolve(film);
        });
      },
      encode(recording, { signal, progress, portrait, captions, duration }) {
        const [frame] = recording.frames;
        if (!frame) throw new Error('Missing source frame for video');
        const payload = JSON.stringify({
          distance: frame.distance,
          portrait,
          captions,
          duration,
        });
        return new Promise((resolve, reject) => {
          this.jobs.push({
            signal,
            progress,
            finish: () => resolve(new Blob([payload], { type: 'video/webm' })),
            fail: () => reject(new Error('Expired encoder failed')),
          });
        });
      },
    };
  });
}
