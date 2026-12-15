import { replayFrame, replayLeadIn } from '../replay';
import type { GameState } from '../game-state';
import {
  advanceTime,
  DEFAULT_PLAYBACK_SPEED,
  PLAYBACK_SPEEDS,
  seekReplay,
  replayPosition,
  type PlaybackTimeline,
  type PlaybackEvent,
} from './timeline';

/**
 * A single reading of a recorded incident. Game time, results and recordings
 * are never mutated by transport controls. Starting a replay includes sound
 * at the first tick. A seek includes the same effects without their sound.
 */
export class Playhead {
  readonly timeline: PlaybackTimeline;
  sample: GameState;
  time = 0;
  speed = DEFAULT_PLAYBACK_SPEED;
  private next: number;

  constructor(timeline: PlaybackTimeline) {
    this.timeline = timeline;
    this.sample = replayFrame(timeline.frames, timeline.start);
    const from = timeline.events.findIndex((e) => e.time >= timeline.start);
    this.next = from < 0 ? timeline.events.length : from;
  }

  get ended() {
    return this.time >= this.timeline.duration;
  }

  /** Rebuild any exhaust or burst already in progress when the clip begins. */
  leadIn() {
    const { events, frames, start } = this.timeline;
    return replayLeadIn(events, frames, start);
  }

  /** Move to a still frame, returning the active visual effects to restore. */
  seek(elapsed: number) {
    const at = seekReplay(this.timeline, elapsed);
    this.sample = at.frame;
    this.time = at.time;
    this.next = at.nextEvent;
    return at.effects;
  }

  /** Reject invalid rates including an empty select during rapid transitions. */
  setSpeed(value: number) {
    if (PLAYBACK_SPEEDS.includes(value)) this.speed = value;
  }

  /** Play everything since the previous sample exactly once, including ties. */
  advance(dt: number, emit: (event: PlaybackEvent) => void) {
    const time = advanceTime(this.timeline, this.time, dt, this.speed);
    const { at, nextEvent } = replayPosition(this.timeline, time);
    while (this.next < nextEvent) {
      const event = this.timeline.events[this.next++];
      if (event) emit(event);
    }
    this.time = time;
    this.sample = replayFrame(this.timeline.frames, at);
  }

  /** UI reads the small transport state. Full recordings stay out of React. */
  controls() {
    const { duration, landmarks } = this.timeline;
    return { time: this.time, speed: this.speed, duration, landmarks };
  }
}
