import type { Footwork } from './encores/footwork';
import { quiet } from '../catalogue/encores/antics';
import type { GameState } from '../simulation';
import { CREW, type FlightCrew } from '../catalogue/crew';
import {
  crashLineup,
  VOLUNTEER_LIMIT,
  callDelay,
  nextRebound,
  type CrashShow,
  type Rebound,
} from '../catalogue/crash-show';
import { riderVerdict } from './comedy/riders';
import { dislodgeTeeth, echoAria } from './encores/aria';
import { deliver } from './delivery';
import type { CarnageLog } from './log';
import { swingPartner } from './encores/polka';
import { SCALE, type CrashStage } from './stage';

/** Failed launches never open a crew queue. Only new runs get a bank. */
export function landingCast(s: GameState) {
  if (!s.crew || s.failed) return;
  const version = s.contentVersion ?? 0;
  const live = s.launched && version >= 8;
  const show = crashLineup(s.crew, s.bill, live ? s.seed : undefined);
  if (!live || version < 10) return show;
  show.antics = quiet;
  if (version >= 11) show.rolling = true;
  if (show.pinball) show.pinball.queued = 0;
  return show;
}

/** Fire a single entrance. Ordinary calls and super calls share one cooldown. */
export function callCrew(
  show: CrashShow,
  stage: CrashStage,
  log: CarnageLog,
  game: Pick<GameState, 'world' | 'seed' | 'crew'>,
  abilityAge: number,
) {
  const [pass, ...waiting] = show.waiting;
  if (!pass || (!show.bank && callDelay(show, stage.elapsed, abilityAge) > 0))
    return show;
  const lastCall = deliver(
    stage,
    game.world,
    log.bossHits,
    pass,
    log.bossTarget,
  );
  log.sendToBoss(lastCall.bossId);
  const p = stage.focus.translation();
  stage.stir();
  log.gore(
    'confetti',
    p.x * SCALE,
    p.y * SCALE,
    pass.stampede ? 2 : 1,
    lastCall.bodyId,
  );
  log.emit('go-' + pass.friend, undefined, undefined, 0.95, 0.035);
  if (pass.stampede) log.emit('stampede');
  const returning =
    show.volunteers > 0 &&
    !!game.crew?.team.some((rider) => rider.friend === pass.friend);
  const line = show.antics
    ? riderVerdict(pass.friend, game.seed, returning)
    : undefined;
  const result = swingPartner(
    { ...show, waiting, lastCall, calls: show.calls + 1 },
    stage,
    log,
    'call',
    line,
  );
  // A dance already announced the rider. A bare entrance can sit out
  // a live verdict without delaying the throw or the next charge.
  if (result.polka === show.polka && log.canComment)
    log.announce(line ?? CREW[pass.friend].verdict);
  return result;
}

// Each grade sets propulsion, scoring and the matching feedback together.
const REBOUNDS = {
  good: {
    drive: 5,
    lift: 6,
    minimum: 9,
    havoc: 35,
    sound: 'bounce',
    freeze: 0,
    burst: 0.8,
  },
  perfect: {
    drive: 9,
    lift: 10,
    minimum: 15,
    havoc: 100,
    sound: 'whoop',
    freeze: 0.035,
    burst: 1.4,
  },
};

function grade(
  beat: NonNullable<ReturnType<typeof nextRebound>>,
): Rebound['grade'] {
  if (beat.perfect) return 'perfect';
  return beat.open ? 'good' : 'early';
}

/**
 * A perfect rebound earns a stand-in only after the line empties. Two such
 * cameos per crash keep a novice involved without replacing skilled recruiting.
 */
export function rebound(
  show: CrashShow,
  stage: CrashStage,
  log: CarnageLog,
  crew: FlightCrew,
  force = 1,
  stroke?: Footwork,
): CrashShow {
  const at = stage.elapsed;
  const beat = nextRebound(show, at);
  if (!beat?.ready) return show;
  const p = stage.focus.translation();
  const x = p.x * SCALE;
  const y = p.y * SCALE;
  const lastTap: Rebound = {
    at,
    x: stage.origin + x,
    y,
    index: beat.index,
    grade: grade(beat),
  };
  if (lastTap.grade === 'early') {
    lastTap.earlyCount = beat.earlyCount + 1;
    log.emit('fumble', x, y, 0.35);
    return { ...show, lastTap };
  }
  const effect = REBOUNDS[lastTap.grade];
  if (show.bank && show.duet) show = echoAria(show, lastTap, log);
  const duet = dislodgeTeeth(show, lastTap, stage, log);
  const extra = duet?.bite ? 4 : 0;
  const drive = effect.drive * force + extra;
  const lift = effect.lift * force + extra;
  const minimum = effect.minimum * force + extra;
  if (stroke) stroke.uppercut(drive, lift, minimum);
  else {
    stage.propel(drive, lift, minimum);
    stage.focus.setAngvel(beat.index % 2 ? 6 : -6, true);
  }
  log.havoc += effect.havoc;
  log.emit(effect.sound, x, y, 0.9, effect.freeze);
  log.gore('confetti', x, y, effect.burst, stage.focus.handle);
  const result = swingPartner(
    {
      ...show,
      lastTap,
      duet,
      bounces: show.bounces + 1,
      perfect: show.perfect + Number(beat.perfect),
    },
    stage,
    log,
    'bounce',
  );
  if (beat.perfect) recruitVolunteer(result, lastTap, crew, log);
  return result;
}

function recruitVolunteer(
  show: CrashShow,
  lastTap: Rebound,
  crew: FlightCrew,
  log: CarnageLog,
) {
  if (show.waiting.length || show.volunteers >= VOLUNTEER_LIMIT) return;
  const friend = crew.order[show.calls % crew.order.length];
  if (!friend) return;
  lastTap.volunteer = friend;
  show.waiting = [{ friend, stampede: false }];
  show.volunteers++;
  // In this show volunteers are dispatched by the same press.
  if (show.antics) return;
  log.announce(CREW[friend].name.toUpperCase() + ' VOLUNTEERED. BY ACCIDENT.');
}
