import type { Boost } from '../catalogue/encores/banking';
import type { Demolition } from '../crash/demolition';
import { SCALE } from '../crash/stage';
import {
  bite,
  boogie,
  clout,
  kiss,
  opening,
  photocopy,
  spout,
} from './signature';
import { commute, drain, reward, scatter, type Rig } from './rig';

interface Beat {
  at: number;
  play: () => void;
}

function jelly(rig: Rig) {
  rig.stage.propel(9, 15, 24);
  rig.log.emit('boing', undefined, undefined, 0.66);
  reward(rig, 'trifle');
}

function reception(rig: Rig) {
  const { s, stage } = rig;
  if (stage.has('vows'))
    reward(
      rig,
      'vows',
      (s.crew?.team.length ?? 0) * (stage.has('bees') ? 1200 : 600),
    );
  if (stage.has('jury')) reward(rig, 'jury', Math.min(4, s.flips) * 300);
}

// Only the debit code calls this, so held buttons cannot mint bonus points.
function royalties(rig: Rig, chain: number, number: number) {
  const { stage, s } = rig;
  if (number <= 3 && stage.has('auditor'))
    reward(rig, 'auditor', s.ability === 'carbon' ? 800 : 400, number);
  if (chain === 1 && stage.has('rat')) reward(rig, 'rat', 350);
  if (chain >= 3 && stage.has('valve'))
    reward(rig, 'valve', 500 * chain, chain);
  if (chain >= 3 && s.ability === 'carbon') photocopy(rig, Math.min(4, chain));
}

function fracture(rig: Rig, number: number) {
  const { stage, log } = rig;
  if (number === 1 && stage.has('molar'))
    reward(rig, 'molar', rig.s.ability === 'dentures' ? 2100 : 900);
  if (number === 1 && stage.has('hatch')) {
    scatter(stage, 'panicEgg', 4);
    reward(rig, 'hatch');
    log.emit('foley-cork', undefined, undefined, 0.65);
  }
  if (number !== 2 || !stage.has('lifering')) return;
  reward(rig, 'lifering');
  if (rig.s.ability === 'flush') spout(rig, true);
  else stage.propel(14, 16, 28);
}

function sweets(rig: Rig, number: number) {
  const { stage, log } = rig;
  if (number === 4 && stage.has('pinata')) {
    reward(rig, 'pinata', 1200);
    const p = stage.focus.translation();
    log.gore('confetti', p.x * SCALE, p.y * SCALE, 1.7);
    log.emit('woodbreak', undefined, undefined, 0.68);
  }
  if (number === 6 && stage.has('giblets')) {
    reward(rig, 'giblets', 1800);
    scatter(stage, 'sausage', 5);
    log.emit('splat', undefined, undefined, 0.55);
  }
}

/** One local clock for a chosen loadout. Order can only advance, never
 * reschedule, so a missed frame, hit stop or second touch cannot play twice. */
export class LandingKit {
  private readonly rig: Rig;
  private readonly beats: Beat[] = [];
  private drainUntil = -1;

  constructor(rig: Rig) {
    this.rig = rig;
  }

  private schedule(offset: number, play: () => void) {
    this.beats.push({ at: this.rig.stage.elapsed + offset, play });
  }

  private powers() {
    const rig = this.rig;
    if (rig.s.ability === 'dentures') {
      this.schedule(0.46, () => bite(rig, 2));
      this.schedule(0.93, () => bite(rig, 3));
    }
    if (rig.s.ability === 'flush') {
      this.drainUntil = rig.stage.elapsed + 0.72;
      this.schedule(0.72, () => spout(rig, false));
    }
  }

  /** Equip before the first bounce. The missed jump keeps its short ending. */
  open(demolition: Demolition) {
    const rig = this.rig;
    if (rig.s.failed) return;
    opening(rig, demolition);
    this.powers();
    this.food();
    const { stage } = rig;
    if (stage.has('tram')) {
      this.schedule(6.12, () => commute(rig));
      if (stage.has('teapot')) this.schedule(7.76, () => commute(rig));
    }
    if (stage.has('vows') || stage.has('jury'))
      this.schedule(1.3, () => reception(rig));
    this.beats.sort((a, b) => b.at - a.at);
  }

  private food() {
    const rig = this.rig;
    const { stage, log } = rig;
    if (stage.has('trifle')) {
      this.schedule(2.6, () => jelly(rig));
      this.schedule(8.35, () => jelly(rig));
      if (stage.has('rat')) this.schedule(10.7, () => jelly(rig));
    }
    if (stage.has('fridge'))
      this.schedule(2.88, () => {
        scatter(stage, 'gear/cod', 3);
        reward(rig, 'fridge', 900);
        log.emit('glassbreak', undefined, undefined, 0.55);
      });
    if (stage.has('teapot'))
      this.schedule(4, () => {
        stage.propel(12, 12, 30);
        reward(rig, 'teapot');
        log.emit('foley-cork', undefined, undefined, 0.82);
      });
  }

  /** Resolve every scheduled beat up to the current physics tick. */
  step(dt: number) {
    const { stage } = this.rig;
    if (stage.elapsed < this.drainUntil) drain(stage, dt);
    while (this.beats.length) {
      const beat = this.beats[this.beats.length - 1];
      if (!beat || stage.elapsed < beat.at) break;
      this.beats.pop();
      beat.play();
    }
  }

  /** Only called after accepting the actual bounce on the bank. */
  bounce(number: number) {
    const rig = this.rig;
    const { stage, s } = rig;
    if (number <= 2) fracture(rig, number);
    if (number === 4 || number === 6) sweets(rig, number);
    if (s.ability === 'disco' && number <= 4) boogie(rig, number);
    if (s.ability === 'frog' && number % 3 === 0) kiss(rig);
    if (number > 6 && stage.has('coil')) {
      stage.propel(9, 15, 28);
      reward(rig, 'coil', 0, number - 6);
    }
  }

  /** Return velocity for Thrust to apply within its normal solver window. */
  pay(boost: Boost, number: number) {
    const rig = this.rig;
    const { stage, s } = rig;
    const { chain } = boost;
    royalties(rig, chain, number);
    if (chain === 1 && s.ability === 'cod') return clout(rig, false);
    if (chain < 2 || !stage.has('defib')) return 0;
    const bypass = chain >= 3 && stage.has('valve');
    reward(rig, 'defib', 0, bypass ? 2 : 1);
    return bypass ? 35 : 20;
  }
}
