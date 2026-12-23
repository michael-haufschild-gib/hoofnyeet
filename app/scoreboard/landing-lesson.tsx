import { juryAdvice, type JudgeControls } from './geese';
import { signature } from '@/lib/game/equipment/second';
import { lessonAdvice } from '../arcade/skill-progress';
import type { SummaryProps } from './summary';
import { launchPercent } from '@/lib/game/catalogue/encores/runway';
import { RINGS, type Bank } from '@/lib/game/catalogue/encores/banking';
import type { GameState } from '@/lib/game/simulation';

function points(score: number) {
  return score.toLocaleString('en-US');
}

function victory(game: GameState, bank: Bank, allGold: boolean) {
  if (!game.crew?.team.length)
    return 'ROLL on green in the air. Riders add 50% fuel.';
  if (!allGold) return 'Aim for the gold star. It doubles each bounce.';
  if ((bank.boosts?.length ?? 0) > (bank.encore ? 2 : 1))
    return 'Save fuel for more points. BOOST often for distance.';
  return 'All gold! Try a BOOST after every hit for distance.';
}

function archivedLesson(game: GameState, bank: Bank, allGold: boolean) {
  const last = bank.last;
  const lost = last?.spilled ?? bank.pot;
  if (!lost && bank.lost)
    return (
      'Lost ' + points(bank.lost) + ' on misses. BOOST before a tricky bounce.'
    );
  if (bank.state === 'banked') return victory(game, bank, allGold);
  const early = last?.grade === 'early';
  if (lost) {
    const cause = early
      ? Math.max(
          0.01,
          last.error ?? Math.abs(last.delta) - RINGS.green,
        ).toFixed(2) + ' s early'
      : 'Too late';
    return cause + '. Lost ' + points(lost) + '. BOOST sooner to keep it.';
  }
  if (early) return 'Too early. Tap once when the eye reaches green.';
  if (!bank.paid) return 'Watch the eye. Tap on green, then BOOST for speed.';
  return 'Too late. Bounce again after BOOST. Gold pays double.';
}

function boostCount(bank: Bank) {
  const n = bank.boosts?.length ?? 0;
  return n + (n === 1 ? ' boost' : ' boosts');
}

function grade(game: GameState, bank: Bank, perfect: number) {
  if (signature(game)) return launchPercent(game) + '% launch';
  return bank.untimed ? boostCount(bank) : perfect + ' gold';
}

function bounceTip(game: GameState, turn: number) {
  if ((game.contentVersion ?? 0) >= 11)
    return turn
      ? 'SPLAT to roll on the rise or dive on the drop.'
      : 'She bounces on her own. Left lifts. Right farts her forward.';
  return turn
    ? 'Keep bouncing. You get ten shots before the shoe.'
    : 'Tap BOUNCE to start. Every hit chucks a body.';
}

function modernLesson(
  bank: Bank,
  game: GameState,
  goal?: SummaryProps['goal'],
  controls?: JudgeControls,
) {
  const hint = lessonAdvice(game, goal);
  if (hint) return hint;
  if (game.routine?.jury) return juryAdvice(game, game.routine.jury, controls);
  const move = signature(game);
  if (bank.turn && !game.crew?.team.length)
    return (move?.air ?? 'ROLL') + ' in flight. Riders add 50% fuel.';
  if (bank.turn < RINGS.count) return bounceTip(game, bank.turn);
  if ((bank.boosts?.length ?? 0) > 2)
    return 'Try saving six bounces for a bigger payout.';
  return (
    'Fire ' + (move?.ground ?? 'BOOST') + ' after each bounce for distance.'
  );
}

/** Compact enough for the judges to stay visible below it. */
export function LandingLesson({
  game,
  goal,
  controls,
}: {
  controls?: JudgeControls;
  game: GameState;
  goal?: SummaryProps['goal'];
}) {
  const show = game.wreck?.show;
  const bank = show?.bank;
  if (!show || !bank) return null;
  const { bounces, perfect } = show;
  return (
    <div className="landing-lesson">
      <div>
        <b>
          {bounces} {bounces === 1 ? 'bounce' : 'bounces'}
          {!game.routine?.jury && ' · ' + grade(game, bank, perfect)}
        </b>
        <strong>
          +{points(bank.paid ?? 0)}{' '}
          {bank.shoe ? 'BOOT' : (signature(game)?.ground ?? 'BOOST')}
        </strong>
      </div>
      <p>
        {bank.untimed
          ? modernLesson(bank, game, goal, controls)
          : archivedLesson(
              game,
              bank,
              perfect === (bank.encore ? RINGS.count : RINGS.interval),
            )}
      </p>
    </div>
  );
}
