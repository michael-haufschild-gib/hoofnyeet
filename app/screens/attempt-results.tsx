import { Postmark } from '../post/postmark';
import type { StampId } from '@/lib/game/catalogue/mastery';
import { SurpriseButton } from '../quick/die';
import { CurtainCall } from '../scoreboard/curtain-call';
import { missingSkill } from '../arcade/skill-progress';
import { missingBadges } from '../arcade/crowd';
import { ChevronRight, MoveRight, Play, RotateCcw, Share2 } from 'lucide-react';
import { RoutineVerdict } from '../performance';
import { ResultSummary, type SummaryProps } from '../scoreboard/summary';
import { RetryTip } from '../scoreboard/retry-tip';
import { hatAsset, hatById, type PonyId } from '@/lib/game/catalogue/cosmetics';
import type { GameState, Hat } from '@/lib/game/simulation';
import type { RunState } from '@/lib/game/run';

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

function judged(game: GameState) {
  return !!game.routine?.settled && game.routine.completed > 0;
}

/** When the judges occupy the coach's slot, keep the controls beside the miss. */
function missingHits(game: GameState, hits: number) {
  const need = `${hits} more boss hit${hits === 1 ? '' : 's'}`;
  if (!judged(game)) return need;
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

/** Shortcut into the wardrobe when this attempt unlocked a hat. */
function UnlockNote({ hats, onOpen }: { hats: Hat[]; onOpen: () => void }) {
  const latest = hats[hats.length - 1];
  if (!latest) return null;
  return (
    <button className="unlock-note" onClick={onOpen}>
      <img src={hatAsset(latest)} width={23} height={23} alt="" />
      {hatById(latest).name} unlocked
      {hats.length > 1 && ` +${hats.length - 1}`}
      <ChevronRight size={13} />
    </button>
  );
}

/** Quick reuses this exact course or rolls a fresh one with borrowed gear. */
function MainAction({
  run,
  onNext,
  onRetry,
  onAgain,
}: {
  run: RunState;
  onNext: () => void;
  onRetry: () => void;
  onAgain: () => void;
}) {
  if (run.mode === 'quick')
    return (
      <button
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
      <button className="start-button arcade-button" onClick={onNext}>
        NEXT <MoveRight size={20} />
      </button>
    );
  }
  if (run.status === 'briefing') {
    return (
      <button className="start-button arcade-button" onClick={onRetry}>
        TRY AGAIN <RotateCcw size={18} />
      </button>
    );
  }
  return (
    <button className="start-button arcade-button" onClick={onAgain}>
      PLAY AGAIN <RotateCcw size={18} />
    </button>
  );
}

interface ResultProps extends SummaryProps {
  newHats: Hat[];
  newStamps: StampId[];
  onStamps: () => void;
  notice: string;
  onWardrobe: () => void;
  onMic: () => void;
  onNext: () => void;
  onRetry: () => void;
  onAgain: () => void;
  onSurprise: () => void;
  onReplay: () => void;
  onShare: () => void;
  pony: PonyId;
}

function ResultOverview(props: ResultProps) {
  const { game, run, goal, newHats, notice, onWardrobe } = props;
  return (
    <div className="result-overview">
      <ResultSummary {...props} />
      <ResultReason game={game} run={run} goal={goal} />
      <UnlockNote hats={newHats} onOpen={onWardrobe} />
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
  return (
    <div className="verdict-stage">
      <CurtainCall
        key={game.round + '-' + speaker}
        pony={speaker}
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
          {judged(game) ? (
            <RoutineVerdict game={game} />
          ) : (
            <RetryTip game={game} goal={props.goal} status={run.status} />
          )}
        </div>
        <div
          className={
            run.mode === 'quick'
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
