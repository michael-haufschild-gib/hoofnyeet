import { ScrollArea } from '@base-ui/react/scroll-area';
import { UpNext } from '../arcade/crowd';
import type { RefObject } from 'react';
import {
  ChevronRight,
  Coins,
  Heart,
  MoveRight,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { CampaignRoute } from '../campaign-route';
import { insuranceCapacity } from '@/lib/game/catalogue/challenge-rules';
import { relicArt, relicById } from '@/lib/game/content';
import {
  canKeepLoadout,
  canReroll,
  objective,
  pitOffer,
  price,
  rerollHint,
  type RunState,
} from '@/lib/game/run';
import { campaignStep } from '@/lib/game/campaign';

type Route = ReturnType<typeof campaignStep> | null;
type Changes = ReturnType<typeof pitOffer>;

/** Whether an offer is affordable, already owned, or free on this stop. */
function offerLocked(run: RunState, id: string, build: string[]) {
  return (
    build.includes(id) ||
    (run.rewardTaken && run.salvage < price(run, 'equipment'))
  );
}

/** The call to action on an offer, which changes once the free pick is spent. */
function offerPrice(
  run: RunState,
  id: string,
  build: string[],
  changes: Changes,
) {
  if (build.includes(id)) return '✓ EQUIPPED';
  if (run.rewardTaken) return `${price(run, 'equipment')} salvage`;
  if (relicById(id).category === 'active') {
    return `Replaces ${relicById(run.ability).name}`;
  }
  return changes.replacements.length ? 'Choose a swap →' : 'Choose →';
}

/** At a full rack, show which old perk to keep to get the advertised bonus. */
function gainLabel(pair: Changes['gained'][number], slots: readonly string[]) {
  const keep = pair.items.find((card) => slots.includes(card));
  return keep ? `Keep ${relicById(keep).name} → ${pair.effect}` : pair.effect;
}

/** The synergies an offer would open or close against the current build. */
function OfferPairs({ changes }: { changes: Changes }) {
  if (changes.gained.length === 0 && changes.lost.length === 0) return null;
  return (
    <div className="offer-pairs">
      {changes.gained.map((c) => (
        <span className="synergy-opportunity" key={c.id} title={c.name}>
          <Sparkles size={14} aria-hidden="true" />{' '}
          {gainLabel(c, changes.replacements)}
        </span>
      ))}
      {changes.lost.map((c) => (
        <span
          className="synergy-opportunity loses-pair"
          key={c.id}
          title={c.name}
        >
          <span>Lose</span> {c.effect}
        </span>
      ))}
    </div>
  );
}

/** One perk or ability on offer at this stop. */
function RelicOffer({
  run,
  id,
  build,
  onChoose,
}: {
  run: RunState;
  id: string;
  build: string[];
  onChoose: (id: string, trigger: HTMLButtonElement) => void;
}) {
  const relic = relicById(id);
  const active = relic.category === 'active';
  const changes = pitOffer(run, id);
  return (
    <button
      className={`relic-card ${build.includes(id) ? 'chosen' : ''}`}
      disabled={offerLocked(run, id, build)}
      onClick={(event) => onChoose(id, event.currentTarget)}
    >
      <div className="relic-art">
        <img src={relicArt(id)} width={130} height={115} alt="" />
      </div>
      <h3>{relic.name}</h3>
      <p>{changes.description}</p>
      <OfferPairs changes={changes} />
      <b>
        {offerPrice(run, id, build, changes)}
        {active && run.rewardTaken && !build.includes(id) && (
          <small className="offer-replacement">
            Replaces {relicById(run.ability).name}
          </small>
        )}
      </b>
    </button>
  );
}

/** Salvage purchases: an extra try, or a fresh set of offers. */
function PitStopShop({
  run,
  shopRef,
  onInsurance,
  onReroll,
}: {
  run: RunState;
  shopRef: RefObject<HTMLDivElement | null>;
  onInsurance: () => void;
  onReroll: () => void;
}) {
  const free = canKeepLoadout(run)
    ? 'Keep kit skips the free pick.'
    : 'First pick free.';
  return (
    <div className="pitstop-shop" ref={shopRef}>
      <button
        disabled={
          run.insurance >= insuranceCapacity(run.rules) ||
          run.salvage < price(run, 'insurance')
        }
        onClick={onInsurance}
      >
        <Heart size={15} /> Extra try · {price(run, 'insurance')}
      </button>
      <button disabled={!canReroll(run)} onClick={onReroll}>
        <RotateCcw size={15} /> Reroll · {price(run, 'reroll')}
      </button>
      <small>
        {run.rewardTaken
          ? 'Extra perks cost salvage. Continue when ready.'
          : `${free} ${rerollHint(run)}.`}
      </small>
    </div>
  );
}

/** The always-visible footer: salvage on hand, the shop toggle, and Continue. */
function PitStopTools({
  run,
  ready,
  shopping,
  onToggleShopping,
  onContinue,
}: {
  run: RunState;
  ready: boolean;
  shopping: boolean;
  onToggleShopping: () => void;
  onContinue: () => void;
}) {
  return (
    <div className="pitstop-tools">
      <span className="pocket-money">
        <Coins size={17} /> {run.salvage}
      </span>
      <button
        className="text-button"
        aria-label="Shop & reroll"
        aria-expanded={shopping}
        onClick={onToggleShopping}
      >
        <span>
          Shop<span className="shop-detail"> & reroll</span>
        </span>{' '}
        <ChevronRight size={15} />
      </button>
      {(run.rewardTaken || canKeepLoadout(run)) && (
        <button
          className="start-button arcade-button"
          title={
            run.rewardTaken
              ? undefined
              : 'Keep current gear and skip this free pick'
          }
          disabled={!ready}
          onClick={onContinue}
        >
          {run.rewardTaken ? 'CONTINUE' : 'KEEP KIT'} <MoveRight size={20} />
        </button>
      )}
    </div>
  );
}

function Equipped({ run, build }: { run: RunState; build: string[] }) {
  return (
    <div className="equipped-perks" aria-label="Equipped upgrades">
      <span>Equipped</span>
      {build.map((id) => (
        <span key={id} title={pitOffer(run, id).description}>
          <img src={relicArt(id)} alt="" width={26} height={26} />
          <span className="equipped-name">{relicById(id).name}</span>
        </span>
      ))}
    </div>
  );
}

function PitHeading({ run, route }: { run: RunState; route: Route }) {
  const next = objective({ ...run, stage: run.stage + 1 });
  const aim = run.contentVersion >= 10 && !next.boss && next.skill?.label;
  return (
    <div className="event-heading">
      <div className="pitstop-title">
        <span className="eyebrow">
          <span className={aim ? 'pit-clears' : undefined}>
            {run.stage + 1} / {route?.events} CLEARED
          </span>
          {aim && (
            <span className="pit-goal">
              Next <span>{next.distance} m + </span>
              {aim}
            </span>
          )}
        </span>
        <h2>{run.rewardTaken ? 'Ready to roll?' : 'Pick a perk'}</h2>
      </div>
      <CampaignRoute run={run} />
      <UpNext run={run} next={next} />
    </div>
  );
}

/** The between-events stop: take a perk, optionally shop, then continue. */
export function PitStop({
  run,
  route,
  build,
  ready,
  shopping,
  shopRef,
  onChooseOffer,
  onToggleShopping,
  onInsurance,
  onReroll,
  onContinue,
}: {
  run: RunState;
  route: Route;
  build: string[];
  ready: boolean;
  shopping: boolean;
  shopRef: RefObject<HTMLDivElement | null>;
  onChooseOffer: (id: string, trigger: HTMLButtonElement) => void;
  onToggleShopping: () => void;
  onInsurance: () => void;
  onReroll: () => void;
  onContinue: () => void;
}) {
  return (
    <section className="planning-screen pitstop" aria-label="Pit stop">
      <ScrollArea.Root className="pitstop-shelf">
        <ScrollArea.Viewport className="pitstop-content">
          <ScrollArea.Content className="pitstop-stock">
            <PitHeading run={run} route={route} />
            {shopping && (
              <PitStopShop
                run={run}
                shopRef={shopRef}
                onInsurance={onInsurance}
                onReroll={onReroll}
              />
            )}
            <div className="relic-offers">
              {!run.offers.length && (
                <p className="empty-rack">You’re wearing the entire shop.</p>
              )}
              {run.offers.map((id) => (
                <RelicOffer
                  key={id}
                  run={run}
                  id={id}
                  build={build}
                  onChoose={onChooseOffer}
                />
              ))}
            </div>
            <Equipped run={run} build={build} />
          </ScrollArea.Content>
        </ScrollArea.Viewport>
        {/* A focusable track keeps Android from retargeting a drag or tap
            to the nearest paid card. Keyboard users tab to the viewport. */}
        <ScrollArea.Scrollbar className="shelf-track" tabIndex={-1}>
          <ScrollArea.Thumb className="shelf-thumb" />
        </ScrollArea.Scrollbar>
      </ScrollArea.Root>
      <PitStopTools
        run={run}
        ready={ready}
        shopping={shopping}
        onToggleShopping={onToggleShopping}
        onContinue={onContinue}
      />
    </section>
  );
}
