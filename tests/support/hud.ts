import { newRun, objective } from '../../lib/game/run';
import {
  applyCrashFrame,
  createGame,
  land,
  TRACK,
  type GameState,
} from '../../lib/game/simulation';
import { crashLineup } from '../../lib/game/catalogue/crash-show';
import { quiet } from '../../lib/game/catalogue/encores/antics';
import {
  boardingOrder,
  passGate,
  untilGate,
} from '../../lib/game/catalogue/crew';
import { newRoutine } from '../../lib/game/routine';
const courses = {
  opening: [0, 'classic'],
  secondLeg: [3, 'grand'],
  rider: [6, 'classic'],
  boss: [17, 'grand'],
} as const;
/** Lesson and campaign combinations used by HUD regression tests. */
export type Course = keyof typeof courses;

/** A roster and flight at a given chain length, before the first bounce. */
export function hudAttempt(course: Course, chain: number) {
  const [stage, campaign] = courses[course];
  const run = newRun('tour', 218, false, undefined, 'standard', campaign);
  run.stage = stage;
  run.world = 'afterlife';
  run.status = 'playing';
  run.ability = 'honk';
  const goal = objective(run);
  const game = createGame();
  const routine = newRoutine();
  routine.chain = Math.min(8, chain);
  routine.completed = chain;
  routine.lastAt = 1;
  if (chain || course === 'rider')
    routine.active = {
      trick: chain > 1 ? 'star' : 'tuck',
      at: 1,
      linked: true,
      height: 150,
    };
  let crew = boardingOrder(run.world, run.seed);
  for (let i = 0; i < Math.min(6, chain); i++)
    crew = passGate(crew, untilGate(i, 0), true, 0.5);
  Object.assign(game, {
    phase: 'flight',
    // Keep the next seat physically reachable while the lesson is on screen.
    y: -260,
    vy: -80,
    launched: true,
    reactive: true,
    contentVersion: run.contentVersion,
    world: run.world,
    boss: goal.boss,
    ability: run.ability,
    style: chain < 2 ? 425 : chain < 4 ? 1143 : 14080,
    flips: chain,
    crew,
    routine,
    time: 1.1,
    phaseTime: 1.1,
    distance: chain < 2 ? 64.5 : chain < 4 ? 252.8 : 1340,
  });
  return { run, game };
}

/** Publishable landing snapshot with the requested number of bounces. */
export function touchDown(game: GameState, bounces: number) {
  if (!game.crew) throw Error('Expected crew queue');
  game.x = TRACK.trampoline + game.distance * 10;
  land(game);
  const show = crashLineup(game.crew, undefined, game.seed);
  show.antics = quiet;
  show.bounces = show.perfect = bounces;
  show.calls = Math.min(bounces, 2);
  if (bounces)
    show.lastCall = {
      friend: 'leech',
      stampede: false,
      at: bounces,
      bodyId: 1,
    };
  applyCrashFrame(game, {
    show,
    time: bounces,
    bodies: [],
    focusX: game.x + bounces * 2946,
    focusY: -10,
    velocityX: bounces ? 12460 : 0,
    havoc: bounces * 3200,
    bossHits: game.boss ? Math.min(1 + bounces, 3) : 0,
    caption: '',
    synergy: '',
    kicks: 0,
    abilityAge: 5,
    abilityReady: false,
  });
}
