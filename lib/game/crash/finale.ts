import { actAt, paradeSlot, STORM, stormTime } from '../acts/deluge';
import { deliveryAt } from '../acts/delivery';
import {
  ESCALATION_AT,
  ESCALATION_BEATS,
  LANDING_SOUNDS,
  type CarnageCue,
} from '../catalogue/escalation';
import { carry, launchPower } from '../catalogue/encores/runway';
import { carriageX } from '../catalogue/encores/procession';
import type { GameState } from '../simulation';
import { conductAria } from './encores/aria';
import type { CarnageLog } from './log';
import type { PropDrops } from './props';
import { SCALE, type CrashStage } from './stage';

// Every crash follows the same timetable. Keep only the fired flags per run.
const escalation = ESCALATION_BEATS.map((delay, beat) => ({
  key: `escalation-${beat}`,
  at: ESCALATION_AT + delay,
  beat,
}));

/** Five recorded beats. The original cart position and every sound stay
 * where they happened even if the wreck is still rolling. */
export function advanceFinale(
  s: GameState,
  stage: CrashStage,
  log: CarnageLog,
  props: PropDrops,
  quick = false,
) {
  if (
    !stage.rolling &&
    (!s.bill || s.bill.finale === 'opera') &&
    s.crew &&
    !s.failed &&
    stage.elapsed >= ESCALATION_AT
  )
    conductAria(log, quick);
  if (s.launched && !s.failed) playVisitors(s, stage, log);
  for (const { key, at, beat } of escalation) {
    if (stage.elapsed < at || log.done(key)) continue;
    log.mark(key);
    playBeat(s, stage, log, props, beat);
  }
}

function landingCue(
  s: GameState,
  stage: CrashStage,
  log: CarnageLog,
  props: PropDrops,
) {
  const found = log.carnage.find((c) => c.kind === 'landing');
  if (found) return found;
  const at = stage.focus.translation();
  const origin = log.gore(
    'landing',
    at.x * SCALE,
    Math.min(-70, at.y * SCALE),
    1,
    stage.focus.handle,
    props.prop?.body.handle,
  );
  origin.landing = s.landing;
  origin.encore = 1;
  if (!s.failed) origin.carriage = 1;
  if (origin.carriage && (s.contentVersion ?? 0) >= 9) {
    const pace = carry(launchPower(s));
    const skid = Math.max(0, Math.min(64, stage.focus.linvel().x));
    origin.runout = (pace * 0.61 + skid * 0.39 + 3) * SCALE;
  }
  return origin;
}
function playBeat(
  s: GameState,
  stage: CrashStage,
  log: CarnageLog,
  props: PropDrops,
  beat: number,
) {
  const origin = landingCue(s, stage, log, props);
  const focus = stage.origin + stage.focus.translation().x * SCALE;
  const cue =
    beat === 0
      ? origin
      : log.gore(
          'landing',
          carriageX(origin, focus, stage.elapsed) - stage.origin,
          origin.y,
          1,
          origin.bodyId,
          origin.propId,
        );
  cue.landing = s.landing;
  cue.stage = beat;
  const sound = LANDING_SOUNDS[s.landing][beat];
  if (sound) log.cueSound(cue, sound, beat === 2 ? 0.04 : 0);
  if (beat === 2) strikeStage(s, stage, log, props, cue);
}
function strikeStage(
  s: GameState,
  stage: CrashStage,
  log: CarnageLog,
  props: PropDrops,
  cue: CarnageCue,
) {
  log.gore('impact', cue.x - stage.origin, cue.y, 2.1, cue.bodyId);
  if (s.landing !== 'cartwheel') return;
  props.fallingPunchline('piano', 215, 210, 'surprise');
  const piano = props.prop;
  if (!piano) return;
  piano.protected = true;
  cue.propId = piano.body.handle;
}

function sunset(stage: CrashStage, log: CarnageLog, s: GameState) {
  const at = deliveryAt(s.bill);
  if (at === undefined) return;
  log.beat('airmail', at, () => {
    const p = stage.focus.translation();
    const cue = log.gore(
      'nuclear',
      p.x * SCALE,
      p.y * SCALE,
      1,
      stage.focus.handle,
    );
    cue.airmail = true;
    log.cueSound(cue, 'nuclear');
  });
  if ((s.contentVersion ?? 0) >= 10)
    log.beat('last-straw', ESCALATION_AT + 0.08, () =>
      log.emit('last-straw', undefined, undefined, 0.89),
    );
}

function playVisitors(s: GameState, stage: CrashStage, log: CarnageLog) {
  if (s.ability !== 'dynamite') sunset(stage, log, s);
  if (stage.rolling || (s.contentVersion ?? 0) < 8 || !s.crew) return;
  const beat = stormTime(stage.elapsed);
  if (!beat) return;
  const { index } = beat;
  if (!paradeSlot(s.seed, index, s.contentVersion)) return;
  const [role, entrance, hit] = actAt(s.seed, index);
  const at = STORM.start + index * STORM.gap;
  log.beat('wing-' + role, at + 0.17, () =>
    log.emit(entrance, undefined, undefined, 0.5),
  );
  log.beat('crash-' + role, at + STORM.hit, () =>
    log.emit(hit, undefined, undefined, 0.68),
  );
}
