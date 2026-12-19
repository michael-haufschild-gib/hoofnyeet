import {
  useRef,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import type { Derived } from '../../screens/derive-view';

// Two thumbs may trade places on every beat, including taps on the
// automatic finish strip after the pads go.
const gap = 360;
const rapid = 225;
const casualGap = 600;
type Tap = { x: number; y: number; at: number; kind: string };

interface Trail {
  playTouch?: boolean;
  resume?: Tap;
  other?: Tap;
  previous?: Tap;
  last?: Tap;
  continued?: number;
}

function near(
  p: Tap,
  e: PointerEvent,
  radius = e.pointerType === 'mouse' ? 9 : 32,
) {
  return (
    p.kind === e.pointerType &&
    Math.hypot(p.x - e.clientX, p.y - e.clientY) <= radius
  );
}

function contact(e: PointerEvent): Tap {
  return { x: e.clientX, y: e.clientY, at: e.timeStamp, kind: e.pointerType };
}

function remember(trail: Trail, e: PointerEvent) {
  if (
    !(e.target instanceof Element) ||
    !e.target.closest('.play-controls, canvas')
  )
    return;
  // Keep the spot immediately before a double tap. Judge the rhythm
  // from the most recent pair, not a possible stall before that pair.
  const { previous, last } = trail;
  trail.other = last && near(last, e) ? previous : undefined;
  trail.previous = last;
  trail.last = contact(e);
  trail.continued = undefined;
}

// The very first result tap can be a switch to the other pad. A fast
// run across the width of the controls at the same height is distinctive.
// After this one transition, require the recorded thumb positions again.
function swap(trail: Trail, last: Tap, e: PointerEvent) {
  const { other, previous, continued } = trail;
  if (!other || !previous || continued !== undefined) return false;
  const speed = Math.max(
    last.at - previous.at,
    previous.at - other.at,
    e.timeStamp - last.at,
  );
  return (
    speed <= rapid &&
    Math.abs(e.clientY - last.y) <= 32 &&
    Math.abs(e.clientX - last.x) >= window.innerWidth * 0.42
  );
}

function sameRhythm(interval: number, fresh: number) {
  // Allow some variation around two taps a second. A pause after a fast
  // burst must still let the player hit that very same spot straight away.
  const limit = Math.max(gap, Math.min(casualGap, interval * 1.5));
  // A stalled frame can push the penultimate press far back. Two
  // familiar positions only a few milliseconds apart still form a pair.
  return fresh <= limit && (interval <= limit || fresh <= rapid);
}

function continuesBurst(trail: Trail, e: PointerEvent) {
  const { previous, last, continued } = trail;
  if (
    !previous ||
    !last ||
    previous.kind !== last.kind ||
    last.kind !== e.pointerType
  )
    return false;
  const beat = continued ?? last.at;
  if (!sameRhythm(last.at - previous.at, e.timeStamp - beat)) return false;
  // A one-thumb run can outlast the entire card entrance. Only a
  // break in the rhythm or a move to a new position ends the burst.
  if (near(last, e)) return true;
  const other = near(previous, e) ? previous : trail.other;
  const known = other && near(other, e);
  if (!known && !swap(trail, last, e)) return false;
  trail.other = undefined;
  trail.previous = { ...last, at: beat };
  trail.last = known ? { ...other, at: e.timeStamp } : contact(e);
  return true;
}

function button(e: MouseEvent) {
  if (e.target instanceof Element)
    return e.target.closest(
      '.verdict-stage button, .topbar button, [data-slot="pause-content"] button',
    );
  return null;
}

function guard(trail: Trail, e: PointerEvent) {
  if (!continuesBurst(trail, e)) {
    trail.other = trail.previous = trail.last = undefined;
    return;
  }
  // One thumb may land on empty space while the other hits a button.
  trail.continued = e.timeStamp;
  if (!button(e)) return;
  e.preventDefault();
  e.stopPropagation();
}

// Either thumb can resume while the other stays down. Only an immediate
// repeat at that spot on the field still belongs to the dialog.
function fieldPress(
  trail: Trail,
  e: PointerEvent,
  { game, crashing }: Derived,
) {
  const resume = trail.resume;
  trail.resume = undefined;
  if (game.paused) {
    if (
      e.pointerType === 'touch' &&
      e.target instanceof Element &&
      e.target.closest('[data-resume]')
    )
      trail.resume = contact(e);
    return;
  }
  if (
    resume &&
    e.target instanceof HTMLCanvasElement &&
    e.timeStamp - resume.at <= rapid &&
    near(resume, e, 8)
  ) {
    e.preventDefault();
    e.stopPropagation();
  } else if (crashing) remember(trail, e);
}

// A compatibility click can land on Home in a new Pause dialog. WebKit
// gives that click a mouse ID even when the press was a touch. Follow
// the originating primary press until a new one arrives on the menu.
function press(trail: Trail, e: PointerEvent, view: Derived) {
  if (e.isPrimary)
    trail.playTouch =
      !view.results && !view.game.paused && e.pointerType === 'touch';
  if (view.results) guard(trail, e);
  else fieldPress(trail, e, view);
}

function guardRelease(
  trail: RefObject<Trail>,
  e: MouseEvent,
  results: boolean,
) {
  if (!e.detail) {
    // Keyboard and switch activation end the old gesture.
    trail.current = {};
    return;
  }
  if (!trail.current.playTouch && !(results && trail.current.last)) return;
  if (!button(e)) return;
  e.preventDefault();
  e.stopPropagation();
}

/** Keep an interrupted touch with its original controls and a burst of
 * landing taps off the buttons that replace the field. */
export function useResultTaps(view: Derived) {
  const trail = useRef<Trail>({});
  if (!view.results && (!view.playing || view.replay)) return;
  const release =
    view.results || view.game.paused
      ? (e: MouseEvent) => guardRelease(trail, e, view.results)
      : undefined;
  return {
    onKeyDownCapture: () => {
      trail.current.resume = undefined;
    },
    onPointerDownCapture: (e: PointerEvent) => press(trail.current, e, view),
    onMouseDownCapture: release,
    onClickCapture: release,
  };
}
