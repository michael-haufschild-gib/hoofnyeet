import { signature } from '@/lib/game/equipment/second';
import { jumpTarget } from '@/lib/game/game-state';
import {
  goldBand,
  GOLD_QUALITY,
  launchPercent,
} from '@/lib/game/catalogue/encores/runway';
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

function timing(game: GameState) {
  if (!goldBand(jumpTarget(game)))
    return 'Gallop faster to bring the gold star into reach.';
  if (game.quality < GOLD_QUALITY) {
    const error = game.takeoffError ?? 0;
    const shift = error < 0 ? 'later' : 'earlier';
    const ms = Math.round((Math.abs(error) * 100) / game.speed) * 10;
    const lead = ms >= 40 ? ms + ' ms' : 'a hair';
    return (
      'Jump ' + lead + ' ' + shift + ' for gold. Carry more speed to the shoe.'
    );
  }
  if (launchPercent(game) < 100)
    return 'Dead centre! Gallop faster for a 100% launch.';
  return;
}

function launchLesson(game: GameState, bank: Bank) {
  const move = signature(game);
  if (!move) return;
  const tip = timing(game);
  if (tip) return tip;
  if (!game.crew?.team.length)
    return move.air + ' on green in the air. Each rider adds 50% fuel.';
  if (bank.turn >= RINGS.count)
    return (bank.boosts?.length ?? 0) > 2
      ? 'Save six bounces for more points.'
      : 'Fire ' + move.ground + ' after each bounce for distance.';

  return;
}

function grade(game: GameState, bank: Bank, perfect: number) {
  if (signature(game)) return launchPercent(game) + '% launch';
  return bank.untimed ? boostCount(bank) : perfect + ' gold';
}

function modernLesson(bank: Bank, game: GameState) {
  const hint = launchLesson(game, bank);
  if (hint) return hint;
  if (!bank.turn) return 'Tap BOUNCE to start. Every bounce is perfect.';
  if (!game.crew?.team.length)
    return 'ROLL on green in flight. Each rider adds 50% fuel.';
  if (bank.turn < RINGS.count)
    return 'Keep bouncing. You get ten shots before the shoe.';
  if ((bank.boosts?.length ?? 0) > 2)
    return 'Try saving six bounces for a bigger payout.';
  return 'Full tank! Try BOOST after each bounce for distance.';
}

/** Compact enough for the judges to stay visible below it. */
export function LandingLesson({ game }: { game: GameState }) {
  const show = game.wreck?.show;
  const bank = show?.bank;
  if (!show || !bank) return null;
  const { bounces, perfect } = show;
  return (
    <div className="landing-lesson">
      <div>
        <b>
          {bounces} {bounces === 1 ? 'bounce' : 'bounces'} ·{' '}
          {grade(game, bank, perfect)}
        </b>
        <strong>
          +{points(bank.paid ?? 0)} {signature(game)?.ground ?? 'BOOST'}
        </strong>
      </div>
      <p>
        {bank.untimed
          ? modernLesson(bank, game)
          : archivedLesson(
              game,
              bank,
              perfect === (bank.encore ? RINGS.count : RINGS.interval),
            )}
      </p>
    </div>
  );
}
