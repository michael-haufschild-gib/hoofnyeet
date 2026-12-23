/**
 * A frame that says nothing about steady presentation cost: the scene is idle,
 * or the delta is not a positive interval below the 0.25 s stall threshold.
 */
function unusableFrame(dt: number, active: boolean): boolean {
  return !active || !Number.isFinite(dt) || dt <= 0 || dt > 0.25;
}

/**
 * A sustained half-rate window: at least 0.6 s over 18 frames whose mean frame
 * time passes 1/42 s with more than 65% of frames late. Responds sooner than
 * the normal window to a genuinely slow scene. Eighteen samples prevent a
 * texture upload or one long task from lowering quality.
 */
function severeWindow(
  seconds: number,
  frames: number,
  lateFrames: number,
): boolean {
  return (
    seconds >= 0.6 &&
    frames >= 18 &&
    seconds / frames > 1 / 42 &&
    lateFrames / frames > 0.65
  );
}

/** The normal window has not gathered its 1.2 s or 20 frames of evidence yet. */
function shortWindow(seconds: number, frames: number): boolean {
  return seconds < 1.2 || frames < 20;
}

/** Mean frame time is past 1/55 s and more than 12% of frames arrived late. */
function overloadedWindow(
  seconds: number,
  frames: number,
  lateFrames: number,
): boolean {
  return seconds / frames > 1 / 55 && lateFrames / frames > 0.12;
}

/** Session-local presentation budget. Never alters simulation or saved preferences. */
export class RenderBudget {
  private level = 0;
  private seconds = 0;
  private frames = 0;
  private lateFrames = 0;
  private cooldown = 0.4;
  private pending = 0;
  private readonly handheld: boolean;
  readonly maximumResolution: number;

  constructor(
    resolution: number,
    handheld = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false,
  ) {
    this.handheld = handheld;
    this.maximumResolution = Math.max(0.5, Math.min(2, resolution || 1));
  }
  get resolution() {
    const scale = this.level < 2 ? 1 : this.level === 2 ? 0.75 : 0.5;
    return Math.min(
      this.maximumResolution,
      Math.max(1, this.maximumResolution * scale),
    );
  }
  get density() {
    if (this.level === 0) return 1;
    return this.level === 3 ? 0.35 : 0.55;
  }
  resetSampling() {
    this.pending = 0;
    this.seconds = this.frames = this.lateFrames = 0;
    this.cooldown = 0.4;
  }
  /** Two refreshes per image on a 120/144 Hz phone, one on 60/90 Hz.
   * Never postpone a press, landing, layout change, or a playback cut.
   * Return the full visual interval so effects keep their real speed. */
  presentation(dt: number, immediate: boolean, moving = false) {
    const span = this.pending + dt;
    // At 240 Hz a desktop would otherwise present three out of every
    // four frames. Deliver a regular 120 and keep all controller ticks.
    const interval = this.handheld ? 0.012 : moving ? 1 / 180 : 0;
    if (!immediate && dt > 0 && dt < 0.0098 && span + 1e-8 < interval) {
      this.pending = span;
      return undefined;
    }
    this.pending = 0;
    return dt === 0 ? 0 : Math.min(span, 0.1);
  }

  sample(dt: number, active: boolean) {
    if (unusableFrame(dt, active)) {
      this.resetSampling();
      return false;
    }
    if (this.level === 3) return false;
    if (this.cooldown > 0) {
      this.cooldown -= dt;
      return false;
    }
    this.seconds += dt;
    this.frames++;
    if (dt > 1 / 50) this.lateFrames++;
    const severe = severeWindow(this.seconds, this.frames, this.lateFrames);
    if (!severe && shortWindow(this.seconds, this.frames)) return false;
    const overloaded = overloadedWindow(
      this.seconds,
      this.frames,
      this.lateFrames,
    );
    this.seconds = this.frames = this.lateFrames = 0;
    if (!overloaded) return false;
    this.level++;
    this.cooldown = severe ? 0.2 : 0.4;
    return true;
  }
}
