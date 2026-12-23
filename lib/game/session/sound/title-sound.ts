import type { GameSession } from '../session-view';

// Whatever a browser may count as permission. A touch counts on release.
const GESTURES = [
  'pointerdown',
  'pointerup',
  'touchend',
  'click',
  'keydown',
] as const;

/** Menus own the speakers here. A round starts and pauses its own sound. */
function inMenu(c: GameSession) {
  if (c.disposed || c.exporting || c.graphicsLost || document.hidden)
    return false;
  return c.screen !== 'game' && !c.preparation && !c.audio.muted;
}

/** Open the device and let the band of the current menu in. */
export async function wakeSound(c: GameSession) {
  const state = c.state;
  const ready = c.audio.unlock();
  if (c.audio.waiting) c.publish();
  await ready;
  // Publishing a menu also cues its music on a running device.
  if (c.state === state && inMenu(c)) c.publish();
}

/** The band waits until a gesture has run its course, because a press on
 * Play leaves the title for good. */
class Doorman {
  private owed = false;
  private turn?: ReturnType<typeof setTimeout>;
  private readonly c: GameSession;

  constructor(c: GameSession) {
    this.c = c;
  }

  readonly enter = () => {
    if (inMenu(this.c)) void wakeSound(this.c);
  };

  readonly gesture = ({ type }: Event) => {
    if (!inMenu(this.c)) return;
    if (this.c.audio.context?.state !== 'running') this.open();
    if (type === 'click' || type === 'keydown') this.cue();
  };

  // Permission is only valid inside the browser's own event.
  private open() {
    this.owed = true;
    void this.c.audio.unlock();
  }

  private cue() {
    if (!this.owed) return;
    this.owed = false;
    clearTimeout(this.turn);
    this.turn = setTimeout(this.enter);
  }

  leave() {
    clearTimeout(this.turn);
  }
}

/**
 * Start the title music with the page wherever the browser allows it.
 * Otherwise the first gesture anywhere opens the device, even beside a
 * button. Returning to the tab plays on.
 */
export function bindSound(c: GameSession) {
  const door = new Doorman(c);
  const options = { capture: true, passive: true };
  for (const type of GESTURES)
    window.addEventListener(type, door.gesture, options);
  window.addEventListener('focus', door.enter);
  document.addEventListener('visibilitychange', door.enter);
  door.enter();
  return () => {
    door.leave();
    for (const type of GESTURES)
      window.removeEventListener(type, door.gesture, options);
    window.removeEventListener('focus', door.enter);
    document.removeEventListener('visibilitychange', door.enter);
  };
}
