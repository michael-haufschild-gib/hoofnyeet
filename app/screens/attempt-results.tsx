import { relicById } from '@/lib/game/content';
import { judged } from '@/lib/game/acts/jury';
import { Postmark } from '../post/postmark';
import type { StampId } from '@/lib/game/catalogue/mastery';
import { SurpriseButton } from '../quick/die';
import type { JudgeControls } from '../scoreboard/geese';
import { CurtainCall } from '../scoreboard/curtain-call';
import { missingSkill } from '../arcade/skill-progress';
import { missingBadges } from '../arcade/crowd';
import { ChevronRight, MoveRight, Play, RotateCcw, Share2 } from 'lucide-react';
import { RoutineVerdict } from '../performance';
import { ResultSummary, type SummaryProps } from '../scoreboard/summary';
import { RetryTip } from '../scoreboard/retry-tip';
import { hatAsset, hatById, type PonyId } from '@/lib/game/catalogue/cosmetics';
import type { GameState, Hat } from '@/lib/game/simulation';
import { canKeepLoadout, type RunState } from '@/lib/game/run';
import { avoidRepeatedSubmit } from './shell-actions';

type Goal = SummaryProps['goal'];

/** Why the event was not cleared, when the attempt fell short. */
function ResultReason({
  game,
  run,
  goal,
}: {
  game: GameState;
  run: RunState;
  goal: Goal;
}) {
  const shortfall =
    game.failed || run.status === 'briefing' || run.status === 'lost';
  if (!shortfall) return null;
  return <p className="result-reason">{reasonText(game, goal)}</p>;
}

/** When the judges occupy the coach's slot, keep the controls beside the miss. */
function missingHits(game: GameState, hits: number) {
  const need = `${hits} more boss hit${hits === 1 ? '' : 's'}`;
  if ((game.contentVersion ?? 0) >= 8) return need + ' (BOUNCE)';
  if (!judged(game.routine)) return need;
  const crew = game.crew?.team.length || game.wreck?.show?.volunteers;
  return need + (crew ? ' (try CALL)' : ' (ROLL + CALL)');
}

/** The sentence inside the shortfall note. */
function reasonText(game: GameState, goal: Goal) {
  if (game.failed)
    return game.failureReason || 'The trampoline went untroubled.';
  if (!goal) return '';
  if (goal.skill) return missingSkill(game, goal);
  const needs: string[] = [];
  const hits = goal.bossHits - game.bossHits;
  if (hits > 0) needs.push(missingHits(game, hits));
  if (game.havoc < goal.havoc)
    needs.push(`${goal.havoc - game.havoc} more havoc`);
  if (game.distance < goal.distance) needs.push(`Reach ${goal.distance} m`);
  const crowd = missingBadges(game, goal.badges);
  if (crowd) needs.push(crowd);
  return needs.join(' · ');
}

/** Gear expands future personal draws. Only the hat opens the wardrobe. */
function UnlockNote({
  newHats,
  newGear,
  onWardrobe,
}: Pick<ResultProps, 'newHats' | 'newGear' | 'onWardrobe'>) {
  const latest = newHats[newHats.length - 1];
  if (!latest && !newGear.length) return null;
  const more = newHats.length > 1 ? ` +${newHats.length - 1}` : '';
  return (
    <div className="result-unlocks">
      {latest && (
        <button
          className="unlock-note"
          onClick={onWardrobe}
          aria-label={hatById(latest).name + ' unlocked' + more}
        >
          <img src={hatAsset(latest)} width={23} height={23} alt="" />
          <span>
            {hatById(latest).name}
            <span> unlocked</span>
            {more}
          </span>
          <ChevronRight size={13} />
        </button>
      )}
      {newGear.length > 0 && (
        <p className="gear-note">
          <strong>New Tours may offer</strong>
          {newGear.map((id) => (
            <span key={id}>{relicById(id).name}</span>
          ))}
        </p>
      )}
    </div>
  );
}

/** Quick reuses this exact course or rolls a fresh one with borrowed gear. */
function MainAction({
  run,
  onNext,
  onRetry,
  onAgain,
  onKeep,
}: Pick<ResultProps, 'run' | 'onNext' | 'onRetry' | 'onAgain'> & {
  onKeep?: () => void;
}) {
  if (run.mode === 'quick')
    return (
      <button
        onKeyDown={avoidRepeatedSubmit}
        className="start-button arcade-button"
        onClick={onAgain}
        aria-label="AGAIN"
        title="Same world and gear"
      >
        <RotateCcw size={18} />
        <span>
          AGAIN <small>Same world + gear</small>
        </span>
      </button>
    );
  if (run.status === 'pitstop') {
    return (
      <>
        <button
          onKeyDown={avoidRepeatedSubmit}
          className="start-button arcade-button"
          aria-label="NEXT"
          aria-describedby={onKeep ? 'pick-perk' : undefined}
          onClick={onNext}
        >
          <span>NEXT{onKeep && <small id="pick-perk">Pick a perk</small>}</span>
          <MoveRight size={20} />
        </button>
        {onKeep && (
          <button
            onKeyDown={avoidRepeatedSubmit}
            className="arcade-button keep-kit"
            aria-label="KEEP KIT"
            aria-describedby="skip-pick"
            onClick={onKeep}
          >
            <span>
              KEEP KIT <small id="skip-pick">Skip free pick</small>
            </span>
          </button>
        )}
      </>
    );
  }
  if (run.status === 'briefing') {
    return (
      <button
        onKeyDown={avoidRepeatedSubmit}
        className="start-button arcade-button"
        onClick={onRetry}
      >
        TRY AGAIN <RotateCcw size={18} />
      </button>
    );
  }
  return (
    <button
      onKeyDown={avoidRepeatedSubmit}
      className="start-button arcade-button"
      onClick={onAgain}
    >
      PLAY AGAIN <RotateCcw size={18} />
    </button>
  );
}

interface ResultProps extends SummaryProps {
  controls?: JudgeControls;
  newHats: Hat[];
  newGear: string[];
  newStamps: StampId[];
  onStamps: () => void;
  notice: string;
  onWardrobe: () => void;
  onMic: () => void;
  onNext: () => void;
  onKeep: () => void;
  onRetry: () => void;
  onAgain: () => void;
  onSurprise: () => void;
  onReplay: () => void;
  onShare: () => void;
  pony: PonyId;
}

function ResultOverview(props: ResultProps) {
  const { game, run, goal, notice } = props;
  return (
    <div className="result-overview">
      <ResultSummary {...props} />
      <ResultReason game={game} run={run} goal={goal} />
      <UnlockNote {...props} />
      {notice && <output className="inline-notice">{notice}</output>}
    </div>
  );
}

/** The post-attempt scorecard and the ways onward from it. */
export function AttemptResults(props: ResultProps) {
  const {
    game,
    run,
    newBest,
    newTourBest,
    pony,
    onMic,
    onNext,
    onRetry,
    onAgain,
    onReplay,
    onShare,
  } = props;
  const speaker = game.outfit?.ponyId ?? pony;
  const keep = canKeepLoadout(run);
  return (
    <div className="verdict-stage">
      <CurtainCall
        key={game.round + '-' + speaker}
        pony={speaker}
        run={run}
        gentle={props.gentle}
        game={game}
        champion={
          newBest ||
          props.newQuickBest ||
          newTourBest ||
          (run.status === 'won' && run.mode !== 'quick')
        }
        onMic={onMic}
      />
      <section className="result-screen" aria-label="Attempt results">
        <div className="result-content">
          <ResultOverview {...props} />
          {judged(game.routine) ? (
            <RoutineVerdict
              game={game}
              goal={props.goal}
              controls={props.controls}
            />
          ) : (
            <RetryTip game={game} goal={props.goal} status={run.status} />
          )}
        </div>
        <div
          className={
            run.mode === 'quick' || keep
              ? 'result-main-actions quick-options'
              : 'result-main-actions'
          }
        >
          {run.mode === 'quick' && (
            <SurpriseButton quick onClick={props.onSurprise} />
          )}
          <MainAction
            run={run}
            onNext={onNext}
            onKeep={keep ? props.onKeep : undefined}
            onRetry={onRetry}
            onAgain={onAgain}
          />
        </div>
        <div className="result-links">
          <button onClick={onReplay}>
            <Play size={14} /> Replay
          </button>
          <Postmark fresh={props.newStamps} onOpen={props.onStamps} />
          <button onClick={onShare}>
            <Share2 size={15} /> Share
          </button>
        </div>
      </section>
    </div>
  );
}
