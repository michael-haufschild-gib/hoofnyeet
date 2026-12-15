import { CREW, HOME_TEAM, type CrewId } from '../catalogue/crew';
import type { CombinationCue } from '../catalogue/combinations';
import type { CarnageCue } from '../catalogue/escalation';
import { RELICS, SYNERGIES, type Ability } from '../catalogue/relics';
import { specialName } from '../catalogue/specials';
import type { GameEvent, GameState } from '../game-state';
import { indexAfterTime } from '../replay';
import { TRICKS } from '../routine';

/**
 * A real recorded incident on the scrubber. time is seconds since the first
 * retained frame. The local flight and wreck clocks never position a marker.
 */
export interface PlaybackLandmark {
  time: number;
  label: string;
  kind:
    | 'launch'
    | 'trick'
    | 'crew'
    | 'crash'
    | 'ability'
    | 'kick'
    | 'intervention'
    | 'rebound'
    | 'effect'
    | 'boss'
    | 'encore';
}

interface Highlight {
  kind: PlaybackLandmark['kind'];
  label: string;
  priority: number;
}

interface Candidate extends Highlight {
  at: number;
}

type Wreck = NonNullable<GameState['wreck']>;
const GUESTS = Object.values(HOME_TEAM);
const MIN_SPACE = 0.75;
const MAX_MARKS = 14;

function highlight(
  kind: Highlight['kind'],
  label: string,
  priority: number,
): Highlight {
  return { kind, label, priority };
}

function offer(list: Candidate[], at: number, choice: Highlight | undefined) {
  if (choice) list.push({ ...choice, at });
}

function boarding(friend: CrewId, stampede: boolean) {
  const name = CREW[friend]?.name;
  if (!name) return;
  return stampede
    ? highlight('crew', name + ' + stampede', 91)
    : highlight('crew', name + ' joins', 73);
}

function delivery(friend: CrewId, stampede: boolean) {
  const name = CREW[friend]?.name;
  if (!name) return;
  return stampede
    ? highlight('intervention', name + ' stampede!', 93)
    : highlight('intervention', name + ' drops in', 85);
}

function signature(ability: Ability) {
  const relic = RELICS.find((item) => item.ability === ability);
  return relic && highlight('ability', relic.name, 82);
}

function combination(sound?: string) {
  const combo = SYNERGIES.find((item) => item.id === sound);
  return combo && highlight('effect', combo.name, 84);
}

/** Only the opening cue carries the recorded opt-in to the newer cast. */
function spectacle(cue: CarnageCue) {
  if (cue.special)
    return highlight('effect', specialName(cue.world) + ' +' + cue.special, 88);
  switch (cue.kind) {
    case 'boss':
      return highlight('boss', 'Boss splat!', 96);
    case 'nuclear':
      return signature('dynamite');
    case 'grab':
      return highlight('effect', 'Machine hug', 45);
    case 'landing':
      if (cue.stage === 0)
        return highlight(
          'encore',
          cue.encore ? 'Encore!' : 'Second opinion',
          76,
        );
      if (cue.stage === 4) return highlight('encore', 'Final insult', 86);
  }
  return undefined;
}

/** A flight horn is a free honk. Only a wreck horn denotes the actual ability. */
function crewAction(event: GameEvent, stampede: boolean) {
  const joined = GUESTS.find((id) => event.sound === 'join-' + id);
  if (joined) return boarding(joined, stampede);
  const sent = GUESTS.find((id) => event.sound === 'go-' + id);
  return sent && delivery(sent, stampede);
}

function crashAction(event: GameEvent, stampede: boolean) {
  switch (event.sound) {
    case 'pig-turbo':
      return highlight(
        'rebound',
        'Boost +' + (event.value ?? 0).toLocaleString('en-US'),
        84,
      );
    case 'kick':
      return highlight('kick', 'Panic kick', 42);
    case 'whoop':
      return highlight('rebound', 'Perfect bounce', 78);
    case 'bounce':
      return highlight('rebound', 'Beat bounce', 59);
    case 'rebound':
      return signature('spring');
    case 'blackhole':
      return signature('blackhole');
    case 'honk':
      return signature('honk');
    case 'eject':
      return signature('eject');
    case 'nuclear':
      return signature('dynamite');
    case 'explosion':
      return highlight('effect', 'Boom!', 30);
    default:
      return crewAction(event, stampede);
  }
}

/** A later judge card must never rename an earlier turn with no trick data. */
function flipName(event: GameEvent, frames: readonly GameState[]) {
  const frame = frames[indexAfterTime(frames, event.time ?? 0) - 1];
  const elements = frame?.routine?.elements;
  const last = elements?.[elements.length - 1];
  if (last?.clean && last.at === event.sceneTime)
    return TRICKS[last.trick]?.name ?? 'Barrel roll';
  return 'Barrel roll';
}

function eventHighlight(
  event: GameEvent,
  stampede: boolean,
  frames: readonly GameState[],
) {
  if (event.carnage) return spectacle(event.carnage);
  switch (event.kind) {
    case 'bounce':
      return highlight('launch', 'Takeoff', 74);
    case 'crew':
      return crewAction(event, stampede);
    case 'land':
      return highlight('crash', 'Crash landing', 100);
    case 'crunch':
      return crashAction(event, stampede);
    case 'synergy':
      return combination(event.sound);
    case 'ring':
      return highlight('trick', 'Express delivery', 42);
    case 'glide':
      return highlight('trick', 'Jetstream', 46);
    case 'flip':
      return highlight('trick', flipName(event, frames), 43);
    case 'flap':
      if (event.propulsion) return highlight('trick', 'Fart boost', 55);
  }
  return undefined;
}

/** A cropped first frame may still carry passengers and calls from long ago. */
function fresh(at: number, now: number, previous?: number) {
  return at >= (previous ?? now) && at <= now;
}

/** Flight and wreck combinations use distinct clocks, even on one sample. */
function latestCombo(
  cues: readonly CombinationCue[] | undefined,
  now: number,
  before: readonly CombinationCue[] | undefined,
  previous?: number,
) {
  const cue = cues?.[cues.length - 1];
  if (!cue || cue.id === before?.[before.length - 1]?.id) return;
  if (!fresh(cue.at, now, previous)) return;
  return combination(cue.kind);
}

function catchFromFrame(frame: GameState, previous?: GameState) {
  const last = frame.crew?.last;
  if (!last?.points || last.at === previous?.crew?.last?.at) return;
  if (frame.phase !== 'flight') return;
  if (!fresh(last.at, frame.phaseTime, previous?.phaseTime)) return;
  return boarding(last.friend, last.stampede);
}

function deliveryFromFrame(wreck: Wreck, previous?: Wreck | null) {
  const call = wreck.show?.lastCall;
  if (!call || call.at === previous?.show?.lastCall?.at) return;
  if (!fresh(call.at, wreck.time, previous?.time)) return;
  return delivery(call.friend, call.stampede);
}

function reboundFromFrame(wreck: Wreck, previous?: Wreck | null) {
  const tap = wreck.show?.lastTap;
  if (!tap || tap.at === previous?.show?.lastTap?.at || tap.grade === 'early')
    return;
  if (!fresh(tap.at, wreck.time, previous?.time)) return;
  const volunteer = tap.volunteer && CREW[tap.volunteer]?.name;
  if (volunteer) return highlight('rebound', volunteer + ' volunteers', 88);
  return tap.grade === 'perfect'
    ? highlight('rebound', 'Perfect bounce', 78)
    : highlight('rebound', 'Beat bounce', 59);
}

/**
 * Crash cues persist on many samples. Walk the append-only end of the log
 * until reaching an already indexed cue, including after decorative pruning.
 */
function newCues(
  list: Candidate[],
  seen: Set<string>,
  at: number,
  wreck: Wreck,
  before?: Wreck | null,
) {
  const cues = wreck.carnage?.cues;
  if (!cues) return;
  for (let i = cues.length - 1; i >= 0; i--) {
    const cue = cues[i];
    if (!cue || seen.has(cue.id)) break;
    seen.add(cue.id);
    if (fresh(cue.at, wreck.time, before?.time))
      offer(list, at, spectacle(cue));
  }
}

/** Missing old event tracks can still have explicit changes on their frames. */
function frameHighlights(
  list: Candidate[],
  seen: Set<string>,
  frame: GameState,
  previous?: GameState,
) {
  const { time, wreck } = frame;
  if (previous?.phase === 'flight' && frame.phase === 'landing')
    offer(list, time, highlight('crash', 'Crash landing', 100));
  offer(list, time, catchFromFrame(frame, previous));
  offer(
    list,
    time,
    latestCombo(
      frame.combinations,
      frame.sceneTime ?? time,
      previous?.combinations,
      previous?.sceneTime ?? previous?.time,
    ),
  );
  if (!wreck) return;
  const before = previous?.wreck;
  offer(
    list,
    time,
    latestCombo(
      wreck.combinations,
      wreck.time,
      before?.combinations,
      before?.time,
    ),
  );
  offer(list, time, deliveryFromFrame(wreck, before));
  offer(list, time, reboundFromFrame(wreck, before));
  newCues(list, seen, time, wreck, before);
  if (!before) return;
  if (before.abilityReady && !wreck.abilityReady)
    offer(list, time, signature(frame.ability));
  if (wreck.bossHits > before.bossHits)
    offer(list, time, highlight('boss', 'Boss bonk', 80));
  if (wreck.kicks < before.kicks)
    offer(list, time, highlight('kick', 'Panic kick', 42));
}

/** Leave space for a lone stunt even on a packed six-passenger flight. */
function variedHighlights(marks: PlaybackLandmark[]) {
  if (marks.length <= MAX_MARKS) return marks;
  const best = new Map<PlaybackLandmark['kind'], PlaybackLandmark>();
  const rest: PlaybackLandmark[] = [];
  for (const mark of marks) {
    if (best.has(mark.kind)) rest.push(mark);
    else best.set(mark.kind, mark);
  }
  return [...best.values(), ...rest].slice(0, MAX_MARKS);
}

/** Pick the most interesting beat first, then resume the original chronology. */
function curate(list: Candidate[], start: number) {
  list.sort((a, b) => b.priority - a.priority || a.at - b.at);
  const selected: PlaybackLandmark[] = [];
  for (const { at, label, kind } of list) {
    const time = at - start;
    if (
      selected.some(
        (mark) =>
          mark.label === label || Math.abs(time - mark.time) < MIN_SPACE,
      )
    )
      continue;
    selected.push({ time, label, kind });
  }
  return variedHighlights(selected).sort((a, b) => a.time - b.time);
}

/**
 * Collect phone-sized highlights from the recorded evidence once per replay.
 * Events have recording-clock times, whereas stored receipts use phase clocks.
 * A receipt is eligible at the frame that first documents it.
 */
export function incidentLandmarks(
  frames: readonly GameState[],
  events: readonly GameEvent[],
  start: number,
): PlaybackLandmark[] {
  const list: Candidate[] = [];
  const stampedes = new Set(
    events.filter((beat) => beat.sound === 'stampede').map((beat) => beat.time),
  );
  for (const event of events) {
    if (event.time === undefined || event.time < start) continue;
    offer(
      list,
      event.time,
      eventHighlight(event, stampedes.has(event.time), frames),
    );
  }
  const seen = new Set<string>();
  for (const [i, frame] of frames.entries())
    frameHighlights(list, seen, frame, frames[i - 1]);
  return curate(list, start);
}
