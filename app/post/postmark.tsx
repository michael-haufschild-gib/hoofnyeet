import { ChevronRight, Stamp } from 'lucide-react';
import { WORLDS } from '@/lib/game/content';
import {
  STAMP_KINDS,
  STAMP_REWARDS,
  stampById,
  stampTotals,
  type StampCard,
  type StampId,
} from '@/lib/game/catalogue/mastery';

/** A world's whole sheet costs one request, even with three fresh stamps. */
export function Cutout({ card }: { card: StampCard }) {
  return (
    <span aria-hidden="true" className="mail-cutout" data-kind={card.kind}>
      <img
        alt=""
        width={672}
        height={224}
        src={'/arcade/post/' + card.world + '.webp'}
      />
    </span>
  );
}

/** The book shares the scorecard link row with replay and sharing. */
export function Postmark({
  fresh,
  onOpen,
}: {
  fresh: StampId[];
  onOpen: () => void;
}) {
  const first = fresh[0];
  return (
    <button
      className="mail-receipt"
      data-new={!!first}
      onClick={onOpen}
      aria-label={first ? 'Stamp book, ' + fresh.length + ' new' : 'Stamp book'}
    >
      {first ? (
        <>
          <Cutout card={stampById(first)} />
          <span>
            +{fresh.length} {fresh.length === 1 ? 'stamp' : 'stamps'}
          </span>
        </>
      ) : (
        <>
          <Stamp size={16} /> Stamps
        </>
      )}
    </button>
  );
}

/** Same collection progress on the scrapbook link and inside the book. */
export function stampPrize(stamps: StampId[]) {
  const totals = stampTotals(stamps);
  const pending = STAMP_REWARDS.filter((r) => totals[r.field] < r.needed);
  const next = pending[0];
  const count = STAMP_REWARDS.length - pending.length;
  const hats = count + '/' + STAMP_REWARDS.length + ' hats';
  const kind = next?.field === 'boss' ? 'boss stamps' : 'stamps';
  const progress = next
    ? `${totals[next.field]}/${next.needed} ${kind}`
    : 'All hats delivered!';
  return { next, hats, progress };
}

/** Scrapbook shows the latest souvenir, or the first egg as a preview. */
export function AlbumLink({
  stamps,
  onOpen,
}: {
  stamps: StampId[];
  onOpen: () => void;
}) {
  const { hats, progress } = stampPrize(stamps);
  return (
    <button className="mail-album" onClick={onOpen}>
      <Cutout card={stampById(stamps[stamps.length - 1] ?? 'farm:flight')} />
      <span>
        Stamp book{' '}
        <small>
          {hats} · {progress}
        </small>
      </span>
      <b>
        {stamps.length}/{WORLDS.length * STAMP_KINDS.length}
      </b>
      <ChevronRight size={23} />
    </button>
  );
}
