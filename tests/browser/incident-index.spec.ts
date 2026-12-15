import { expect, test, type Page } from './fixtures';

test.use({ preload: false });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__hoof?.ready);
});

async function legacyArchive(page: Page, version: 1 | 2) {
  await page.evaluate(async (version) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('hoof-incidents-v2', version);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('incidents', {
          keyPath: 'id',
        });
        if (version === 2) store.createIndex('created', 'created');
        // Each timestamp tie has a different alphabetical ordering by name.
        const rows = [
          ['quiet', 'Late arrival', 4, 44.25, 42],
          ['zebra', 'A missed connection', 7, 11.75, 16],
          ['aardvark', 'Zzz', 7, 0, 0],
          ['oldest', 'No receipts', 0, 2.5, 6],
          ['last', 'Café ☄︎', 9, 175.5, 1000],
        ];
        if (version === 2) rows.push(['past', 'Retired fixture', -1, 50, 2]);
        for (const [id, name, created, distance, havoc] of rows)
          store.put({
            id,
            name,
            created,
            distance,
            havoc,
            recording: {
              contentVersion: 4,
              frames: [
                { time: 1.75, distance },
                { time: 2.75, distance },
              ],
              events: [{ kind: 'flap', time: 2.25 }],
              appearance: { hat: 'disco', gentle: true, reduced: false },
              duration: 1,
            },
          });
      };
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }, version);
}

async function inspectShelf(page: Page) {
  return page.evaluate(async () => {
    const path = '/lib/game/sharing.ts';
    const shelf: typeof import('../../lib/game/sharing') = await import(path);
    const reads: string[] = [];
    const reset: (() => void)[] = [];
    // Count requests that can transfer a recording to JavaScript. A key
    // cursor may read every displayed field, with no access to row values.
    for (const owner of [IDBObjectStore.prototype, IDBIndex.prototype]) {
      for (const name of ['get', 'getAll', 'getAllRecords', 'openCursor']) {
        const native = Object.getOwnPropertyDescriptor(owner, name);
        if (!native || typeof native.value !== 'function') continue;
        Object.defineProperty(owner, name, {
          ...native,
          value(this: IDBObjectStore | IDBIndex, ...args: unknown[]) {
            reads.push(this.name + '.' + name + '(' + String(args[0]) + ')');
            return Reflect.apply(native.value, this, args);
          },
        });
        reset.push(() => Object.defineProperty(owner, name, native));
      }
    }
    try {
      const cards = await shelf.listIncidentCards();
      const onOpen = reads.slice();
      const selected = await shelf.loadIncident('zebra');
      const onSelect = reads.slice();
      const missing = await shelf.loadIncident('past');
      const after = await shelf.listIncidentCards();
      const info = await new Promise<{ version: number; entries: number }>(
        (resolve, reject) => {
          const request = indexedDB.open('hoof-incidents-v2');
          request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction('incidents');
            const count = tx.objectStore('incidents').count();
            tx.onabort = () => reject(tx.error);
            tx.oncomplete = () =>
              resolve({ version: db.version, entries: count.result });
            db.close();
          };
          request.onerror = () => reject(request.error);
        },
      );
      return { cards, selected, missing, after, onOpen, onSelect, reads, info };
    } finally {
      for (const restore of reset) restore();
    }
  });
}

test('v1 and v2 shelves migrate without hydrating replays and only deserialize the chosen old film', async ({
  page,
}) => {
  for (const version of [1, 2] as const) {
    await legacyArchive(page, version);
    const result = await inspectShelf(page);
    expect(result.info).toEqual({ version: 3, entries: 5 });
    expect(result.cards).toEqual([
      { id: 'last', name: 'Café ☄︎', created: 9, distance: 175.5, havoc: 1000 },
      {
        id: 'zebra',
        name: 'A missed connection',
        created: 7,
        distance: 11.75,
        havoc: 16,
      },
      { id: 'aardvark', name: 'Zzz', created: 7, distance: 0, havoc: 0 },
      {
        id: 'quiet',
        name: 'Late arrival',
        created: 4,
        distance: 44.25,
        havoc: 42,
      },
      {
        id: 'oldest',
        name: 'No receipts',
        created: 0,
        distance: 2.5,
        havoc: 6,
      },
    ]);
    expect(result.after).toEqual(result.cards);
    expect(result.onOpen).toEqual([]);
    expect(result.onSelect).toEqual(['incidents.get(zebra)']);
    expect(result.reads).toEqual([
      'incidents.get(zebra)',
      'incidents.get(past)',
    ]);
    expect(result.selected).toEqual({
      ...result.cards[1],
      recording: {
        contentVersion: 4,
        duration: 1,
        frames: [
          { time: 1.75, distance: 11.75 },
          { time: 2.75, distance: 11.75 },
        ],
        events: [{ kind: 'flap', time: 2.25 }],
        appearance: { hat: 'disco', gentle: true, reduced: false },
      },
    });
    expect([result.selected?.id, result.missing]).toEqual(['zebra', undefined]);
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const drop = indexedDB.deleteDatabase('hoof-incidents-v2');
          drop.onsuccess = () => resolve();
          drop.onerror = () => reject(drop.error);
          drop.onblocked = () => reject(new Error('A reader is still open'));
        }),
    );
  }
});

test('concurrent finishes prune by actual time and a replacement updates its one card and its film atomically', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const path = '/lib/game/sharing.ts';
    const {
      saveIncident,
      listIncidentCards,
      loadIncident,
      listIncidents,
    }: typeof import('../../lib/game/sharing') = await import(path);
    function save(id: string, created: number) {
      const frame = { ...window.__hoof.state, time: 1, distance: created };
      return saveIncident({
        id,
        name: 'Finish ' + created,
        created,
        distance: created,
        havoc: 50 + created,
        recording: { frames: [frame], events: [], duration: 0 },
      });
    }
    const commits = await Promise.all([
      save('third', 3),
      save('first', 1),
      save('later', 7),
      save('brief', 2),
      save('newest', 9),
      save('extra', 0),
      save('second', 6),
      save('middle', 4),
    ]);
    const first = await listIncidentCards();
    const update = await save('third', 10);
    const revised = await listIncidentCards();
    const replacement = await loadIncident('third');
    const old = await loadIncident('brief');
    const legacy = await listIncidents();
    return {
      commits,
      update,
      first: first.map((c) => c.id),
      revised: revised.map((c) => c.id),
      newest: revised[0],
      distance: replacement?.recording.frames[0]?.distance,
      legacy: legacy.map((c) => c.id),
      old,
    };
  });
  expect(result.commits).toHaveLength(8);
  expect(result.commits.every((ok) => ok === true)).toBe(true);
  expect(result.first).toEqual([
    'newest',
    'later',
    'second',
    'middle',
    'third',
  ]);
  expect(result.update).toBe(true);
  expect(result.revised).toEqual([
    'third',
    'newest',
    'later',
    'second',
    'middle',
  ]);
  expect(result.newest).toEqual({
    id: 'third',
    name: 'Finish 10',
    created: 10,
    distance: 10,
    havoc: 60,
  });
  expect(result.legacy).toEqual(result.revised);
  expect([result.distance, result.old]).toEqual([10, undefined]);
});

test('aborting a successful request before commit never reports a save or hands out the interrupted movie', async ({
  page,
}) => {
  await legacyArchive(page, 2);
  const result = await page.evaluate(async () => {
    const path = '/lib/game/sharing.ts';
    const shelf: typeof import('../../lib/game/sharing') = await import(path);
    const before = await shelf.listIncidentCards();
    const picked = await shelf.loadIncident('last');
    if (!picked) throw new Error('Missing original incident');
    const pending = { ...picked, id: 'aborted', created: 100 };
    const owner = IDBObjectStore.prototype;
    const put = Reflect.get(owner, 'put');
    const get = Reflect.get(owner, 'get');
    try {
      owner.put = function (value, ...args) {
        const request = Reflect.apply(put, this, [value, ...args]);
        request.addEventListener('success', () => this.transaction.abort(), {
          once: true,
        });
        return request;
      };
      owner.get = function (key) {
        const request = Reflect.apply(get, this, [key]);
        request.addEventListener('success', () => this.transaction.abort(), {
          once: true,
        });
        return request;
      };
      const wrote = await shelf.saveIncident(pending);
      const read = await shelf.loadIncident('last').then(
        () => 'resolved',
        () => 'rejected',
      );
      return { wrote, read, before, after: await shelf.listIncidentCards() };
    } finally {
      owner.get = get;
      owner.put = put;
    }
  });
  expect(result.wrote).toBe(false);
  expect(result.read).toBe('rejected');
  expect(result.before).toHaveLength(5);
  expect(result.after).toEqual(result.before);
});

test('an unindexable legacy incident reports damage instead of passing for an empty scrapbook', async ({
  page,
}) => {
  const report = await page.evaluate(async () => {
    const path = '/lib/game/sharing.ts';
    const shelf: typeof import('../../lib/game/sharing') = await import(path);
    const empty = await shelf.listIncidentCards();
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('hoof-incidents-v2');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('incidents', 'readwrite');
        tx.objectStore('incidents').put({
          id: 'incomplete',
          created: 18,
          distance: 100,
          havoc: 30,
          recording: { frames: [], duration: 0, events: [] },
        });
        tx.onabort = () => reject(tx.error);
        tx.oncomplete = () => resolve();
        req.result.close();
      };
    });
    const result = await Promise.allSettled([
      shelf.listIncidentCards(),
      shelf.loadIncident('incomplete'),
      shelf.loadIncident('unknown'),
    ]);
    return { empty, statuses: result.map((entry) => entry.status) };
  });
  expect(report).toEqual({
    empty: [],
    statuses: ['rejected', 'rejected', 'fulfilled'],
  });
});
