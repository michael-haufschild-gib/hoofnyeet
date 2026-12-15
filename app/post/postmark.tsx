import { ChevronRight, Stamp } from 'lucide-react';
import { WORLDS } from '@/lib/game/content';
import {
  STAMP_KINDS,
  stampById,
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
          <Cutout card={stampById(first)} />+{fresh.length}
        </>
      ) : (
        <>
          <Stamp size={16} /> Stamps
        </>
      )}
    </button>
  );
}

/** Scrapbook shows the latest souvenir, or the first egg as a preview. */
export function AlbumLink({
  stamps,
  onOpen,
}: {
  stamps: StampId[];
  onOpen: () => void;
}) {
  return (
    <button className="mail-album" onClick={onOpen}>
      <Cutout card={stampById(stamps[stamps.length - 1] ?? 'farm:flight')} />
      <span>
        Stamp book <small>Win four new hats</small>
      </span>
      <b>
        {stamps.length}/{WORLDS.length * STAMP_KINDS.length}
      </b>
      <ChevronRight size={23} />
    </button>
  );
}
