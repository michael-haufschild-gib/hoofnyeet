import test from 'node:test';
import assert from 'node:assert/strict';
import {
  listIncidentCards,
  listIncidents,
  loadIncident,
  saveIncident,
} from '../lib/game/sharing';
import {
  incidentCardFromKey,
  restoreIncident,
} from '../lib/game/sharing/archive';

const vintage = {
  id: 'Old farm #7',
  name: 'The parade',
  distance: 201.75,
  havoc: 0,
  created: 0,
  recording: {
    contentVersion: 4,
    duration: 3,
    appearance: { hat: 'disco', gentle: false, reduced: true },
    frames: [
      { time: 6, distance: 101 },
      { time: 6, distance: 102 },
      { time: 9, distance: 201.75 },
    ],
    events: [{ kind: 'flap' }, { kind: 'land', time: 8.5 }],
  },
};

void test('archive keys distinguish zero tallies from invalid values and return display fields alone', () => {
  assert.deepEqual(incidentCardFromKey([0, 'old-12', 'Three ducks', 0, 0]), {
    id: 'old-12',
    created: 0,
    name: 'Three ducks',
    distance: 0,
    havoc: 0,
  });
  for (const key of [
    'old-12',
    [0, 'old-12', 'Three ducks', 0],
    [0, 12, 'Three ducks', 0, 11],
    [0, 'old-12', {}, 0, 11],
    ['12', 'old-12', 'Three ducks', 1, 2],
    [1, 'old-12', 'Three ducks', Infinity, 2],
    [1, 'old-12', 'Three ducks', 1, NaN],
  ])
    assert.throws(() => incidentCardFromKey(key), /incident/i);
});

void test('a valid pre-crew film keeps its sparse frames, tied timestamps and whole original soundtrack', () => {
  const result = restoreIncident(vintage);
  assert.deepEqual(result, vintage);
  assert.equal(result.recording, vintage.recording);
  assert.equal(result.recording.frames[1]?.distance, 102);
  assert.equal(result.recording.events[1]?.time, 8.5);
});

void test('broken film clocks and envelopes fail explicitly instead of crashing the selected export later', () => {
  for (const recording of [
    undefined,
    null,
    {},
    { ...vintage.recording, duration: -1 },
    { ...vintage.recording, frames: [{ time: 5 }, { time: 3 }] },
    { ...vintage.recording, frames: [{ time: NaN }] },
    { ...vintage.recording, events: [null] },
    { ...vintage.recording, events: [{ kind: 'flap', time: 'last week' }] },
  ])
    assert.throws(
      () => restoreIncident({ ...vintage, recording }),
      /incident/i,
    );
  assert.throws(
    () => restoreIncident({ ...vintage, distance: 'one mile' }),
    /incident/i,
  );
});

void test('denied storage rejects the new shelf and selection but leaves score banking safe for legacy callers', async (t) => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  const denied = new DOMException('Storage is disabled', 'SecurityError');
  Object.defineProperty(globalThis, 'indexedDB', {
    configurable: true,
    get() {
      throw denied;
    },
  });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'indexedDB', old);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
  });
  await assert.rejects(listIncidentCards(), (error) => error === denied);
  await assert.rejects(loadIncident(vintage.id), (error) => error === denied);
  assert.equal(await saveIncident(restoreIncident(vintage)), false);
  assert.deepEqual(await listIncidents(), []);
});
