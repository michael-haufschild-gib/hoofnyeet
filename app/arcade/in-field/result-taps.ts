import { useRef, type MouseEvent, type PointerEvent } from 'react';
import type { Derived } from '../../screens/derive-view';

// Two thumbs may trade places on every beat, including taps on the
// automatic finish strip after the pads go.
const gap = 360;
const rapid = 225;
const casualGap = 600;
type Tap = { x: number; y: number; at: number; kind: string };

interface Trail {
  other?: Tap;
  previous?: Tap;
  last?: Tap;
  continued?: number;
}

function near(p: Tap, e: PointerEvent) {
  const radius = e.pointerType === 'mouse' ? 9 : 32;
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
    return e.target.closest('.verdict-stage button, .topbar button');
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

/** The field and control strip are siblings. At their shared parent, keep a
 * burst of landing taps from spilling onto a button that appears underneath. */
export function useResultTaps({
  playing,
  crashing,
  replay,
  game,
  results,
}: Derived) {
  const trail = useRef<Trail>({});
  if (playing && crashing && !replay && !game.paused)
    return {
      onPointerDownCapture: (e: PointerEvent) => remember(trail.current, e),
    };
  if (!results) return;
  // A touch begun in play can send both mousedown and click to the new
  // button. Even focus alone lets a held Space activate it on release.
  function guardRelease(e: MouseEvent) {
    if (!e.detail) {
      // Keyboard and switch activation end the old gesture.
      trail.current = {};
      return;
    }
    if (!trail.current.last || !button(e)) return;
    e.preventDefault();
    e.stopPropagation();
  }
  return {
    onPointerDownCapture: (e: PointerEvent) => guard(trail.current, e),
    onMouseDownCapture: guardRelease,
    onClickCapture: guardRelease,
  };
}
