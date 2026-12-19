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
  stageStamp,
  type StampCard,
  type StampId,
  type StampKind,
} from '@/lib/game/catalogue/mastery';
import { hatAsset, hatById } from '@/lib/game/catalogue/cosmetics';
import type { ViewState } from '@/lib/game/controller';
import { MOVES, signature } from '@/lib/game/equipment/second';
import { keyLabel } from '@/lib/game/session/bindings';
import { postscript } from './letters';
import { Cutout, stampPrize } from './postmark';
import './album.css';

type AlbumProps = {
  view: ViewState;
  onBack: () => void;
  onPlay: (world: WorldId) => void;
};

function pageForWorld(world: WorldId, stamps: StampId[]) {
  if (stampPrize(stamps).next?.field === 'boss')
    return stampCard(world, 'boss');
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
    if (run && run.mode !== 'quick') return stageStamp(run);
    return pageForWorld(game.world, stamps);
  }
  const last = stamps[stamps.length - 1];
  return pageForWorld(last ? stampById(last).world : 'farm', stamps);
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
    if (world) change(pageForWorld(world.id, stamps));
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
              /{STAMP_KINDS.length}
              {stamps.includes(stampCard(w.id, 'boss').id) && ' · Boss ✓'}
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

function Bounty({ view }: { view: ViewState }) {
  const { next, hats, progress } = stampPrize(view.save.stamps);
  const kind = next?.field === 'boss' ? 'one per world' : 'any kind';
  const won =
    view.screen === 'results'
      ? STAMP_REWARDS.filter(({ id }) => view.newHats.includes(id))
          .map(({ id }) => hatById(id).name)
          .join(' + ')
      : '';
  return (
    <p className="mail-prize">
      {next && <img src={hatAsset(next.id)} width={42} height={42} alt="" />}
      <span>
        {won && <strong>Won {won}!</strong>}
        {next ? 'Next hat · ' + hatById(next.id).name : progress}
        <small>{next ? progress + ' · ' + kind : 'One bloody head.'}</small>
      </span>
      <span className="mail-hats">{hats}</span>
    </p>
  );
}

/** Play here starts the spring kit. Results use the two pad names from that run. */
function Guide({ view, kind }: { view: ViewState; kind: StampKind }) {
  const move = view.screen === 'home' ? MOVES.spring : signature(view.game);
  const event = STAMP_KINDS.indexOf(kind) + 1;
  return (
    <div className="mail-guide">
      <p>
        Quick and Free play earn Flight &amp; Crash.{' '}
        {kind === 'boss'
          ? 'Boss stamps only on Tour or Daily bosses.'
          : `On Tour or Daily, clear event ${event} here.`}
      </p>
      <p>
        <span className="guide-run-key">
          {keyLabel(view.save, 'primary', { pair: view.keyPair })} or{' '}
        </span>
        Left · flap / bounce
        <br />
        <span className="guide-run-key">
          {keyLabel(view.save, 'secondary', { pair: view.keyPair })} or{' '}
        </span>
        Right ·{' '}
        {move
          ? move.air + ' spins / ' + move.ground + ' boosts'
          : 'roll / BOOST'}
      </p>
    </div>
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
            ? 'Do both in the same attempt and clear it.'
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
      <Bounty view={view} />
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
        <Guide view={view} kind={card.kind} />
        <div className="mail-bottom">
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
              {card.kind === 'boss' ? 'Practise both' : 'Play here'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
