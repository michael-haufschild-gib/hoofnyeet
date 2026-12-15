import { random } from '../../content';
import { Act, type Theatre } from '../comedy/act';
import { checkBaggage } from '../comedy/baggage';
import { Calls } from '../comedy/calls';
import { GROUND_MOVES } from '../comedy/powers';
import type { GameState } from '../../game-state';
import type { HazardDirector } from '../hazards';
import { breakJam } from '../comedy/bottleneck';
import { Coast } from '../comedy/coast';
import { Director } from '../comedy/director';
import { LastLaugh } from '../comedy/pile';
import type { CrashStage, Piece } from '../stage';
import type { CarnageLog } from '../log';
import { brakeAt } from '../../catalogue/encores/banking';
import type { CrashShow } from '../../catalogue/crash-show';

/** The live tumble, the rolling bill and the automatic curtain call share
 * one clock. Only the followed rig receives continuing traction. */
export class Avalanche {
  private readonly motion: Coast;
  private readonly theatre: Theatre;
  private readonly power: GameState['ability'];
  private readonly ending: LastLaugh;
  private readonly director: Director;

  constructor(stage: CrashStage, log: CarnageLog, s: GameState) {
    this.motion = new Coast(s);
    const roll = random(s.seed ^ 0xa79d);
    this.theatre = { stage, log, calls: new Calls(), roll };
    checkBaggage(this.theatre, s.seed, s.crew?.entrails);
    this.power = s.ability;
    this.director = new Director(this.theatre);
    this.ending = new LastLaugh(this.theatre);
  }
  play(chain: number) {
    GROUND_MOVES[this.power](
      new Act(this.theatre),
      Math.min(3, Math.max(1, chain)),
    );
  }
  get ready() {
    return this.ending.ready;
  }
  step(dt: number, hazards: HazardDirector, show?: CrashShow) {
    if (!show) return;
    const { stage, calls } = this.theatre;
    calls.tick(stage.elapsed, dt);
    const brake = brakeAt(show.bank);
    const finish = stage.elapsed >= brake;
    if (!show.stomp && this.motion.step(stage, dt, finish))
      breakJam(this.theatre, hazards);
    if (!finish) return this.director.step(this.motion.stuck);
    const v = stage.focus.linvel();
    const stopped =
      stage.focus.translation().y > -2.65 &&
      Math.abs(v.y) < 5 &&
      Math.abs(v.x) < 8;
    this.ending.step(show, stopped, brake, this.director);
  }
  contact(a?: Piece, b?: Piece) {
    const { calls } = this.theatre;
    calls.touch(a, b);
    calls.touch(b, a);
  }
}
