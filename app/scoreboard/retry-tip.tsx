import { JUMP_MISSES } from '@/lib/game/catalogue/jump-miss';
import { LandingLesson } from './landing-lesson';
import { skillProgress } from '@/lib/game/catalogue/crowd-goals';
import { isKitWorld } from '@/lib/game/catalogue/kits';
import { SPECIALS } from '@/lib/game/catalogue/specials';
import { worldById } from '@/lib/game/content';
import type { GameState } from '@/lib/game/simulation';
import { CREW, HOME_TEAM } from '@/lib/game/catalogue/crew';
import { crowdProgress, type objective, type RunState } from '@/lib/game/run';
import { FriendArt } from '../arcade/sticker';

type Goal = ReturnType<typeof objective>;

function contactTip(crowd: ReturnType<typeof crowdProgress>) {
  if (!crowd.caught)
    return 'ROLL on green. Use your ability, then CALL to aim at the boss.';
  if (crowd.called)
    return 'Each parcel can hit the boss once. CALL in fresh luggage.';
  return 'Use your ability, then CALL. We aim at the boss.';
}

function bossTip(game: GameState, goal: Goal) {
  const crowd = crowdProgress(game, goal.badges);
  if (game.bossHits < goal.bossHits) return contactTip(crowd);
  if (!crowd.remaining) return '';
  if (crowd.caught && crowd.called)
    return 'Spend every KICK. Tap BOUNCE. Even an early tap counts.';
  if (!crowd.caught && goal.badges === 3)
    return 'ROLL on green in flight. Volunteers can’t earn Catch.';
  if (crowd.caught || game.wreck?.show?.waiting.length)
    return 'Use your ability after landing. Then tap CALL.';
  return 'ROLL on green in flight. I’ll hang on by my teeth.';
}

function quickTip(game: GameState) {
  if (isKitWorld(game.world)) {
    const { points, name } = SPECIALS[game.world];
    if (game.wreck?.carnage?.cues.some((c) => c.special))
      return name + '! +' + points + ' havoc. We’ll send the bill.';
    return worldById(game.world).description + ' +' + points + ' havoc.';
  }
  if (game.wreck?.show?.waiting.length)
    return 'After your ability, tap CALL. I brought luggage.';
  if (!game.crew?.team.length)
    return 'Roll when my ring turns green. I’ll hop on!';
  return 'The stewards would like the turf back.';
}

interface TipProps {
  game: GameState;
  goal: Goal | null;
  status: RunState['status'];
}

function tryAgain(game: GameState) {
  if ((game.contentVersion ?? 0) >= 11) {
    if (game.jumpMiss === 'early' && game.taps)
      return 'Hold RUN. Wait for green, then tap JUMP or YEET.';
    if (game.jumpMiss === 'late')
      return 'Go sooner! Tap JUMP or YEET as soon as it turns green.';
    return 'RUN first. Tap JUMP or YEET on green before the post.';
  }
  if (!game.jumpMiss)
    return 'Keep running. Press JUMP once when it turns green.';
  if ((game.contentVersion ?? 0) >= 10)
    return 'RUN first. Then JUMP any time before the post.';
  return JUMP_MISSES[game.jumpMiss].hint;
}

function advice({ game, goal, status }: TipProps) {
  if (game.failed) return tryAgain(game);
  if (goal?.skill) {
    const move = skillProgress(game, goal);
    if (!move.done) return move.hint;
  }
  if (!goal?.distance) return quickTip(game);
  if (status === 'won')
    return 'Full honours. They’ve pinned the medal to the bag.';
  if (status === 'pitstop') return 'You’re through. So are most of your teeth.';
  return retry(game, goal);
}

function retry(game: GameState, goal: Goal) {
  const boss = goal.boss && bossTip(game, goal);
  if (boss) return boss;
  if (game.havoc < goal.havoc)
    return game.contentVersion === 7
      ? 'KICK through the scenery for havoc. Leave a hoof in every postcode.'
      : 'Each BOUNCE earns 100 havoc. Save six for a big BOOST.';
  const lift = game.equipment.includes('beans') ? 'FART BOOST' : 'FLAP';
  return (
    'Save a ' + lift + ' for the descent. KICK after landing for distance.'
  );
}

/** A friend coaches the next try whenever there’s no routine to judge. */
export function RetryTip(props: TipProps) {
  const { game } = props;
  const friend = game.wreck?.show?.waiting[0]?.friend ?? HOME_TEAM[game.world];
  return (
    <div className="retry-tip">
      <FriendArt id={friend} />
      {game.wreck?.show?.bank ? (
        <LandingLesson game={game} goal={props.goal} />
      ) : (
        <div>
          <b>{CREW[friend].name} says</b>
          <p>{advice(props)}</p>
        </div>
      )}
    </div>
  );
}
