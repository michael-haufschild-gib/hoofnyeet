import { MOVES } from '@/lib/game/equipment/second';
import { useLayoutEffect, useRef, useState } from 'react';
import { ScrollArea } from '@base-ui/react/scroll-area';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Play,
  Plus,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { FREE_PERKS } from '@/lib/game/catalogue/quick-play';
import {
  RELICS,
  SYNERGIES,
  relicArt,
  relicById,
  synergies,
  worldById,
  type WorldId,
  type Relic,
} from '@/lib/game/content';
import { SceneGrid } from '../panels/browse-panels';

type RelicKey = Relic['id'];
type Draft = [RelicKey, ...RelicKey[]];
type Borrow = (world: WorldId, ids: string[]) => void;
const powers = RELICS.filter((r) => r.ability);

function matches(id: RelicKey, chosen: Draft) {
  return SYNERGIES.some(
    (s) =>
      s.items.includes(id) &&
      s.items.every((item) => item === id || chosen.includes(item)),
  );
}

function Selection({
  items,
  chosen,
  toggle,
}: {
  items: typeof RELICS;
  chosen: Draft;
  toggle: (id: RelicKey) => void;
}) {
  return (
    <div className="extras-grid">
      {items.map((r) => {
        const active = chosen.includes(r.id);
        const bonus = matches(r.id, chosen);
        const locked = !r.ability && !active && chosen.length === 4;
        return (
          <button
            key={r.id}
            type="button"
            tabIndex={0}
            className="extra-choice"
            data-power={!!r.ability || undefined}
            data-match={bonus || undefined}
            aria-pressed={active}
            aria-label={r.name}
            title={r.description}
            disabled={locked}
            onClick={() => toggle(r.id)}
          >
            <img
              src={relicArt(r.id)}
              alt=""
              loading="lazy"
              width="60"
              height="60"
            />
            <span>
              <b>{r.name}</b>
              <small>
                {r.ability
                  ? MOVES[r.ability].flight + ' · ' + MOVES[r.ability].crash
                  : r.description}
              </small>
            </span>
            {active ? (
              <Check aria-hidden="true" />
            ) : bonus ? (
              <Sparkles aria-hidden="true" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function pageExtras(view: HTMLDivElement | null) {
  if (!view) return;
  if (!view.hasAttribute('data-overflow-y-end')) {
    view.scrollTop = 0;
    return;
  }
  // Start at the first clipped row so even a short landscape screen sees each card.
  const edge = view.scrollTop + view.clientHeight;
  const next = Array.from(
    view.querySelectorAll<HTMLElement>('h3, .extra-choice'),
  ).find((card) => card.offsetTop + card.offsetHeight > edge);
  const target = next ? next.offsetTop - 7 : view.scrollHeight;
  // A large text setting can make one card taller than the viewport.
  view.scrollTop = target > view.scrollTop + 1 ? target : edge;
}

function ExtrasShelf({
  chosen,
  setPower,
  toggle,
}: {
  chosen: Draft;
  setPower: (id: RelicKey) => void;
  toggle: (id: RelicKey) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const powerHeading = useRef<HTMLHeadingElement>(null);
  const perkHeading = useRef<HTMLHeadingElement>(null);
  function jump(heading: HTMLHeadingElement | null) {
    if (!heading || !list.current) return;
    list.current.scrollTop = heading.offsetTop - 4;
    heading.focus({ preventScroll: true });
  }
  return (
    <ScrollArea.Root className="extras-shelf">
      <fieldset
        className="shelf-jumps"
        tabIndex={-1}
        aria-label="Pick a power and up to three perks"
      >
        <button
          type="button"
          tabIndex={0}
          onClick={() => jump(powerHeading.current)}
        >
          <Zap aria-hidden="true" />
          {powers.length} Powers
        </button>
        <button
          type="button"
          tabIndex={0}
          onClick={() => jump(perkHeading.current)}
        >
          <Sparkles aria-hidden="true" />
          {FREE_PERKS.length} Perks
        </button>
        <button
          type="button"
          tabIndex={0}
          className="shelf-page"
          onClick={() => pageExtras(list.current)}
        >
          <span>
            More <ArrowDown aria-hidden="true" />
          </span>
          <span>
            Top <ArrowUp aria-hidden="true" />
          </span>
        </button>
      </fieldset>
      <section className="shelf-window" aria-label="Powers and perks">
        <ScrollArea.Viewport ref={list} className="extras-list">
          <ScrollArea.Content>
            <h3 ref={powerHeading} tabIndex={-1}>
              2. Pick a power <small>Air + ground</small>
            </h3>
            <Selection items={powers} chosen={chosen} toggle={setPower} />
            <h3 ref={perkHeading} tabIndex={-1}>
              Add up to three perks <small>{chosen.length - 1} / 3</small>
            </h3>
            <Selection items={FREE_PERKS} chosen={chosen} toggle={toggle} />
          </ScrollArea.Content>
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar className="shelf-track">
          <ScrollArea.Thumb className="shelf-thumb" />
        </ScrollArea.Scrollbar>
      </section>
    </ScrollArea.Root>
  );
}

function Pocket({
  id,
  remove,
}: {
  id: RelicKey | undefined;
  remove: (id: RelicKey) => void;
}) {
  if (!id)
    return (
      <span className="empty-pocket">
        <Plus aria-hidden="true" />
      </span>
    );
  const label = relicById(id).name;
  return (
    <button
      className="in-pocket"
      tabIndex={0}
      aria-label={'Remove ' + label}
      title={label}
      onClick={() => remove(id)}
    >
      <img src={relicArt(id)} width="52" height="52" alt="" />
      <X aria-hidden="true" />
    </button>
  );
}

function Ticket({
  world,
  chosen,
  back,
  play,
  remove,
}: {
  world: WorldId;
  chosen: Draft;
  back: () => void;
  play: () => void;
  remove: (id: RelicKey) => void;
}) {
  const power = chosen[0];
  const links = synergies(chosen);
  return (
    <aside className="free-ticket">
      <button
        aria-label="Change scene"
        tabIndex={0}
        className="ticket-scene"
        onClick={back}
      >
        <img src={'/arcade/cards/' + world + '.webp'} alt="" />
        <span>
          <ArrowLeft strokeWidth={3} aria-hidden="true" />
          {worldById(world).name}
        </span>
      </button>
      <div className="ticket-pockets">
        <img
          src={relicArt(power)}
          alt={relicById(power).name}
          width="50"
          height="50"
        />
        {[1, 2, 3].map((n) => (
          <Pocket key={n} id={chosen[n]} remove={remove} />
        ))}
      </div>
      <output className="ticket-bonus">
        {links.length
          ? links.map((s) => (
              <span key={s.id}>
                <b>{s.name}</b> {s.effect}
              </span>
            ))
          : chosen.length === 4
            ? 'Tap a perk to swap it out.'
            : 'Match the sparkles for a bonus.'}
      </output>
      <button
        onClick={play}
        tabIndex={0}
        className="arcade-button start-button"
        aria-label="Play"
      >
        <Play fill="currentColor" aria-hidden="true" />
        Play
      </button>
    </aside>
  );
}

// WebKit skips buttons without an explicit tabIndex after a section jump.
// Announce the extras shortcuts on entry. On return, put focus back
// on the chosen postcard, even when it had scrolled out of the list.
function useSceneFocus(
  world: WorldId | undefined,
  last: { current: WorldId | undefined },
) {
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = frame.current;
    if (!root) return;
    if (root.parentElement) root.parentElement.scrollTop = 0;
    if (world)
      root
        .querySelector<HTMLElement>('.shelf-jumps')
        ?.focus({ preventScroll: true });
    else if (last.current)
      root
        .querySelector<HTMLElement>('[data-world="' + last.current + '"]')
        ?.focus();
  }, [world, last]);

  return frame;
}

function selectPerk(held: RelicKey[], id: RelicKey) {
  if (held.includes(id)) return held.filter((p) => p !== id);
  return held.length < 3 ? [...held, id] : held;
}

/** A local draft survives switching scenes. Nothing is spent until Play. */
export function FreePlay({
  onPlay,
  ready,
}: {
  onPlay: Borrow;
  ready: boolean;
}) {
  const [world, setWorld] = useState<WorldId>();
  const [power, setPower] = useState<RelicKey>('spring');
  const [perks, setPerks] = useState<RelicKey[]>([]);
  const last = useRef<WorldId | undefined>(undefined);
  const frame = useSceneFocus(world, last);
  if (!world)
    return (
      <div ref={frame} className="pick-scene">
        <h3>
          1. Pick a scene <small>Next up · Extras</small>
        </h3>
        <SceneGrid ready={ready} pick={setWorld} choose />
      </div>
    );
  const chosen: Draft = [power, ...perks];
  const toggle = (id: RelicKey) => setPerks((held) => selectPerk(held, id));
  return (
    <div ref={frame} className="pick-extras">
      <ExtrasShelf chosen={chosen} setPower={setPower} toggle={toggle} />
      <Ticket
        world={world}
        chosen={chosen}
        back={() => {
          last.current = world;
          setWorld(undefined);
        }}
        play={() => {
          if (ready) onPlay(world, [...perks, power]);
        }}
        remove={toggle}
      />
    </div>
  );
}
