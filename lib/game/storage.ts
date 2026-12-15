import { unlockOrder } from './equipment/unlocks';
import {
  LANDINGS,
  type GameState,
  type Hat,
  type LandingId,
} from './simulation';
import { CONTENT_VERSION, RELICS, WORLDS } from './content';
import { isCampaign, type Campaign } from './campaign';
import {
  attemptScore,
  crowdProgress,
  parseTourRecordKey,
  type RunState,
} from './run';
import { readCheckpoint } from './session/read-checkpoint';
import {
  earnedStamps,
  readStamps,
  syncStampHats,
  type StampId,
} from './catalogue/mastery';
import { HATS, PONIES, ponyUnlocked, type PonyId } from './catalogue/cosmetics';
import {
  isChallengeRule,
  challengeUnlocked,
  type ChallengeRule,
} from './catalogue/challenge-rules';

/** Where the browser keeps the v2 save. The retired v1 key is read once, on migration. */
export const STORAGE_KEY = 'hoof-and-yeet:v2';

/**
 * Everything that survives a reload: progress, unlocks, the interrupted run and
 * every setting. Scores are non-negative and finite; `daily` and `tourBests`
 * map a record key to a score; `last` holds the five most recent attempts,
 * newest first. This is the only shape written to storage.
 */
export interface SaveData {
  version: 2;
  run: RunState | null;
  parked: RunState | null;
  linked: RunState | null;
  unlocked: string[];
  wins: number;
  bestHavoc: number;
  bestQuick: number;
  discoveries: string[];
  stamps: StampId[];
  daily: Record<string, number>;
  tourBests: Record<string, number>;
  assisted: boolean;
  gentle: boolean;
  primaryKey: string;
  secondaryKey: string;
  best: number;
  bestStyle: number;
  rounds: number;
  landings: LandingId[];
  hats: Hat[];
  hat: Hat;
  pony: PonyId;
  challenge: ChallengeRule;
  campaign: Campaign;
  music: boolean;
  effects: boolean;
  reduced: boolean;
  controlsSeen: boolean;
  last: { distance: number; landing: LandingId }[];
}

/** A first-time player's save: nothing achieved, the starter relics, sound on. */
export function defaultSave(): SaveData {
  return {
    version: 2,
    run: null,
    parked: null,
    linked: null,
    unlocked: [
      'beans',
      'wings',
      'rocket',
      'rubber',
      'confetti',
      'pinball',
      'magnet',
      'salvage',
      'loose',
      'ghostly',
      'spring',
      'dynamite',
      'honk',
    ],
    wins: 0,
    bestHavoc: 0,
    bestQuick: 0,
    discoveries: [],
    stamps: [],
    daily: {},
    tourBests: {},
    assisted: false,
    gentle: false,
    primaryKey: 'Space',
    secondaryKey: 'ArrowUp',
    best: 0,
    bestStyle: 0,
    rounds: 0,
    landings: [],
    hats: ['helmet'],
    hat: 'helmet',
    pony: 'buttercup',
    challenge: 'standard',
    campaign: 'classic',
    music: true,
    effects: true,
    reduced: false,
    controlsSeen: false,
    last: [],
  };
}
const hats: Hat[] = HATS.map((hat) => hat.id);
function grantHat(save: Pick<SaveData, 'hats'>, hat: Hat) {
  if (!save.hats.includes(hat)) save.hats.push(hat);
}
function explorationComplete(discoveries: string[]) {
  const seen = new Set(discoveries);
  return (
    WORLDS.filter(({ id, disasters }) =>
      disasters.some((_, index) => seen.has(`${id}:${index}`)),
    ).length >= 6
  );
}
/** Parsed JSON straight out of storage: nothing in it is trusted until proved. */
type StoredSave = Record<string, unknown>;

/** True for a real, finite number that is zero or above: every stored tally. */
function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/** Owned relics: the starter set plus any stored id that still exists. */
function readUnlocked(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback;
  return [
    ...new Set([
      ...fallback,
      ...value.filter((id: string) => RELICS.some((r) => r.id === id)),
    ]),
  ];
}

/** Lifetime tallies, each left at its default when the stored value is not a count. */
function readTallies(raw: StoredSave, d: SaveData) {
  const points = raw.bestQuick;
  if (isCount(points) && Number.isSafeInteger(points)) d.bestQuick = points;
  for (const key of ['wins', 'bestHavoc'] as const)
    if (isCount(raw[key])) d[key] = raw[key];
}

/** Difficulty aids, which only a stored boolean may turn on. */
function readAids(raw: StoredSave, d: SaveData) {
  for (const key of ['assisted', 'gentle'] as const)
    if (typeof raw[key] === 'boolean') d[key] = raw[key];
}

/**
 * The two jump keys, accepting only codes the control guide can name. Binding
 * both to one key would leave the second control dead, so that pair resets.
 */
function readKeyBindings(raw: StoredSave, d: SaveData) {
  for (const key of ['primaryKey', 'secondaryKey'] as const)
    if (
      typeof raw[key] === 'string' &&
      /^(Space|Arrow(Up|Down|Left|Right)|Key[A-Z])$/.test(raw[key])
    )
      d[key] = raw[key];
  if (d.primaryKey === d.secondaryKey) {
    d.primaryKey = 'Space';
    d.secondaryKey = 'ArrowUp';
  }
}

/** The `world:disaster` pairs already seen, capped at 100 entries. */
function readDiscoveries(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback;
  return value.filter((x: unknown) => typeof x === 'string').slice(0, 100);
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

/**
 * Daily best scores, keyed by date and content revision, newest 60 kept. A key
 * from before revisions were recorded is adopted into `v2:`, where it was set.
 */
function readDaily(value: unknown, fallback: Record<string, number>) {
  if (!value || typeof value !== 'object') return fallback;
  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([k, v]) =>
          dailyRecord(k) &&
          typeof v === 'number' &&
          Number.isFinite(v) &&
          v >= 0,
      )
      .slice(-60)
      .map(([k, v]) => [k.startsWith('v') ? k : `v2:${k}`, v]),
  ) as Record<string, number>;
}

/** Tour records, keyed by route and rules, newest 72 kept. */
function readTourBests(value: unknown, fallback: Record<string, number>) {
  if (!value || typeof value !== 'object') return fallback;
  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([key, score]) =>
          parseTourRecordKey(key) &&
          typeof score === 'number' &&
          Number.isSafeInteger(score) &&
          score >= 0,
      )
      .slice(-72),
  ) as Record<string, number>;
}

/** Fields only a v2 save holds: unlocks, tallies, bindings and the saved run. */
function readVersion2(raw: StoredSave, d: SaveData) {
  d.unlocked = readUnlocked(raw.unlocked, d.unlocked);
  readTallies(raw, d);
  readAids(raw, d);
  readKeyBindings(raw, d);
  d.stamps = readStamps(raw.stamps);
  d.discoveries = readDiscoveries(raw.discoveries, d.discoveries);
  d.daily = readDaily(raw.daily, d.daily);
  d.tourBests = readTourBests(raw.tourBests, d.tourBests);
  d.run = readCheckpoint(raw.run, d.unlocked);
  d.parked = readCheckpoint(raw.parked, d.unlocked);
  const linked = readCheckpoint(raw.linked, d.unlocked);
  d.linked = linked?.target !== undefined ? linked : null;
  if (d.run?.target !== undefined) {
    d.linked ??= d.run;
    d.run = d.parked;
    d.parked = null;
  }
}

/** Personal bests and the round count, which every save version has carried. */
function readRecords(raw: StoredSave, d: SaveData) {
  for (const key of ['best', 'bestStyle', 'rounds'] as const)
    if (isCount(raw[key])) d[key] = raw[key];
}

/** Audio and motion preferences, each only a stored boolean may change. */
function readSettings(raw: StoredSave, d: SaveData) {
  for (const key of ['music', 'effects', 'reduced'] as const)
    if (typeof raw[key] === 'boolean') d[key] = raw[key];
}

/** Landings and hats owned, including the hats past progress alone has earned. */
function readCosmetics(raw: StoredSave, d: SaveData) {
  if (Array.isArray(raw.landings))
    d.landings = [
      ...new Set<LandingId>(
        raw.landings.filter((x: string) =>
          Object.prototype.hasOwnProperty.call(LANDINGS, x),
        ),
      ),
    ];
  if (Array.isArray(raw.hats))
    d.hats = [
      ...new Set<Hat>([
        'helmet',
        ...raw.hats.filter((x: Hat) => hats.includes(x)),
      ]),
    ];
  if (d.bestStyle >= 1000) grantHat(d, 'brain');
  if (explorationComplete(d.discoveries)) grantHat(d, 'sausage');
  syncStampHats(d);
  if (d.hats.includes(raw.hat as Hat)) d.hat = raw.hat as Hat;
}

/** Chosen hat aside: the challenge, campaign and pony, each only while unlocked. */
function readSelection(raw: StoredSave, d: SaveData) {
  if (
    isChallengeRule(raw.challenge) &&
    challengeUnlocked(raw.challenge, d.wins)
  )
    d.challenge = raw.challenge;
  if (isCampaign(raw.campaign)) d.campaign = raw.campaign;
  const pony = raw.pony as PonyId;
  if (PONIES.some((p) => p.id === pony) && ponyUnlocked(pony, d)) d.pony = pony;
}

/** The five most recent attempts the title screen lists, newest first. */
function readLast(value: unknown, fallback: SaveData['last']) {
  if (!Array.isArray(value)) return fallback;
  return value
    .filter(
      (x: { distance: number; landing: LandingId }) =>
        x &&
        typeof x.distance === 'number' &&
        Number.isFinite(x.distance) &&
        x.distance >= 0 &&
        Object.prototype.hasOwnProperty.call(LANDINGS, x.landing),
    )
    .slice(0, 5);
}

/** Fields both save versions carry, read after any version-specific migration. */
function readCommon(raw: StoredSave, d: SaveData) {
  readRecords(raw, d);
  readSettings(raw, d);
  d.controlsSeen = raw.controlsSeen === true || d.rounds > 0;
  readCosmetics(raw, d);
  readSelection(raw, d);
  d.last = readLast(raw.last, d.last);
}

/** The exact bytes this session last read or successfully wrote. */
export interface SaveSnapshot {
  text?: string | null;
}

// A missing key and a read denied by the browser have different meanings.
function storedText(
  storage?: Pick<Storage, 'getItem'>,
): { text: string | null } | 'offline' {
  if (!storage) return 'offline';
  try {
    const text =
      storage.getItem(STORAGE_KEY) || storage.getItem('hoof-and-yeet:v1');
    return { text };
  } catch {
    return 'offline';
  }
}

function decodeSave(text?: string | null): SaveData | 'corrupt' {
  const d = defaultSave();
  if (!text) return d;
  try {
    const raw: StoredSave = JSON.parse(text);
    if (!raw || (raw.version !== 1 && raw.version !== 2)) return 'corrupt';
    if (raw.version === 2) readVersion2(raw, d);
    readCommon(raw, d);
  } catch {
    return 'corrupt';
  }
  return d;
}

/** Read and migrate a save. Absent, denied or corrupt data starts a fresh game. */
export function readSave(
  storage?: Pick<Storage, 'getItem'>,
  seen?: SaveSnapshot,
): SaveData {
  const source = storedText(storage);
  if (source === 'offline') return defaultSave();
  if (seen) seen.text = source.text;
  const save = decodeSave(source.text);
  return save === 'corrupt' ? defaultSave() : save;
}

/** Validate both sides only after a different tab has written new bytes. */
export function readSaveChange(
  storage: Pick<Storage, 'getItem'> | undefined,
  seen: SaveSnapshot,
) {
  const source = storedText(storage);
  if (source === 'offline') return source;
  const { text } = source;
  if (text === seen.text) return 'same';
  const incoming = decodeSave(text);
  if (incoming === 'corrupt') return 'offline';
  const previous = decodeSave(seen.text);
  const before = previous === 'corrupt' ? defaultSave() : previous;
  const removed =
    text === null && seen.text !== undefined && seen.text !== null;
  seen.text = text;
  return { before, incoming, removed };
}

/**
 * Writes the save, reporting whether it landed. A refusal — private browsing,
 * a full quota, no storage at all — returns `false` instead of throwing, since
 * losing the write is never worth losing the run in progress.
 */
export function writeSave(
  save: SaveData,
  storage?: Pick<Storage, 'setItem'>,
  seen?: SaveSnapshot,
) {
  if (!storage) return false;
  try {
    const text = JSON.stringify(save);
    storage.setItem(STORAGE_KEY, text);
    if (seen) seen.text = text;
    return true;
  } catch {
    return false;
  }
}

/** Records the world and disaster pair just survived as one more discovery. */
function recordDiscovery(save: SaveData, s: GameState) {
  const discover = `${s.world}:${s.disaster % 4}`;
  if (!s.failed && !save.discoveries.includes(discover))
    save.discoveries.push(discover);
}

/** A launch wins a relic, any crowd badge wins a second. A miss earns luck once. */
function unlockRelics(save: SaveData, game: GameState) {
  if (game.failed) {
    if (!save.unlocked.includes('lucky')) save.unlocked.push('lucky');
    return;
  }
  if (!game.launched) return;
  const count = crowdProgress(game).count > 0 ? 2 : 1;
  const remaining = unlockOrder.filter((card) => !save.unlocked.includes(card));
  save.unlocked.push(...remaining.slice(0, count));
}

/** Marks the landing site as visited, which a failed attempt never does. */
function recordLanding(save: SaveData, s: GameState) {
  if (!s.failed && !save.landings.includes(s.landing))
    save.landings.push(s.landing);
}

/** Hats earned purely by flying far: 100m, 250m and 400m in one attempt. */
function awardDistanceHats(save: SaveData, s: GameState) {
  if (s.distance >= 100 && !save.hats.includes('party'))
    save.hats.push('party');
  if (s.distance >= 250 && !save.hats.includes('crown'))
    save.hats.push('crown');
  if (s.distance >= 400 && !save.hats.includes('space'))
    save.hats.push('space');
}

/** Hats earned by how the attempt was flown, and by finishing exploration. */
function awardSkillHats(save: SaveData, s: GameState) {
  if (!s.failed && s.style >= 1000) grantHat(save, 'brain');
  if (
    !s.failed &&
    s.routine &&
    Object.values(s.routine.counts).filter((count) => count > 0).length >= 3
  )
    grantHat(save, 'disco');
  if (explorationComplete(save.discoveries)) grantHat(save, 'sausage');
}

/**
 * The save as it stands after an attempt: bests raised, the attempt pushed onto
 * the recent five, and any milestone it crossed granted. The argument is left
 * untouched — every array the result shares with it is copied first.
 */
export function finishRound(
  old: SaveData,
  s: GameState,
  run: RunState | null = null,
): SaveData {
  // Distance spans revisions. A points record belongs to the rules that
  // awarded its BOOSTs, including when the attempt comes from a shared link.
  const quick =
    run?.mode === 'quick' &&
    run.contentVersion === CONTENT_VERSION &&
    s.contentVersion === CONTENT_VERSION &&
    s.launched &&
    !s.failed;
  const save = {
    ...old,
    rounds: old.rounds + 1,
    controlsSeen: true,
    best: Math.max(old.best, s.distance),
    bestQuick: quick ? Math.max(old.bestQuick, attemptScore(s)) : old.bestQuick,
    bestStyle: Math.max(old.bestStyle, s.style),
    bestHavoc: Math.max(old.bestHavoc, s.havoc),
    unlocked: [...old.unlocked],
    discoveries: [...old.discoveries],
    stamps: [...new Set([...old.stamps, ...earnedStamps(run, s)])],
    hats: [...old.hats],
    landings: [...old.landings],
    last: [{ distance: s.distance, landing: s.landing }, ...old.last].slice(
      0,
      5,
    ),
  };
  recordDiscovery(save, s);
  unlockRelics(save, s);
  recordLanding(save, s);
  awardDistanceHats(save, s);
  awardSkillHats(save, s);
  syncStampHats(save);
  return save;
}
