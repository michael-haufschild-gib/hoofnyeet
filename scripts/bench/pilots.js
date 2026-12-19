import { automaticFinish, controlPair } from '../../app/arcade/pads.ts';
import { random } from '../../lib/game/content.ts';
import { holdRun } from '../../lib/game/session/gallop.ts';

export const PLAYERS = ['cue', 'casual', 'mash'];

// Mirror ActionPads. Keep the published button states until another view
// arrives. A live reference into a mutable crew list could reveal a cue early.
function controls({ game, run }) {
  if ((game.wreck && game.jumpMiss) || automaticFinish(game)) return;
  return controlPair(game, holdRun(run));
}

function highlighted(pair, phase) {
  if (pair.secondary.hot && !pair.secondary.disabled) return 'secondary';
  if (pair.primary.hot && !pair.primary.disabled) return 'primary';
  if (phase === 'flight' && !pair.primary.disabled) return 'primary';
  return undefined;
}

// The cue follower commits to a lit button even if the hint changes during
// the reaction. No velocity, physics timers, or aim. All delays are in ms.
export class Pilot {
  constructor(player, seed) {
    this.player = player;
    this.rng = random(seed);
    // Occasionally look away for a quarter second just as JUMP lights.
    const distracted = this.rng() < 0.05;
    this.delay = 155 + 145 * this.rng() + (distracted ? 250 : 0);
    this.report = {
      distracted,
      delay: Math.round(this.delay),
      jumpMs: null,
    };
  }

  enter(now, phase) {
    this.phase = phase;
    const start = now + 155 + 130 * this.rng();
    this.next = this.player === 'cue' && phase !== 'runup' ? 0 : start;
    this.queued = undefined;
    this.alternating = 'secondary';
  }

  run(now, pair) {
    if (pair.secondary.hot) this.cue ??= now;
    if (this.report.jumpMs !== null) return;
    if (this.cue !== undefined && now >= this.cue + this.delay) {
      this.report.jumpMs = Math.round(now - this.cue);
      return 'secondary';
    }
    if (now < this.next) return;
    this.next =
      this.player === 'casual' ? now + 155 + 170 * this.rng() : Infinity;
    return 'primary';
  }

  follow(now, pair) {
    if (!this.queued) {
      this.queued = highlighted(pair, this.phase);
      if (!this.queued) return;
      this.next = Math.max(now, this.next) + 155 + this.rng() * 145;
    }
    if (now < this.next) return;
    const side = this.queued;
    this.queued = undefined;
    this.next = now + 40 + this.rng() * 90;
    return side;
  }

  tap(now) {
    if (this.player === 'mash') {
      this.next = now + 92 + this.rng() * 103;
      this.alternating =
        this.alternating === 'primary' ? 'secondary' : 'primary';
      return this.alternating;
    }
    this.next = now + 175 + 270 * this.rng() + (this.rng() < 0.1 ? 460 : 0);
    return this.rng() < 0.5 ? 'primary' : 'secondary';
  }

  decide(now, phase, pair) {
    if (!pair) return;
    if (this.phase !== phase) this.enter(now, phase);
    if (phase === 'runup') return this.run(now, pair);
    const vault = phase === 'approach' || phase === 'compression';
    if (!vault && phase !== 'flight' && phase !== 'landing') return;
    if (this.player === 'cue') return this.follow(now, pair);
    if (now < this.next) return;
    return this.tap(now);
  }
}

const pad = { primary: 'pad-1-primary', secondary: 'pad-2-secondary' };

export class TouchPlayer {
  presses = { primary: 0, secondary: 0, disabled: 0 };
  phases = {};
  finish = 0;
  idle = 0;
  longest = 0;

  constructor(session, player, seed, hz) {
    this.game = session.game;
    this.latest = session.latest;
    this.hz = hz;
    this.pilot = new Pilot(player, seed);
  }

  observe(phase) {
    this.phases[phase] = (this.phases[phase] ?? 0) + 1;
    if (phase !== 'landing' && phase !== 'flight') return;
    const pair = this.pair;
    if (!pair && phase === 'landing') this.finish++;
    const locked = !pair || (pair.primary.disabled && pair.secondary.disabled);
    this.idle = locked ? this.idle + 1 : 0;
    this.longest = Math.max(this.longest, this.idle);
  }

  press(side, phase) {
    if (this.pair[side].disabled) {
      this.presses.disabled++;
      return;
    }
    this.presses[side]++;
    this.game.pointerDown(pad[side], side, 'touch');
    const held =
      side === 'primary' && phase === 'runup' && this.pilot.player !== 'casual';
    if (!held) this.game.releaseControl(pad[side]);
  }

  input = (frame) => {
    const current = this.latest();
    const phase = current.game.phase;
    if (current !== this.view) {
      if (this.view?.game.phase === 'runup' && phase !== 'runup')
        this.game.releaseControl(pad.primary);
      this.view = current;
      this.pair = controls(current);
    }
    this.observe(phase);
    const side = this.pilot.decide(
      ((frame - 1) * 1000) / this.hz,
      phase,
      this.pair,
    );
    if (side) this.press(side, phase);
  };

  stats() {
    const seconds = (n) => +(n / this.hz).toFixed(3);
    const phases = {};
    for (const key of Object.keys(this.phases))
      phases[key] = seconds(this.phases[key]);
    return {
      ...this.pilot.report,
      presses: this.presses,
      phases,
      finish: seconds(this.finish),
      idleTail: seconds(this.idle),
      longestIdle: seconds(this.longest),
    };
  }
}
