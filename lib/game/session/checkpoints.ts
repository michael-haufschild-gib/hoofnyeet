import { syncStampHats } from '../catalogue/mastery';
import { selectPairs } from '../campaign';
import { newRun, type RunState } from '../run';
import type { SaveData } from '../storage';
import { copyData } from '../data/copy';

/** Return the matching personal checkpoint regardless of which was played last. */
export function savedRun(save: SaveData, mode: 'tour' | 'daily') {
  if (save.run?.mode === mode) return save.run;
  return save.parked?.mode === mode ? save.parked : null;
}

/**
 * Reset only the progress of a finished challenge. In particular, an undated
 * Daily must not gain today's date, or restart could put it on a leaderboard.
 */
export function restartChallenge(run: RunState) {
  const fresh = newRun(
    run.mode,
    run.seed,
    run.assisted,
    run.dailyDate ?? '',
    run.rules,
    run.campaign,
    run.contentVersion,
  );
  if (run.mode !== 'quick') selectPairs(fresh, run.pairs ?? 0);
  fresh.target = run.target;
  fresh.pool = [...run.pool];
  if (run.mode === 'quick') {
    fresh.world = run.world;
    fresh.ability = run.ability;
    fresh.passives = [...run.passives];
  }
  return fresh;
}

/** A daily, a tour and a friend's link can each be in progress on this device. */
export function checkpoint(save: SaveData, run: RunState | null) {
  if (!run || run.mode === 'quick') return;
  const over = run.status === 'lost' || run.status === 'won';
  const latest = over ? null : copyData(run);
  if (run.target !== undefined) {
    // Looking at a second link must leave the first challenge intact.
    if (run.attempt) save.linked = latest;
    return;
  }
  const other = savedRun(save, run.mode === 'daily' ? 'tour' : 'daily');
  save.run = latest ?? other;
  save.parked = latest ? other : null;
}

type Slot = 'tour' | 'daily' | 'linked';

function slot(save: SaveData, name: Slot) {
  return name === 'linked' ? save.linked : savedRun(save, name);
}

function reconcileSlot(
  local: SaveData,
  before: SaveData,
  incoming: SaveData,
  name: Slot,
) {
  const next = slot(incoming, name);
  // Both snapshots took the same validation path (including playing → briefing).
  // Only compare checkpoints on an external change, never during a live frame.
  const changed = JSON.stringify(next) !== JSON.stringify(slot(before, name));
  return { changed, run: changed ? next : slot(local, name) };
}

function mergeSlots(
  local: SaveData,
  before: SaveData,
  incoming: SaveData,
  owner: RunState | null,
) {
  const tour = reconcileSlot(local, before, incoming, 'tour');
  const daily = reconcileSlot(local, before, incoming, 'daily');
  const linked = reconcileSlot(local, before, incoming, 'linked');
  const main = incoming.run?.mode === 'daily' ? daily.run : tour.run;
  const other = incoming.run?.mode === 'daily' ? tour.run : daily.run;
  local.run = main ?? other;
  local.parked = main ? other : null;
  local.linked = linked.run;
  if (!owner || owner.mode === 'quick') return false;
  if (owner.target !== undefined) return linked.changed;
  return owner.mode === 'tour' ? tour.changed : daily.changed;
}

function union<T>(first: T[], second: T[]) {
  return [...new Set([...first, ...second])];
}

type Scores = Record<string, number>;

function records(local: Scores, before: Scores, incoming: Scores) {
  for (const [key, score] of Object.entries(local)) {
    // A lower score never beats a record, but leave expired keys expired.
    if (incoming[key] !== undefined || score !== before[key])
      incoming[key] = Math.max(incoming[key] ?? 0, score);
  }
  return incoming;
}

/**
 * Merge independent achievements, then return whether the live copy lost its
 * checkpoint. The first changed save for that slot owns equipment, retries and
 * resets. A stale attempt can still finish, but only Resume takes ownership back.
 */
export function reconcileProgress(
  local: SaveData,
  { before, incoming }: { before: SaveData; incoming: SaveData },
  owner: RunState | null,
) {
  const rounds = Math.max(0, local.rounds - before.rounds);
  if (incoming.rounds > before.rounds) {
    local.last = [...local.last.slice(0, rounds), ...incoming.last].slice(0, 5);
  }
  for (const key of ['rounds', 'wins'] as const)
    local[key] += Math.max(0, incoming[key] - before[key]);
  for (const key of ['best', 'bestStyle', 'bestHavoc', 'bestQuick'] as const)
    local[key] = Math.max(local[key], incoming[key]);
  local.controlsSeen ||= incoming.controlsSeen;
  local.unlocked = union(incoming.unlocked, local.unlocked);
  local.hats = union(incoming.hats, local.hats);
  local.stamps = union(incoming.stamps, local.stamps);
  syncStampHats(local);
  local.discoveries = union(incoming.discoveries, local.discoveries);
  local.soles = {
    ...(rounds || incoming.rounds === before.rounds
      ? local.soles
      : incoming.soles),
    home: union(incoming.soles.home, local.soles.home),
  };
  local.landings = union(incoming.landings, local.landings);
  local.priorQuick = records(local.priorQuick, {}, incoming.priorQuick);
  local.daily = records(local.daily, before.daily, incoming.daily);
  local.tourBests = records(
    local.tourBests,
    before.tourBests,
    incoming.tourBests,
  );
  return mergeSlots(local, before, incoming, owner);
}
