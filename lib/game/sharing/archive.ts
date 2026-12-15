import { finiteValue, isRecord } from '../data/records';
import { captureMotion, restoreMotion } from './body-motion';
import type { Recording } from '../session/model';

/** The original v1 store. Its primary keys and saved recordings stay intact. */
export const INCIDENT_STORE = 'incidents';
const ORDER = 'created';
const CARDS = 'cards';
const KEEP = 5;
const FIELDS = ['created', 'id', 'name', 'distance', 'havoc'] as const;
const damaged = 'This saved incident cannot be read. Try another landing.';

/**
 * Read the compound index key itself. The primary key is also its second
 * component, matching the previous newest-first order on tied timestamps.
 * Old keys can be arbitrary strings, including names from early builds.
 */
export function incidentCardFromKey(key: unknown) {
  if (!Array.isArray(key) || key.length !== FIELDS.length)
    throw new Error(damaged);
  const [created, id, name, distance, havoc]: unknown[] = key;
  if (typeof id !== 'string' || typeof name !== 'string')
    throw new Error(damaged);
  if (!finiteValue(created) || !finiteValue(distance) || !finiteValue(havoc))
    throw new Error(damaged);
  return { id, created, name, distance, havoc };
}

/** All display fields. No reference to a frame, event or soundtrack. */
export type IncidentCardSummary = ReturnType<typeof incidentCardFromKey>;

/** One saved landing, including the full recording for export. */
export interface Incident extends IncidentCardSummary {
  recording: Recording;
}

function orderedFrames(frames: unknown[]) {
  let previous = -Infinity;
  for (const frame of frames) {
    if (!isRecord(frame) || !finiteValue(frame.time) || frame.time < previous)
      return false;
    previous = frame.time;
  }
  return true;
}

function recordedEvent(event: unknown) {
  return (
    isRecord(event) &&
    typeof event.kind === 'string' &&
    (event.time === undefined || finiteValue(event.time))
  );
}

/** Old films predate current world, wardrobe and crew fields. Check clocks
 * and envelopes at the storage boundary without copying the recorded graph.
 */
function validRecording(data: unknown): data is Recording {
  if (!isRecord(data) || !finiteValue(data.duration) || data.duration < 0)
    return false;
  if (!Array.isArray(data.frames) || !Array.isArray(data.events)) return false;
  return orderedFrames(data.frames) && data.events.every(recordedEvent);
}

/** Hydrate only a value requested for viewing or explicit bulk export. */
export function restoreIncident(value: unknown): Incident {
  if (!isRecord(value) || !validRecording(value.recording))
    throw new Error(damaged);
  const card = incidentCardFromKey(FIELDS.map((field) => value[field]));
  return { ...card, recording: restoreMotion(value.recording, value.motion) };
}

type Interrupt = (cause: unknown) => void;

/** Stay in the active transaction and abort if a native cursor operation throws. */
function walk<Cursor extends IDBCursor>(
  request: IDBRequest<Cursor | null>,
  interrupt: Interrupt,
  visit: (cursor: Cursor) => void,
) {
  request.onsuccess = () => {
    try {
      const cursor = request.result;
      if (cursor) visit(cursor);
    } catch (cause) {
      interrupt(cause);
    }
  };
}

/** Jump directly to the oldest surplus entry, without opening any footage. */
function prune(store: IDBObjectStore, interrupt: Interrupt) {
  const ordered = store.index(ORDER).openKeyCursor(null, 'prev');
  let first = true;
  walk(ordered, interrupt, (cursor) => {
    if (first) {
      first = false;
      cursor.advance(KEEP);
      return;
    }
    store.delete(cursor.primaryKey);
    cursor.continue();
  });
}

/** IndexedDB builds the new index from existing v1/v2 records in place.
 * The upgrade and any pruning share one rollback boundary.
 */
export function upgradeIncidents(tx: IDBTransaction, interrupt: Interrupt) {
  const db = tx.db;
  const store = db.objectStoreNames.contains(INCIDENT_STORE)
    ? tx.objectStore(INCIDENT_STORE)
    : db.createObjectStore(INCIDENT_STORE, { keyPath: 'id' });
  if (!store.indexNames.contains(ORDER)) store.createIndex(ORDER, ORDER);
  if (!store.indexNames.contains(CARDS)) store.createIndex(CARDS, [...FIELDS]);
  prune(store, interrupt);
}

/** One put updates both indexes. Never let a malformed key create an invisible row. */
export function storeIncident(
  store: IDBObjectStore,
  incident: Incident,
  interrupt: Interrupt,
) {
  incidentCardFromKey(FIELDS.map((field) => incident[field]));
  store.put({ ...incident, ...captureMotion(incident.recording) });
  prune(store, interrupt);
}

/** The count exposes damaged legacy rows that could not produce index keys. */
export function readIncidentKeys(store: IDBObjectStore, interrupt: Interrupt) {
  const cards: IncidentCardSummary[] = [];
  const count = store.count();
  walk(store.index(CARDS).openKeyCursor(null, 'prev'), interrupt, (cursor) => {
    cards.push(incidentCardFromKey(cursor.key));
    if (cards.length < KEEP) cursor.continue();
  });
  return { cards, count };
}

/** Legacy bulk callers explicitly request films. The shelf never takes this path. */
export function readIncidentFilms(store: IDBObjectStore, interrupt: Interrupt) {
  const rows: Incident[] = [];
  walk(store.index(ORDER).openCursor(null, 'prev'), interrupt, (cursor) => {
    rows.push(restoreIncident(cursor.value));
    if (rows.length < KEEP) cursor.continue();
  });
  return rows;
}
