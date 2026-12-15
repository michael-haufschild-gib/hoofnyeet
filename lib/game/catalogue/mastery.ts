import { WORLDS, type WorldId } from '../content';
import type { CampaignState } from '../campaign';
import type { GameState } from '../game-state';
import type { Hat } from './cosmetics';
import { attemptCleared, crowdProgress, eventObjective } from './crowd-goals';
import { RINGS, canBank, type Bank } from './encores/banking';
import { FEATS } from './stamps/feats';
import { oldCrashTasks } from './stamps/legacy';

/** Stable order on the route and in the collection. */
export const STAMP_KINDS = ['flight', 'crash', 'boss'] as const;
/** The airborne lesson, the wreck lesson, or both during one boss attempt. */
export type StampKind = (typeof STAMP_KINDS)[number];
/** Stable local key, independent of route, score, assistance and date. */
export type StampId = `${WorldId}:${StampKind}`;
/** Static copy for the briefing, current task and permanent collection. */
export interface StampCard {
  id: StampId;
  world: WorldId;
  kind: StampKind;
  title: string;
  task: string;
  hint: string;
}

function makeCard(world: WorldId, kind: StampKind, legacy = false): StampCard {
  const feats = FEATS[world];
  const crash = legacy ? oldCrashTasks[world] : feats.crash;
  const id = `${world}:${kind}` as const;
  if (kind === 'boss')
    return {
      id,
      world,
      kind,
      title: feats.boss,
      task: feats.flight.task + ' + ' + crash.task,
      hint: 'Do both in this boss event and clear the course.',
    };
  const { task, hint } = kind === 'flight' ? feats.flight : crash;
  return { id, world, kind, title: feats[kind].title, task, hint };
}

// A fixed key set makes a malformed save incapable of creating extra stamps.
const cards = new Map<string, StampCard>();
const oldCards = new Map<string, StampCard>();
for (const { id } of WORLDS) {
  for (const kind of STAMP_KINDS) {
    const card = makeCard(id, kind);
    cards.set(card.id, card);
    oldCards.set(card.id, kind === 'flight' ? card : makeCard(id, kind, true));
  }
}

/** Resolve a validated permanent key without parsing an arbitrary string. */
export function stampById(id: StampId) {
  const card = cards.get(id);
  if (!card) throw new Error('Unknown stamp');
  return card;
}

/** Read one card for a route or the collection. */
export function stampCard(world: WorldId, kind: StampKind) {
  return stampById(`${world}:${kind}`);
}

interface StampStage {
  contentVersion?: number;
  mode: string;
  stage: number;
  world: WorldId;
}

function onGround(game?: Pick<GameState, 'phase'>) {
  return game?.phase === 'landing' || game?.phase === 'results';
}

/** Quick Play can practise and earn both lessons. Switch its cue at impact. */
export function stageStamp(run: StampStage, game?: Pick<GameState, 'phase'>) {
  const kind =
    run.mode === 'quick'
      ? onGround(game)
        ? 'crash'
        : 'flight'
      : STAMP_KINDS[run.stage % 3];
  const card = stampCard(run.world, kind ?? 'flight');
  return run.contentVersion === 7 ? (oldCards.get(card.id) ?? card) : card;
}

function boostPrompt(bank: Bank, time: number, streak: number, count: number) {
  const chain = bank.chain ?? 0;
  if (chain < streak && streak > 1) return chain + '/' + streak + ' streak';
  if (count === 2 && !bank.boosts?.length) return '0/2 boosts';
  if (!bank.pot) return 'Bounce again';
  return canBank(bank, time) ? 'BOOST now' : 'BOOST next';
}

// A streak cannot span either automatic payout. An unspent opening
// chain may still beat the four fresh sweeps in the encore.
function possibleStreak(bank: Bank) {
  const { turn, chain = 0 } = bank;
  if (turn >= RINGS.interval) return chain + RINGS.count - turn;
  return Math.max(chain + RINGS.interval - turn, RINGS.count - RINGS.interval);
}

function streakTarget(world: WorldId) {
  if (world === 'clock') return RINGS.interval;
  return world === 'moon' ? 4 : 1;
}

function boostGoal(
  world: WorldId,
  bank: Bank,
  time: number,
  feat: { done: boolean; label: string },
) {
  const boosts = bank.boosts ?? [];
  const streak = streakTarget(world);
  const count = world === 'feast' ? 2 : 1;
  const chained = boosts.some((b) => b.chain >= streak);
  if (streak > 1 && !chained && possibleStreak(bank) < streak)
    return { done: false, label: 'Streak missed' };
  if (!feat.done) return feat;
  if (boosts.length >= count && chained)
    return { done: true, label: 'Boosted' };
  if (bank.state !== 'live') return { done: false, label: 'Boost missed' };
  return { done: false, label: boostPrompt(bank, time, streak, count) };
}

function crashProgress(world: WorldId, game: GameState) {
  const receipt = FEATS[world].crash.read(game);
  if ((game.contentVersion ?? 0) < 8) return receipt;
  const { wreck } = game;
  if (!wreck?.show?.bank)
    return receipt.done ? { done: false, label: 'Use BOOST' } : receipt;
  return boostGoal(world, wreck.show.bank, wreck.time, receipt);
}

/** Current skill receipts. A boss also has to meet the normal route objective
 * before its earned mark can enter the collection. */
export function stampProgress(card: StampCard, game: GameState) {
  const feats = FEATS[card.world];
  const air = feats.flight.read(game);
  const ground = crashProgress(card.world, game);
  const playing = game.launched && !game.failed && game.world === card.world;
  const flight = playing && air.done;
  const crash = playing && ground.done;
  if (card.kind === 'flight')
    return { done: flight, label: air.label, flight, crash };
  if (card.kind === 'crash')
    return { done: crash, label: ground.label, flight, crash };
  return {
    done: flight && crash,
    label: onGround(game) ? ground.label : air.label,
    flight,
    crash,
  };
}

/** Evaluate the finished attempt before settlement. Stamps cannot pay from a
 * replay, an abandoned launch, a copied miss or a successful earlier phase. */
export function earnedStamps(
  run:
    | (StampStage & Pick<CampaignState, 'campaign'> & { status: string })
    | null,
  game: GameState,
): StampId[] {
  if (
    !run ||
    run.status !== 'playing' ||
    game.phase !== 'results' ||
    !game.reactive
  )
    return [];
  const goal = eventObjective(run);
  if (
    game.boss !== goal.boss ||
    !attemptCleared(game, goal, crowdProgress(game).count)
  )
    return [];
  const card = stageStamp(run, game);
  const result = stampProgress(card, game);
  if (run.mode !== 'quick') return result.done ? [card.id] : [];
  const ids: StampId[] = [];
  if (result.flight) ids.push(stampCard(run.world, 'flight').id);
  if (result.crash) ids.push(stampCard(run.world, 'crash').id);
  return ids;
}

/** Restore unique known keys only. Earlier saves have an empty collection. */
export function readStamps(value: unknown): StampId[] {
  if (!Array.isArray(value)) return [];
  const recorded = new Set<StampId>();
  for (const id of value) {
    if (typeof id !== 'string') continue;
    const card = cards.get(id);
    if (card) recorded.add(card.id);
  }
  return [...recorded];
}

/** A world contributes at most one mark to each of the three totals. */
export function stampTotals(stamps: readonly StampId[]) {
  const result = { flight: 0, crash: 0, boss: 0, total: 0 };
  for (const id of new Set(stamps)) {
    const card = cards.get(id);
    if (!card) continue;
    result[card.kind]++;
    result.total++;
  }
  return result;
}

/** Each reward counts distinct stamped cards, never repeat clears. */
export const STAMP_REWARDS = [
  { id: 'parasite', field: 'total', needed: 3 },
  { id: 'aquarium', field: 'boss', needed: 3 },
  { id: 'choir', field: 'boss', needed: 6 },
  { id: 'godhead', field: 'boss', needed: 12 },
] as const;

/** Recompute after a round, restoration or cross-tab merge. Two incomplete
 * collections can reach a threshold that neither tab had already crossed. */
export function syncStampHats(save: { stamps: StampId[]; hats: Hat[] }) {
  const counts = stampTotals(save.stamps);
  for (const { id, field, needed } of STAMP_REWARDS) {
    if (counts[field] < needed) {
      if (save.hats.includes(id)) save.hats = save.hats.filter((h) => h !== id);
    } else if (!save.hats.includes(id)) save.hats.push(id);
  }
}
