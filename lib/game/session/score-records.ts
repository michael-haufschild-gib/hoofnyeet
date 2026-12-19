import { CONTENT_VERSION } from '../content';
import { finiteValue, isRecord } from '../data/records';
import { parseTourRecordKey } from '../run';

type Scores = Record<string, number>;

function wholeScore(value: unknown): value is number {
  return finiteValue(value) && value >= 0 && Number.isSafeInteger(value);
}

/** A legacy score can predate versioned records. Validate the calendar too. */
function dailyRecord(key: string) {
  const parts = /^(?:v([1-9]\d*):)?(\d{4}-\d{2}-\d{2})(?::assisted)?$/.exec(
    key,
  );
  if (!parts) return false;
  const version = Number(parts[1] ?? 2);
  if (version < 2 || version > CONTENT_VERSION) return false;
  const date = new Date(parts[2] + 'T00:00:00Z');
  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === parts[2]
  );
}

// Historical daily scores include fractional points and untagged v2 days.
function readDaily(value: unknown): Scores {
  if (!isRecord(value)) return {};
  const days: [string, number][] = [];
  for (const [key, score] of Object.entries(value)) {
    if (!dailyRecord(key) || !finiteValue(score) || score < 0) continue;
    days.push([key.startsWith('v') ? key : `v2:${key}`, score]);
  }
  return Object.fromEntries(days.slice(-60));
}

function readTourBests(value: unknown): Scores {
  if (!isRecord(value)) return {};
  const tours: [string, number][] = [];
  for (const [key, score] of Object.entries(value)) {
    if (parseTourRecordKey(key) && wholeScore(score)) tours.push([key, score]);
  }
  return Object.fromEntries(tours.slice(-72));
}

function priorScores(raw: unknown, revision: unknown, points: number) {
  const past = isRecord(raw) ? raw : {};
  const scores: Scores = {};
  for (let v = 9; v < CONTENT_VERSION; v++) {
    const key = 'v' + v;
    const old = past[key];
    const best = Math.max(
      wholeScore(old) ? old : 0,
      v === revision ? points : 0,
    );
    if (best > 0) scores[key] = best;
  }
  return scores;
}

/** Quick points debuted in v9. Those saves have no revision tag on their best. */
export function readScores(raw: Record<string, unknown>) {
  const revision = raw.quickRevision === undefined ? 9 : raw.quickRevision;
  const points = wholeScore(raw.bestQuick) ? raw.bestQuick : 0;
  const priorQuick = priorScores(raw.priorQuick, revision, points);
  return {
    bestQuick: revision === CONTENT_VERSION ? points : 0,
    priorQuick,
    daily: readDaily(raw.daily),
    tourBests: readTourBests(raw.tourBests),
  };
}
