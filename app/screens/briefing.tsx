import { holdRun } from '@/lib/game/session/gallop';
import { avoidRepeatedSubmit } from './shell-actions';
import { lessonTarget } from '../arcade/crowd';
import { hasDeal, QuickLedger } from '../quick/gear';
import { Check, Heart, MoveRight, Skull, Trophy } from 'lucide-react';
import type { CSSProperties } from 'react';
import { feud, LocalCast } from '../tour/feud';
import { CampaignPicker, CampaignRoute } from '../campaign-route';
import { CHALLENGE_RULES } from '@/lib/game/catalogue/challenge-rules';
import type { Campaign } from '@/lib/game/campaign';
import { objective, type RunState } from '@/lib/game/run';
import { campaignStep, pairChoices } from '@/lib/game/campaign';
import { stopNames } from '../tour/stop-names';
import type { WorldDefinition, WorldId } from '@/lib/game/content';

/** The route step the run is on, or `null` before a run exists. */
type Route = ReturnType<typeof campaignStep> | null;
/** This event's clearing requirements, or `null` before a run exists. */
type Goal = ReturnType<typeof objective> | null;

function RouteChoice({
  run,
  count,
  ready,
  campaign,
  onPick,
}: {
  run: RunState;
  count: number;
  ready: boolean;
  campaign: Campaign | undefined;
  onPick: (mask: number) => void;
}) {
  const options = pairChoices(run);
  const switchable = options.length > 0;
  return (
    <div className={switchable ? 'route-choice switchable' : 'route-choice'}>
      <h2 aria-live="polite">
        {run.target === undefined
          ? stopHeading(count, campaign)
          : run.target > 0
            ? `Beat ${run.target.toLocaleString()} points`
            : 'Same course. Your turn.'}
      </h2>
      {switchable && (
        <fieldset className="level-pairs" aria-label="Level pair">
          {options.map(({ mask, worlds }) => {
            const label = worlds.map(({ id }) => stopNames[id]).join(' + ');
            return (
              <button
                key={mask}
                type="button"
                disabled={!ready}
                aria-pressed={mask === (run.pairs ?? 0)}
                aria-controls="course-pair"
                onClick={() => onPick(mask)}
              >
                <Check size={16} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </fieldset>
      )}
    </div>
  );
}

/** Headline above the level cards, which differs when the route is forced. */
function stopHeading(worldCount: number, campaign: Campaign | undefined) {
  if (worldCount === 1) return 'Next stop';
  if (campaign === 'grand') return 'Choose your first stop';
  return 'Choose your level';
}

/** Explains a modified daily or a non-standard rule set, when either applies. */
function RuleNote({ run }: { run: RunState }) {
  const rule = run.updatedDaily
    ? 'Your saved daily continues as a tour.'
    : run.rules !== 'standard'
      ? CHALLENGE_RULES.find((entry) => entry.id === run.rules)?.detail
      : '';
  if (!rule && !run.previousPoints) return null;
  return (
    <p className="rule-description">
      {rule}
      {run.previousPoints &&
        ' Older points kept. No new tour best or challenge link.'}
    </p>
  );
}

const conditions: Record<WorldId, string> = {
  farm: 'Still air',
  candy: 'Tailwind',
  carnival: 'Headwind',
  office: 'Heavy gravity',
  moon: 'Low gravity',
  afterlife: 'Floaty tailwind',
  reef: 'Buoyant current',
  feast: 'Heavy tailwind',
  jurassic: 'Tar headwind',
  opera: 'Volcanic lift',
  gut: 'Gut rush',
  clock: 'Slow descent',
  glue: 'Slippery lift',
  chapel: 'Bridal tailwind',
  vault: 'Heavy gravity',
  radio: 'Light headwind',
  hatchery: 'Boot up the arse',
  uranus: 'Low gravity',
  morgue: 'Ski lift',
  flume: 'Fast stream',
  aviary: 'Crosswind',
  crypt: 'Heavy drop',
  noon: 'Headwind',
  nebula: 'Long float',
};

/** One selectable level, tinted with the world's own colour. */
function RouteCard({
  world,
  ready,
  run,
  onPlay,
}: {
  world: WorldDefinition;
  ready: boolean;
  run: RunState;
  onPlay: () => void;
}) {
  const story = feud(run, world.id);
  return (
    <button
      className="route-card"
      onKeyDown={avoidRepeatedSubmit}
      aria-label={`Play ${world.name}`}
      aria-describedby={`level-${world.id} plot-${world.id}`}
      disabled={!ready}
      style={
        {
          '--route-color': world.color,
          '--route-focus': world.id === 'farm' ? '100%' : '46%',
        } as CSSProperties
      }
      onClick={onPlay}
    >
      <div className="route-picture" id={`level-${world.id}`}>
        <img
          src={'/arcade/cards/' + world.id + '.webp'}
          alt=""
          width={420}
          height={280}
        />
        <LocalCast rival={story?.rival} world={world.id} />
        <span>{conditions[world.id]}</span>
      </div>
      <div className="route-copy">
        <h3>{world.name}</h3>
        <p id={`plot-${world.id}`}>{story?.line ?? world.description}</p>
        <span className="route-boss">
          <Skull size={14} />
          {world.boss}
        </span>
        <span className="route-go">
          {story?.action ?? 'Play here'} <MoveRight size={17} />
        </span>
      </div>
    </button>
  );
}

/** The reward line under the cards: a boss bonus on the grand tour, else the target. */
function RouteFootnoteReward({
  run,
  route,
  goal,
}: {
  run: RunState;
  route: Route;
  goal: Goal;
}) {
  if (run.mode === 'quick') return <>Distance × 10 + style + havoc</>;
  if (goal?.skill)
    return (
      <>
        {goal.distance} m · {lessonTarget(goal)}
      </>
    );
  if (route?.campaign === 'grand' && run.rules !== 'uninsured') {
    return (
      <>
        <Skull size={14} /> Boss clear: +1 try
      </>
    );
  }
  return <>{`${goal?.distance} m → choose an upgrade`}</>;
}

function RouteFootnote({
  run,
  route,
  goal,
  tourBest,
}: {
  run: RunState;
  route: Route;
  goal: Goal;
  tourBest: number;
}) {
  return (
    <div className="route-footnote">
      <span>
        <RouteFootnoteReward run={run} route={route} goal={goal} />
      </span>
      {!!tourBest && (
        <span className="tour-record" aria-label="Tour personal best">
          <Trophy size={14} /> Best {tourBest.toLocaleString()}
        </span>
      )}
      {run.target !== undefined && (
        <span>
          {holdRun(run) ? 'Hold to run' : 'Tap to run'}
          {run.contentVersion >= 11 && ' · JUMP or YEET on green'}
        </span>
      )}
      {run.mode !== 'quick' && (
        <span>
          <Heart size={14} /> {run.insurance}{' '}
          {run.insurance === 1 ? 'try' : 'tries'}
        </span>
      )}
    </div>
  );
}

/** The between-events screen where the player picks the next level. */
export function Briefing({
  run,
  route,
  goal,
  worlds,
  ready,
  tourBest,
  onSelectCampaign,
  onSwitchPair,
  onPlayWorld,
}: {
  run: RunState;
  route: Route;
  goal: Goal;
  worlds: WorldDefinition[];
  ready: boolean;
  tourBest: number;
  onSelectCampaign: (campaign: Campaign) => void;
  onSwitchPair: (mask: number) => void;
  onPlayWorld: (world: WorldId) => void;
}) {
  return (
    <div className="planning-screen">
      <div className="event-heading route-heading">
        <CampaignPicker run={run} onChange={onSelectCampaign} />
        <span className="eyebrow">
          {run.mode === 'quick' ? (
            'QUICK PLAY'
          ) : (
            <>
              {run.mode === 'daily' ? 'DAILY · ' : ''}ACT{' '}
              {(route?.act ?? 0) + 1} / 3 · EVENT {run.stage + 1} /{' '}
              {route?.events}
            </>
          )}
        </span>
        <RouteChoice
          run={run}
          count={worlds.length}
          ready={ready}
          campaign={route?.campaign}
          onPick={onSwitchPair}
        />
        <RuleNote run={run} />
        <CampaignRoute run={run} />
      </div>
      <div
        id="course-pair"
        aria-live="polite"
        className={`route-grid ${worlds.length === 1 ? 'is-single' : ''}`}
      >
        {worlds.map((world) => (
          <RouteCard
            key={world.id}
            world={world}
            ready={ready}
            run={run}
            onPlay={() => onPlayWorld(world.id)}
          />
        ))}
      </div>
      <RouteFootnote run={run} route={route} goal={goal} tourBest={tourBest} />
      {hasDeal(run) && (
        <details className="route-gear">
          <summary>See borrowed gear</summary>
          <QuickLedger run={run} />
        </details>
      )}
    </div>
  );
}
