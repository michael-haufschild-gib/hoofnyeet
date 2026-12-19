import { INCIDENT_WINDOW } from '../catalogue/escalation';
import type { PonyOutfit } from '../catalogue/cosmetics';
import type { GameState } from '../game-state';

/** Retained frames beyond this count are dropped from the oldest end. */
const FRAME_LIMIT = 2400;

// The phase clock resets to zero at settlement. Preserve the landing
// clock, excluding the part of the final interval spent in hit stop.
function closingTime(previous: GameState, time: number) {
  return (
    previous.phaseTime +
    Math.max(0, time - (previous.sceneTime ?? previous.time))
  );
}

// The renderer can change hats mid-flight. Keep its mutable state out of
// the captured pose and allocate only when either selection changes.
function poseOutfit({ hat, ponyId }: PonyOutfit, previous?: PonyOutfit) {
  return previous && previous.hat === hat && previous.ponyId === ponyId
    ? previous
    : { hat, ponyId };
}

// Open on the first shot with its sound. The storm and saucer wait
// for ignition. Other productions start as soon as the run-up begins.
// Footage without a bill or forecast keeps its original cut.
function inShot(state: GameState) {
  if (state.phase === 'flight' || state.phase === 'landing') return true;
  if (state.phase === 'runup') {
    if (state.firstRun) return false;
    if (state.weather) return state.weather.burning !== undefined;
    return !!state.bill;
  }
  if (!state.weather && !state.bill) return false;
  return state.phase === 'approach' || state.phase === 'compression';
}

/**
 * Capture one incident pose. Inputs between physics ticks update
 * that tick's sample, including a silent roll, a queued kick or a second thumb.
 * The same recording time always maps to exactly one post-input pose.
 */
export function recordPose(c: {
  frames: GameState[];
  recordTime: number;
  renderer: PonyOutfit;
  state: GameState;
}) {
  const { state, frames, recordTime } = c;
  const previous = frames[frames.length - 1];
  const closing = state.phase === 'results' && previous;
  if (!closing && !inShot(state)) return;
  const phaseTime = closing
    ? closingTime(closing, state.time)
    : state.phaseTime;
  const pose: GameState = {
    ...state,
    phase: closing ? 'landing' : state.phase,
    phaseTime,
    outfit: poseOutfit(c.renderer, previous?.outfit),
    time: recordTime,
    sceneTime: state.time,
    events: [],
    rings: [...state.rings],
  };
  if (previous?.time === recordTime) frames[frames.length - 1] = pose;
  else frames.push(pose);
  while (frames[1] && frames[1].time < recordTime - INCIDENT_WINDOW)
    frames.shift();
  if (frames.length > FRAME_LIMIT) frames.shift();
}
