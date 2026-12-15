import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
} from 'lucide-react';
import { WORLDS, type WorldId, worldById } from '@/lib/game/content';
import {
  STAMP_KINDS,
  STAMP_REWARDS,
  stampById,
  stampCard,
  stampTotals,
  type StampCard,
  type StampId,
} from '@/lib/game/catalogue/mastery';
import { hatAsset, hatById } from '@/lib/game/catalogue/cosmetics';
import type { ViewState } from '@/lib/game/controller';
import { keyLabel } from '../screens/control-hint';
import { postscript } from './letters';
import { Cutout } from './postmark';
import './album.css';

type AlbumProps = {
  view: ViewState;
  onBack: () => void;
  onPlay: (world: WorldId) => void;
};

function firstSpace(world: WorldId, stamps: StampId[]) {
  const kind = STAMP_KINDS.find(
    (k) => !stamps.includes(stampCard(world, k).id),
  );
  return stampCard(world, kind ?? 'flight');
}

function firstPage(view: ViewState) {
  const {
    save: { stamps },
    game,
    run,
    newStamps,
  } = view;
  if (view.screen === 'results') {
    if (newStamps[0]) return stampById(newStamps[0]);
    if (run && run.mode !== 'quick')
      return stampCard(game.world, STAMP_KINDS[run.stage % 3] ?? 'flight');
    return firstSpace(game.world, stamps);
  }
  const last = stamps[stamps.length - 1];
  return last ? stampById(last) : stampCard('farm', 'flight');
}

function Address({
  card,
  stamps,
  change,
}: {
  card: StampCard;
  stamps: StampId[];
  change: (next: StampCard) => void;
}) {
  const number = WORLDS.findIndex((w) => w.id === card.world);
  function turn(index: number) {
    const world = WORLDS[(index + WORLDS.length) % WORLDS.length];
    if (world) change(firstSpace(world.id, stamps));
  }
  return (
    <div className="mail-address">
      <button onClick={() => turn(number - 1)} aria-label="Previous world">
        <ChevronLeft />
      </button>
      <label>
        <span>
          {worldById(card.world).name} <ChevronDown size={18} />
        </span>
        <select
          aria-label="Choose stamp world"
          value={card.world}
          onChange={(event) => turn(event.currentTarget.selectedIndex)}
        >
          {WORLDS.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} ·{' '}
              {
                STAMP_KINDS.filter((k) =>
                  stamps.includes(stampCard(w.id, k).id),
                ).length
              }
              /3
            </option>
          ))}
        </select>
      </label>
      <button onClick={() => turn(number + 1)} aria-label="Next world">
        <ChevronRight />
      </button>
    </div>
  );
}

const labels = { flight: 'Flight', crash: 'Crash', boss: 'Boss' };

function Souvenir({
  card,
  selected,
  earned,
  fresh,
  onPick,
}: {
  card: StampCard;
  selected: boolean;
  earned: boolean;
  fresh: boolean;
  onPick: () => void;
}) {
  const status = fresh ? 'new' : earned ? 'earned' : 'missing';
  const Seal = earned ? Check : LockKeyhole;
  return (
    <button
      className="mail-stamp"
      data-kind={card.kind}
      data-earned={earned}
      onClick={onPick}
      aria-pressed={selected}
      aria-label={labels[card.kind] + ', ' + card.title + ', ' + status}
    >
      <Cutout card={card} />
      <span className="mail-label">{labels[card.kind]}</span>
      <span className="mail-seal">{fresh ? 'New' : <Seal size={15} />}</span>
    </button>
  );
}

function Bounty({ stamps }: { stamps: StampId[] }) {
  const totals = stampTotals(stamps);
  const reward = STAMP_REWARDS.find((r) => totals[r.field] < r.needed);
  if (!reward) return <p className="mail-prize">All four hats delivered!</p>;
  const { id, field, needed } = reward;
  return (
    <p className="mail-prize">
      <img src={hatAsset(id)} width={42} height={42} alt="" />
      <span>
        Next hat · {hatById(id).name}
        <small>
          {totals[field]}/{needed} {field === 'boss' ? 'boss stamps' : 'stamps'}
        </small>
      </span>
    </p>
  );
}

function Dispatch({ card, earned }: { card: StampCard; earned: boolean }) {
  return (
    <div className="mail-note" aria-live="polite" aria-atomic="true">
      <h3>{card.title}</h3>
      <p>
        <strong>{card.task}</strong>
      </p>
      {earned ? (
        <blockquote>“{postscript(card)}”</blockquote>
      ) : (
        <p>
          {card.kind === 'boss'
            ? 'Do both in the same tour boss event and clear it.'
            : card.hint}
        </p>
      )}
    </div>
  );
}

/** Each page shows one course. Only the two practice stamps can be earned outside a tour. */
export default function Album({ view, onBack, onPlay }: AlbumProps) {
  const [card, change] = useState(() => firstPage(view));
  const { stamps } = view.save;
  const earned = stamps.includes(card.id);
  const home = view.screen === 'home';
  return (
    <div className="mail-book">
      <Address card={card} stamps={stamps} change={change} />
      <div className="mail-strip">
        {STAMP_KINDS.map((kind) => {
          const other = stampCard(card.world, kind);
          return (
            <Souvenir
              key={kind}
              card={other}
              selected={kind === card.kind}
              earned={stamps.includes(other.id)}
              fresh={
                view.screen === 'results' && view.newStamps.includes(other.id)
              }
              onPick={() => change(other)}
            />
          );
        })}
      </div>
      <div className="mail-body">
        <Dispatch card={card} earned={earned} />
        <div className="mail-guide">
          <p>
            Try both tasks in Quick play. In tours, clear each event with its
            task in order · flight, crash, boss.
          </p>
          <p>
            <span className="guide-run-key">
              {keyLabel(view.save.primaryKey)} or{' '}
            </span>
            left · flap / bounce
            <br />
            <span className="guide-run-key">
              {keyLabel(view.save.secondaryKey)} or{' '}
            </span>
            right · roll / BOOST
          </p>
        </div>
      </div>
      <div className="mail-bottom">
        <Bounty stamps={stamps} />
        <button className="table-link" onClick={onBack}>
          Scrapbook{' '}
          <b>
            {stamps.length}/{WORLDS.length * STAMP_KINDS.length}
          </b>
        </button>
        {home && (
          <button
            className="arcade-button"
            disabled={!view.ready}
            onClick={() => onPlay(card.world)}
          >
            Play here
          </button>
        )}
      </div>
    </div>
  );
}
