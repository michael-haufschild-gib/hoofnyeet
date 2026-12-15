import { SurpriseButton } from '../quick/die';
import { Play, ChevronRight } from 'lucide-react';
import { RELICS, WORLDS, relicArt, type WorldId } from '@/lib/game/content';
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

/** One catalogue entry, greyed out until enough attempts have unlocked it. */
function UpgradeEntry({
  relic,
  unlocked,
}: {
  relic: (typeof RELICS)[number];
  unlocked: boolean;
}) {
  return (
    <article className={unlocked ? '' : 'is-locked'}>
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
        <small>
          {unlocked ? 'Available in tours' : 'More attempts unlock this'}
        </small>
      </div>
    </article>
  );
}

/** The two catalogue sections, split by whether an item is spent or passive. */
function UpgradeSection({ active, save }: { active: boolean; save: SaveData }) {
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
          <UpgradeEntry
            key={r.id}
            relic={r}
            unlocked={save.unlocked.includes(r.id)}
          />
        ))}
      </div>
    </section>
  );
}

/** The full upgrade catalogue, showing what a tour could still offer. */
export function UpgradesPanel({ save }: { save: SaveData }) {
  return (
    <>
      <p className="browse-intro">
        Play a tour. Clear an event. Pick an upgrade.
      </p>
      <UpgradeSection active save={save} />
      <UpgradeSection active={false} save={save} />
    </>
  );
}
