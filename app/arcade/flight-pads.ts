import { signature } from '@/lib/game/equipment/second';
import { bubbleCue } from '@/lib/game/acts/shampoo';
import {
  GATE,
  CREW,
  arrivingFriend,
  rollWindow,
} from '@/lib/game/catalogue/crew';
import {
  duetCue,
  canSpiral,
  hornDelay,
  centreShot,
  pickupTime,
  stillAloft,
} from '@/lib/game/crew/flight';
import { targetQueen } from '@/lib/game/crew/rally';
import { diveCue } from '@/lib/game/crew/mackerel';
import { PHYSICS, type GameState } from '@/lib/game/simulation';
import { pad } from './pad';

function flapPad(game: GameState) {
  const pressure = bubbleCue(game);
  if (pressure === 'now') return pad('flap', 'POP!', 'Free the teeth', true);
  if (pressure === 'soon') return pad('flap', 'FLAP', 'Pop on green');
  const cue = diveCue(game);
  if (cue === 'now') return pad('flap', 'DIVE', 'Ride the fish!', true);
  const cooling = game.flapCooldown > 0;
  const primary = pad(
    'flap',
    game.equipment.includes('beans') ? 'FART BOOST' : 'FLAP',
    cooling ? 'Recharging' : game.flaps + ' left',
    false,
    cooling,
  );
  if (cue === 'soon') primary.detail = 'Fish soon';
  if (cooling) primary.fill = 1 - game.flapCooldown / PHYSICS.flapCooldown;
  return primary;
}

function leftAir(game: GameState, until: number) {
  if (game.flaps > 0) return flapPad(game);
  const wait = hornDelay(game);
  const cue = duetCue(game, until, wait);
  const detail =
    cue === 'soon' ? 'Duet soon' : cue === 'now' ? 'Duet!' : 'Honk mid-roll';
  const horn = pad(
    'honk',
    'HONK',
    detail,
    cue === 'now',
    wait > 0 || !game.crew,
  );
  if (wait > 0) horn.fill = 1 - wait / GATE.recovery;
  return horn;
}

function rollPrompt(
  game: GameState,
  hot: boolean,
  until: number,
  duration: number,
) {
  if (hot) return centreShot(game, until) ? 'Perfect now!' : 'Catch now!';
  return stillAloft(game, duration) ? 'Roll for style' : 'Risk a wipeout!';
}

function spiralReady(game: GameState, until: number, hot: boolean) {
  return (
    canSpiral(game) &&
    (!Number.isFinite(until) || hot || (game.contentVersion ?? 0) < 8)
  );
}

/** Airborne controls, including short guest overrides during the flight. */
export function air(game: GameState) {
  const crew = game.crew;
  const until = pickupTime(game);
  const duration = PHYSICS.flipTime * game.mod.flip;
  const hot = rollWindow(until, duration) && !game.flipActive;
  const spiral = spiralReady(game, until, hot);
  const secondary = pad(
    'roll',
    spiral ? 'SPIRAL' : 'ROLL',
    spiral && !hot ? 'Roll low!' : rollPrompt(game, hot, until, duration),
    hot || spiral,
    game.flipActive,
  );
  nextRoll(game, secondary, hot, until, crew);
  nameTrick(game, secondary, hot);
  const primary = leftAir(game, until);
  const aim = targetQueen(game);
  if (aim) {
    primary.label = 'FLING';
    primary.hot = aim.open;
    primary.detail = aim.open ? 'Royal flush!' : 'Wait for green';
    secondary.detail = 'Aim for queen';
  }
  return { primary, secondary };
}

function nameTrick(
  game: GameState,
  secondary: ReturnType<typeof pad>,
  hot: boolean,
) {
  const move = signature(game);
  if (move) {
    secondary.icon = 'special';
    secondary.label = move.air;
    if (game.flipActive) secondary.detail = 'In action';
    else if (!secondary.friend && !hot) secondary.detail = move.flight;
  }
}

function nextRoll(
  game: GameState,
  secondary: ReturnType<typeof pad>,
  hot: boolean,
  until: number,
  crew: GameState['crew'],
) {
  if (game.flipActive) {
    secondary.fill = game.flipProgress;
    secondary.detail =
      game.flaps && !diveCue(game) ? 'Flap for style' : 'Mid-roll';
  } else if (crew && until <= GATE.warning) {
    secondary.friend = arrivingFriend(crew);
    if (!hot) secondary.detail = CREW[secondary.friend].name + ' incoming';
    secondary.fill = Math.min(1, 1 - until / GATE.warning);
  }
}
