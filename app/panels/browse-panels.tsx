import { SurpriseButton } from '../quick/die';
import { Play, ChevronRight } from 'lucide-react';
import {
  RELICS,
  WORLDS,
  relicArt,
  relicById,
  type WorldId,
} from '@/lib/game/content';
import { unlockOrder } from '@/lib/game/equipment/unlocks';
import type { SaveData } from '@/lib/game/storage';

/** Quick play in any world, reachable without starting a tour. */
export function LevelsPanel({
  ready,
  onPlay,
  onSurprise,
}: {
  ready: boolean;
  onSurprise: () => void;
  onPlay: (world: WorldId) => void;
}) {
  return (
    <>
      <div className="browse-shuffle">
        <p className="browse-intro">Quick play · {WORLDS.length} worlds</p>
        <SurpriseButton onClick={onSurprise} disabled={!ready} />
      </div>
      <SceneGrid ready={ready} pick={onPlay} />
    </>
  );
}

/** Use the same illustrated world selector for instant launches and manual setups. */
export function SceneGrid({
  ready,
  pick,
  choose = false,
}: {
  ready: boolean;
  pick: (world: WorldId) => void;
  choose?: boolean;
}) {
  const Icon = choose ? ChevronRight : Play;
  return (
    <div className="level-browser">
      {WORLDS.map((world) => (
        <button
          key={world.id}
          data-world={world.id}
          disabled={!ready}
          aria-label={(choose ? 'Choose ' : 'Play ') + world.name}
          onClick={() => pick(world.id)}
        >
          <img
            src={'/arcade/cards/' + world.id + '.webp'}
            alt=""
            width={420}
            height={280}
            decoding="async"
            loading="lazy"
          />
          <span>
            <b>{world.name}</b>
            <Icon size={16} fill={choose ? 'none' : 'currentColor'} />
          </span>
        </button>
      ))}
    </div>
  );
}

function availability(position: number) {
  if (position < 0) return 'Available in tours';
  return position === 0 ? 'Next launch' : `Locked · #${position + 1} in line`;
}

/** Queue position counts cards. A launch can earn two at once. */
function UpgradeEntry({
  relic,
  position,
}: {
  relic: (typeof RELICS)[number];
  position: number;
}) {
  return (
    <article className={position < 0 ? '' : 'is-locked'}>
      <img
        src={relicArt(relic.id)}
        alt=""
        width={64}
        height={64}
        loading="lazy"
      />
      <div>
        <h4>{relic.name}</h4>
        <p>{relic.description}</p>
        <small>{availability(position)}</small>
      </div>
    </article>
  );
}

/** The two catalogue sections, split by whether an item is spent or passive. */
function UpgradeSection({
  active,
  queue,
}: {
  active: boolean;
  queue: string[];
}) {
  return (
    <section className="upgrade-library">
      <h3>
        {active ? 'Abilities' : 'Perks'}
        <small>
          {active
            ? 'Air trick + ground power'
            : 'Work automatically when equipped'}
        </small>
      </h3>
      <div className="upgrade-catalogue">
        {RELICS.filter((r) => (r.category === 'active') === active).map((r) => (
          <UpgradeEntry key={r.id} relic={r} position={queue.indexOf(r.id)} />
        ))}
      </div>
    </section>
  );
}

/** A fresh personal Tour takes its pool from this shelf exactly once. */
export function UpgradesPanel({ save }: { save: SaveData }) {
  const queue = unlockOrder.filter((id) => !save.unlocked.includes(id));
  const next = queue[0];
  return (
    <>
      <h3>
        {save.unlocked.length} of {RELICS.length} unlocked
        {next && <small>Next launch · {relicById(next).name}</small>}
      </h3>
      {next && (
        <p className="upgrade-earn">
          {queue.length > 1
            ? 'Launch for one card. Bounce, catch or send a rider to earn a second.'
            : 'Launch for the last card.'}
          {queue.includes('lucky') && (
            <> Miss the jump? Unlock {relicById('lucky').name} once.</>
          )}
        </p>
      )}
      <p className="browse-intro">
        Play a tour. Clear an event. Pick an upgrade. New Tours draw from this
        collection. Saved Tours keep their pool. Daily draws from all{' '}
        {RELICS.length}. Quick and Free play borrow gear.
      </p>
      <UpgradeSection active queue={queue} />
      <UpgradeSection active={false} queue={queue} />
    </>
  );
}
