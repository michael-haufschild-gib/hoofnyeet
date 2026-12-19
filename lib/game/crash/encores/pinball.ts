import type { BankShot, CrashShow, Pinball } from '../../catalogue/crash-show';
import {
  TABLE,
  cabinet,
  flightTime,
  pinballCue,
  railTime,
  serveAt,
} from '../../catalogue/encores/pinball';
import type { CarnageLog } from '../log';
import type { CrashStage } from '../stage';

// Never put a second ball on the board before its predecessor lands.
// Old machines still flip only on the original edge.
function shoot(table: Pinball, time: number, log: CarnageLog, gold?: boolean) {
  const shot = pinballCue(table, time, gold)?.shot;
  if (!shot) return table;
  log.emit('foley-twang', undefined, undefined, 0.61);
  const next = { ...table, shots: [...table.shots, shot] };
  if (next.queued) next.queued--;
  return next;
}

/** Each paid bounce while the cabinet is out buys one of its three
 * shots. Keep the credit if the flipper already has a tooth in flight. */
export function flip(show: CrashShow, time: number, log: CarnageLog) {
  let table = show.pinball;
  if (!table) return show;
  if (table.queued !== undefined) {
    if (time < cabinet(table).enter || table.shots.length + table.queued >= 3)
      return show;
    table = { ...table, queued: table.queued + 1 };
  }
  const gold = table.auto ? show.lastTap?.grade === 'perfect' : undefined;
  const pinball = shoot(table, time, log, gold);
  return pinball === show.pinball ? show : { ...show, pinball };
}

function spill(turn: number, table: Pinball, log: CarnageLog) {
  if (turn !== 2 && table.queued === undefined)
    return log.emit('foley-flub', undefined, undefined, 0.6);
  log.emit('foley-raspberry', undefined, undefined, 0.84);
  log.narrate(
    table.shots.length
      ? 'ONE FOR THE WINDOW CLEANER.'
      : 'THE GLASS WINS THREE TO NIL.',
  );
}

function rebound(
  shot: BankShot,
  table: Pinball,
  stage: CrashStage,
  log: CarnageLog,
) {
  const time = stage.elapsed;
  for (let bank = 0; bank < shot.banks; bank++) {
    const at = railTime(shot, bank);
    if (time >= at)
      log.beat('cushion-' + shot.turn + '-' + bank, at, () =>
        log.emit('bloop'),
      );
  }
  if (time + 1e-8 < shot.at + flightTime(shot)) return table;
  const shots = [...table.shots.slice(0, -1), { ...shot, potted: time }];
  log.havoc += shot.points;
  log.emit('foley-cork', undefined, undefined, 0.87);
  return { ...table, shots };
}

function jackpot(table: Pinball, stage: CrashStage, log: CarnageLog) {
  const cushions = table.shots.reduce((sum, s) => sum + s.banks, 0);
  stage.propel(2 + cushions, 6 + cushions, 9 + cushions);
  log.emit('foley-gargle');
  log.narrate('HAT TRICK. HAVE YOUR CHANGE.');
  return { ...table, puntAt: stage.elapsed };
}

function intro(table: Pinball) {
  if (table.queued !== undefined) return 'THREE BOUNCES. FREE DENTAL WORK.';
  return table.auto
    ? 'EVERY BOUNCE KNOCKS A TOOTH IN.'
    : 'PINBALL. FLIP ON GREEN. GOLD TIP PAYS TRIPLE.';
}

function advance(table: Pinball, stage: CrashStage, log: CarnageLog) {
  const time = stage.elapsed;
  log.beat('pinball', cabinet(table).enter, () => log.announce(intro(table)));
  const serve = serveAt(time, table);
  if (!serve) return table;
  const shot = table.shots[table.shots.length - 1];
  if (!shot || shot.turn !== serve.turn) {
    if (table.queued) return shoot(table, time, log, true);
    if (time >= serve.close + 0.125)
      log.beat('glass-' + serve.turn, serve.close + 0.125, () =>
        spill(serve.turn, table, log),
      );
    return table;
  }
  if (shot.potted === undefined) return rebound(shot, table, stage, log);
  if (shot.chain === 3 && time + 1e-8 >= shot.potted + TABLE.trip)
    return jackpot(table, stage, log);
  return table;
}

/** Score pots at contact and grant one physical punt after a complete set.
 * No accidental lift for a dropped ball or a second delivery of the press. */
export function runTable(show: CrashShow, stage: CrashStage, log: CarnageLog) {
  const previous = show.pinball;
  const clock = cabinet(previous);
  if (
    !previous ||
    previous.puntAt !== undefined ||
    stage.elapsed < clock.enter ||
    stage.elapsed >= clock.end
  )
    return show;
  const pinball = advance(previous, stage, log);
  return pinball === previous ? show : { ...show, pinball };
}
