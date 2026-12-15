import type { CSSProperties } from 'react';
import {
  Check,
  ChevronDown,
  Film,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { PLAYBACK_SPEEDS } from '@/lib/game/playback/timeline';
import type { ViewState } from '@/lib/game/controller';
import type { ControllerRef } from '../screens/types';

type Reading = NonNullable<ViewState['playback']>;

function labelAt({ landmarks, time }: Reading) {
  let label = 'Replay';
  for (const mark of landmarks) {
    if (mark.time > time) break;
    if (time - mark.time < 1.9) label = mark.label;
  }
  return label;
}

function markPosition(
  time: number,
  span: number,
): CSSProperties & { '--at': string } {
  return { '--at': (time / span) * 100 + '%' };
}

function Ruler({
  reading,
  controller,
}: {
  reading: Reading;
  controller: ControllerRef;
}) {
  const { time, duration, landmarks } = reading;
  const label = labelAt(reading);
  const span = duration || 1;
  return (
    <div className="replay-ruler">
      <div className="replay-slug">
        <Film size={16} aria-hidden="true" />
        <span>{label}</span>
        <small>
          {time.toFixed(1)} / {duration.toFixed(1)} s
        </small>
      </div>
      <div className="replay-slider">
        <div className="replay-track" aria-hidden="true">
          <progress value={time} max={span} />
          {landmarks.map((mark) => (
            <i
              key={mark.time}
              className={'mark-' + mark.kind}
              style={markPosition(mark.time, span)}
            />
          ))}
        </div>
        <input
          type="range"
          aria-label="Replay timeline"
          aria-valuetext={time.toFixed(2) + ' seconds, ' + label}
          min={0}
          max={span}
          step="any"
          value={time}
          onPointerDown={() => controller.current?.pause(true)}
          onChange={(e) =>
            controller.current?.seek(e.currentTarget.valueAsNumber)
          }
        />
      </div>
    </div>
  );
}

/** Replace live pads with a scrubber, jump points and slow motion. */
export function ReplayDeck({
  reading,
  controller,
  paused,
}: {
  reading: Reading;
  controller: ControllerRef;
  paused: boolean;
}) {
  return (
    <section className="replay-deck" aria-label="Replay controls">
      <div className="replay-shuttle">
        <button
          aria-label="Previous highlight"
          onClick={() => controller.current?.jumpToHighlight(-1)}
        >
          <SkipBack />
        </button>
        <button
          className="shuttle-play"
          aria-label={paused ? 'Play replay' : 'Pause replay'}
          onClick={() => controller.current?.pause()}
        >
          {paused ? <Play /> : <Pause />}
        </button>
        <button
          aria-label="Next highlight"
          onClick={() => controller.current?.jumpToHighlight(1)}
        >
          <SkipForward />
        </button>
      </div>
      <Ruler reading={reading} controller={controller} />
      <div className="replay-rate">
        <select
          aria-label="Playback speed"
          value={reading.speed}
          onChange={(e) =>
            controller.current?.setReplaySpeed(Number(e.currentTarget.value))
          }
        >
          {PLAYBACK_SPEEDS.map((speed) => (
            <option key={speed} value={speed}>
              {speed}×
            </option>
          ))}
        </select>
        <ChevronDown size={16} strokeWidth={3} />
      </div>
      <button
        className="skip-replay"
        onClick={() => controller.current?.skipReplay()}
      >
        <Check strokeWidth={3.5} /> Done
      </button>
    </section>
  );
}
