import type { Piece } from '../stage';

type Strike = (piece: Piece | undefined) => void;

interface Contact {
  test: (body: Piece | undefined) => boolean;
  cue: Strike;
  brush?: Strike;
}

interface Interval {
  at: number;
  stop: number;
  apply: (age: number, dt: number) => void;
}

/** The sim clock owns every entrance, including in replay recording. A
 * contact may be offered from inside Rapier's event drain. No actor can
 * enter or leave the world until both queues have been drained. */
export class Calls {
  private later: { at: number; perform: () => void }[] = [];
  private contacts = new WeakMap<Piece, Contact>();
  private continuous: Interval[] = [];

  at(at: number, perform: () => void) {
    this.later.push({ at, perform });
  }

  until(at: number, duration: number, apply: Interval['apply']) {
    this.continuous.push({ at, stop: at + duration, apply });
  }

  /** Other productions may borrow a prop only after its own cue. */
  armed(actor: Piece) {
    return this.contacts.has(actor);
  }

  watch(actor: Piece, test: Contact['test'], cue: Strike, brush?: Strike) {
    this.contacts.set(actor, { test, cue, brush });
  }

  touch(actor?: Piece, other?: Piece) {
    if (!actor) return;
    const contact = this.contacts.get(actor);
    if (!contact) return;
    if (!contact.test(other)) {
      const brush = contact.brush;
      if (brush && other) this.at(0, () => brush(other));
      return;
    }
    this.contacts.delete(actor);
    this.at(0, () => contact.cue(other));
  }

  tick(now: number, dt: number) {
    if (this.later.length) this.dispatch(now);
    if (!this.continuous.length) return;
    let live = 0;
    for (const job of this.continuous) {
      if (now >= job.stop) continue;
      if (now >= job.at) job.apply(now - job.at, dt);
      this.continuous[live++] = job;
    }
    this.continuous.length = live;
  }

  private dispatch(now: number) {
    let live = 0;
    for (const job of this.later) {
      if (now < job.at) this.later[live++] = job;
      else job.perform();
    }
    this.later.length = live;
  }
}
