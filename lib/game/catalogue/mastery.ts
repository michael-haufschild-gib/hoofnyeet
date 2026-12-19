import { WORLDS, type WorldId } from '../content';
import type { CampaignState } from '../campaign';
import { STEP, type GameState } from '../game-state';
import type { Hat } from './cosmetics';
import { attemptCleared, crowdProgress, eventObjective } from './crowd-goals';
import { canBank, fitsBank, lastBoost, type Bank } from './encores/banking';
import { FEATS } from './stamps/feats';
import type { Reading } from './stamps/readings';
import { oldCrashProgress, oldCrashTask } from './stamps/legacy';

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
  const crash = legacy ? oldCrashTask(world) : feats.crash;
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

function bursts(bank: Bank) {
  return (bank.boosts?.length ?? 0) + Number(!!bank.shoe);
}

// Boost receipts carry the total bounce count at payout. Spending early
// or putting unspent fuel in the boot earn the same stamp.
function paid(world: WorldId, bank: Bank) {
  if (world === 'feast') return bursts(bank) >= 2;
  const total = (bank.shoe ?? lastBoost(bank))?.bounces ?? 0;
  return total >= (FEATS[world].crash.paidBounces ?? 1);
}

interface CrashReading extends Reading {
  boost?: boolean;
}

function crashProgress(world: WorldId, game: GameState): CrashReading {
  if ((game.contentVersion ?? 0) < 8) return oldCrashProgress(world, game);
  const receipt = FEATS[world].crash.read(game);
  if (!receipt.done) return receipt;
  const { wreck } = game;
  if (!wreck?.show?.bank) return { done: false, label: 'Use BOOST' };
  const { bank } = wreck.show;
  if (paid(world, bank)) return { done: true, label: 'Boosted' };
  if (bank.state !== 'live') return { done: false, label: 'Boost missed' };
  if (!bank.pot) return { done: false, label: 'Bounce again' };
  return {
    done: false,
    boost: true,
    label: canBank(bank, wreck.time) ? 'BOOST now' : 'BOOST next',
  };
}

/** Current skill receipts. A boss also has to meet the normal route objective
 * before its earned mark can enter the collection. */
export function stampProgress(card: StampCard, game: GameState) {
  const feats = FEATS[card.world];
  const air = feats.flight.read(game);
  const ground = crashProgress(card.world, game);
  const playing = playingHere(card, game);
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

type Chase = { kind: 'earned' } | { kind: 'bounce' | 'boost'; label: string };

function playingHere(card: StampCard, game: GameState) {
  return game.launched && !game.failed && game.world === card.world;
}

function cashIn(world: WorldId, bank: Bank): Chase {
  return { kind: 'boost', label: world === 'feast' ? bursts(bank) + '/2' : '' };
}

function nextGroundAction(
  world: WorldId,
  next: CrashReading,
  bank: Bank,
  time: number,
): Chase | undefined {
  // Supper needs two payouts. Spend the first pot before using the
  // last available bounce. The shoe can settle the second pot.
  const first = world === 'feast' && bursts(bank) === 0;
  const spend = next.boost || (first && bank.pot > 0);
  const minimum = first ? (bank.pot ? 1 : 2) : 0;
  const required = Math.max(minimum, next.bouncesLeft ?? Number(!spend));
  if (!fitsBank(bank, time, required, STEP)) return;
  if (spend) return cashIn(world, bank);
  return { kind: 'bounce', label: next.instruction ?? next.label };
}

/** Offer the next optional action only while it can still pay. A boss
 * cannot recover a missed flight task after touchdown. The shoe can pay
 * the last boost even after both controls have disappeared. */
export function stampChase(
  card: StampCard,
  game: GameState,
): Chase | undefined {
  const { wreck } = game;
  const show = wreck?.show;
  if (
    !wreck ||
    !show?.bank ||
    !show.antics ||
    (game.contentVersion ?? 0) < 10 ||
    !onGround(game) ||
    !playingHere(card, game)
  )
    return;
  if (card.kind !== 'crash' && !FEATS[card.world].flight.read(game).done)
    return;
  if (card.kind === 'flight') return { kind: 'earned' };
  const next = crashProgress(card.world, game);
  if (next.done) return { kind: 'earned' };
  if (next.blocked || show.stomp || show.bank.state !== 'live') return;
  return nextGroundAction(card.world, next, show.bank, wreck.time);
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
