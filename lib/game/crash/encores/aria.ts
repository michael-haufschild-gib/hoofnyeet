import {
  dessert,
  highNote,
  LAST_BOUNCE,
  RISE,
  calls,
  ariaInhale,
  soloCue,
} from '../../catalogue/encores/chorus';
import { soloTake, type Soloist } from '../../acts/soloists';
import { RINGS } from '../../catalogue/encores/banking';
import { score, ariaWindow, looseDentures } from '../../catalogue/encores/aria';
import {
  RHYTHM,
  type CrashShow,
  type Rebound,
} from '../../catalogue/crash-show';
import type { CarnageLog } from '../log';
import type { CrashStage } from '../stage';

/** Her two questions are audible even if the guest politely declines. */
export function conductAria(log: CarnageLog, quick = false) {
  for (const note of score(quick)) {
    log.beat('aria-' + note.name, note.start, () => {
      log.emit('foley-aria', undefined, undefined, note.take);
      log.announce(
        note.take === 1 ? 'SHE EXPECTS AN ANSWER.' : 'ONCE MORE, WITH TEETH.',
      );
    });
  }
}

/** Share the right pad with existing players' moves. No free points, no
 * extra cooldown, and no second honk when a queued ability is released. */
export function answerAria(show: CrashShow, time: number, log: CarnageLog) {
  const cue = ariaWindow(show.duet, time);
  if (!cue) return show;
  return answer(show, cue.note.name, time, cue.open, log);
}

/** The same green press that launched our stunt answers one note.
 * BOOST is never a competing input. */
export function echoAria(show: CrashShow, tap: Rebound, log: CarnageLog) {
  const note = score(true)[tap.index - (RINGS.count - 3)];
  if (!note || !show.duet || show.duet[note.name]) return show;
  return answer(show, note.name, tap.at, true, log);
}

function answer(
  show: CrashShow,
  name: 'first' | 'second',
  time: number,
  hit: boolean,
  log: CarnageLog,
) {
  const duet = { ...show.duet, [name]: { at: time, hit } };
  log.emit(hit ? 'foley-reply' : 'foley-flub');
  if (looseDentures(duet))
    log.announce(
      show.antics
        ? 'THE TEETH ARE SINGING WITHOUT HER.'
        : 'ONE BOUNCE AND THE TEETH ARE YOURS.',
    );
  else
    log.announce(
      hit ? 'SOMEONE HERE IS CLASSICALLY TRAINED.' : 'PREMATURE ORCHESTRATION.',
    );
  return { ...show, duet };
}

/** A last successful rebound releases a real pair of chattering jaws.
 * Travel, collisions and the subsequent dive determine what this is worth. */
export function dislodgeTeeth(
  show: CrashShow,
  tap: Rebound,
  stage: CrashStage,
  log: CarnageLog,
) {
  const duet = show.duet;
  const total = show.bank ? RINGS.count : RHYTHM.count;
  if (!duet || tap.index !== total - 1 || !looseDentures(duet)) return duet;
  const x = tap.x - 98;
  const y = tap.y - 135;
  const teeth = stage.spawn('teeth', x - stage.origin, y, 98, 118);
  teeth.activated = true;
  teeth.body.setLinvel(
    { x: Math.max(22, stage.focus.linvel().x + 19), y: 2 },
    true,
  );
  teeth.body.setAngvel(8, true);
  log.emit('foley-gargle');
  log.announce('THE UPPER ROW DEMANDS A SOLO.');
  return { ...duet, bite: { at: tap.at, x, y, bodyId: teeth.body.handle } };
}

function slowing(stage: CrashStage, show: CrashShow, stirred: number) {
  const hands = show.antics;
  if (!hands) return false;
  if (stage.elapsed - Math.max(stirred, hands.leftAt, hands.rightAt) < 3.9)
    return false;
  const v = stage.focus.linvel();
  return Math.hypot(v.x, v.y) < 7.7;
}

/** A backing vocal doesn't create a duet, change the controls or roll a
 * physical prop. The booked opera still gets its actual breakaway teeth. */
export function singFinale(
  show: CrashShow | undefined,
  stage: CrashStage,
  log: CarnageLog,
  stirred: number,
  guest?: Soloist,
) {
  const now = stage.elapsed;
  if (!show?.rolling || show.stomp || now < LAST_BOUNCE) return show;
  if (show.curtain === undefined) {
    if (now < RISE && !slowing(stage, show, stirred)) return show;
    show = { ...show, curtain: Math.min(RISE, now) };
  }
  const rise = show.curtain ?? RISE;
  log.beat('swallow-solo', highNote(rise, 1) + 0.45, () =>
    log.emit('squish', undefined, undefined, 0.61, 0, 'foley'),
  );
  const cough = highNote(rise, 2);
  log.beat('encore-chomp', cough + dessert.catch, () =>
    log.emit('teethchomp', undefined, undefined, 0.52, 0, 'foley'),
  );
  log.beat('encore-burp', cough + dessert.burst, () =>
    log.emit('giblet-burp', undefined, undefined, 0.68, 0, 'foley'),
  );
  // The duet belongs to the lady with the loose teeth.
  if (guest && !show.duet) singSolo(log, rise, guest);
  else singAria(log, rise);
  return show;
}

function singSolo(log: CarnageLog, rise: number, guest: Soloist) {
  for (const line of [1, 2] as const)
    log.beat('solo-' + line, soloCue(rise, guest, line), () =>
      log.emit(soloTake(guest, line)),
    );
}

function singAria(log: CarnageLog, rise: number) {
  for (const { name, take } of calls)
    log.beat('aria-' + name, ariaInhale(rise, take), () =>
      log.emit('foley-aria', undefined, undefined, take),
    );
}
