import type { Recording } from './session/model';
import { recordClip, type ClipOptions } from './sharing/clip';
import {
  INCIDENT_STORE,
  readIncidentFilms,
  readIncidentKeys,
  restoreIncident,
  storeIncident,
  upgradeIncidents,
  type Incident,
  type IncidentCardSummary,
} from './sharing/archive';

export type { Incident, IncidentCardSummary } from './sharing/archive';
export { downloadBlob, shareChallenge, shareFile } from './sharing/delivery';
export { incidentCard } from './sharing/scorecard';

/** Start during the tap. Capture uses the browser clock shared by animation frames. */
export function exportClip(recording: Recording, options: ClipOptions) {
  return recordClip(recording, options, () => performance.now());
}

// v2 in this storage name belongs to the installed game. Changing the name
// would strand all previous films in a different database.
const DB = 'hoof-incidents-v2';
const VERSION = 3;
const UNAVAILABLE = 'The incident archive is unavailable. Try again.';
const BLOCKED = 'Close the game in other tabs, then reopen your scrapbook.';

interface Opening {
  ready: Promise<IDBDatabase>;
  users: number;
}

let opening: Opening | undefined;

/** The browser may already be committing when a timeout arrives. Never
 * report success without the complete event or promise an unverified rollback.
 */
function rollback(tx: IDBTransaction | null, cause: unknown) {
  try {
    tx?.abort();
    return cause;
  } catch (error) {
    return new Error('The browser could not confirm the archive change.', {
      cause: error,
    });
  }
}

function migrate(
  request: IDBOpenDBRequest,
  abandoned: boolean,
  fail: (cause: unknown) => void,
) {
  const tx = request.transaction;
  if (abandoned || !tx) return fail(new Error(UNAVAILABLE));
  try {
    upgradeIncidents(tx, fail);
  } catch (cause) {
    fail(cause);
  }
}

/**
 * Share an outstanding open so a blocked upgrade rejects every caller now.
 * Keep the rejected batch until the browser releases its queue or times out.
 * A late callback must never perform abandoned work or close a newer batch.
 */
function connect(): Opening {
  const request = indexedDB.open(DB, VERSION);
  const ready: Promise<IDBDatabase> = new Promise((resolve, reject) => {
    let abandoned = false;
    const fail = (cause: unknown) => {
      abandoned = true;
      reject(rollback(request.transaction, cause));
    };
    const release = () => {
      clearTimeout(timer);
      if (opening?.ready === ready) opening = undefined;
    };
    const timer = setTimeout(() => {
      fail(new Error(UNAVAILABLE));
      release();
    }, 5000);
    request.onblocked = () => fail(new Error(BLOCKED));
    request.onupgradeneeded = () => migrate(request, abandoned, fail);
    request.onerror = () => {
      release();
      reject(request.error);
    };
    request.onsuccess = () => {
      release();
      const db = request.result;
      if (abandoned) return db.close();
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
  return { ready, users: 0 };
}

type Action<T> = (
  store: IDBObjectStore,
  interrupt: (cause: unknown) => void,
) => T;

/**
 * Schedule requests together, without yielding in the transaction. Even a
 * successful get or put can be rolled back before the final complete event.
 */
function commit<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  start: Action<T>,
) {
  const tx = db.transaction(INCIDENT_STORE, mode);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const committed = new Promise<T>((resolve, reject) => {
    const fail = (cause: unknown) => {
      tx.onerror = null;
      reject(rollback(tx, cause));
    };
    timer = setTimeout(() => fail(new Error(UNAVAILABLE)), 10000);
    tx.onabort = () => reject(tx.error ?? new Error(UNAVAILABLE));
    tx.onerror = (event) =>
      fail(event.target instanceof IDBRequest ? event.target.error : tx.error);
    try {
      const result = start(tx.objectStore(INCIDENT_STORE), fail);
      tx.oncomplete = () => resolve(result);
    } catch (cause) {
      fail(cause);
    }
  });
  return committed.finally(() => clearTimeout(timer));
}

type Result<T> = { ok: true; value: T } | { ok: false; error: Error };

/** Every concurrent caller owns a transaction, including callers whose
 * requests fail before dispatch. Release the shared connection once.
 */
async function access<T>(
  mode: IDBTransactionMode,
  start: Action<T>,
): Promise<Result<T>> {
  let batch: Opening | undefined;
  let db: IDBDatabase | undefined;
  try {
    batch = opening ??= connect();
    batch.users++;
    db = await batch.ready;
    const value = await commit(db, mode, start);
    return { ok: true, value };
  } catch (cause) {
    const error =
      cause instanceof Error ? cause : new Error(UNAVAILABLE, { cause });
    return { ok: false, error };
  } finally {
    if (batch) {
      batch.users--;
      if (batch.users === 0) db?.close();
    }
  }
}

/** Automatic saves never block scoring. True means both put and pruning committed. */
export async function saveIncident(incident: Incident): Promise<boolean> {
  const saved = await access('readwrite', (store, interrupt) =>
    storeIncident(store, incident, interrupt),
  );
  return saved.ok;
}

/** Lightweight scrapbook rows, newest first. A failed read is distinct from an empty shelf. */
export async function listIncidentCards(): Promise<IncidentCardSummary[]> {
  const result = await access('readonly', readIncidentKeys);
  if (!result.ok) throw result.error;
  const { cards, count } = result.value;
  if (cards.length !== count.result)
    throw new Error('A saved incident has incomplete details.');
  return cards;
}

/** Fetch one chosen film. An evicted entry is distinct from a storage error. */
export async function loadIncident(
  id: IncidentCardSummary['id'],
): Promise<Incident | undefined> {
  const result = await access('readonly', (store) => store.get(id));
  if (!result.ok) throw result.error;
  const value: unknown = result.value.result;
  return value === undefined ? undefined : restoreIncident(value);
}

/**
 * Compatibility API for explicit bulk readers. Historical callers expect
 * an empty array on unavailable storage. New screens use listIncidentCards.
 */
export async function listIncidents(): Promise<Incident[]> {
  const result = await access('readonly', readIncidentFilms);
  return result.ok ? result.value : [];
}
