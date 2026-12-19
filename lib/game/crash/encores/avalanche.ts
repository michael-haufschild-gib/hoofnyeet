import { eggOn } from '../../catalogue/encores/antics';
import { random } from '../../content';
import { Act, type Theatre } from '../comedy/act';
import { checkBaggage } from '../comedy/baggage';
import { Calls } from '../comedy/calls';
import { GROUND_MOVES } from '../comedy/powers';
import type { Action, GameState } from '../../game-state';
import type { AftermathDirector } from '../aftermath';
import type { HazardDirector } from '../hazards';
import type { Demolition } from '../demolition';
import { breakJam } from '../comedy/bottleneck';
import { Coast } from '../comedy/coast';
import { Director } from '../comedy/director';
import { LastLaugh } from '../comedy/pile';
import type { CrashStage, Piece } from '../stage';
import type { CarnageLog } from '../log';
import { brakeAt, lastBoost } from '../../catalogue/encores/banking';
import type { CrashShow } from '../../catalogue/crash-show';

/** The live tumble, the rolling bill and the automatic curtain call share
 * one clock. Only the followed rig receives continuing traction. */
export class Avalanche {
  private readonly motion: Coast;
  private readonly theatre: Theatre;
  private readonly power: GameState['ability'];
  private readonly ending: LastLaugh;
  private readonly director: Director;
  private readonly demolition: Demolition;

  constructor(
    stage: CrashStage,
    log: CarnageLog,
    s: GameState,
    demolition: Demolition,
  ) {
    this.demolition = demolition;
    this.motion = new Coast(s);
    const roll = random(s.seed ^ 0xa79d);
    this.theatre = {
      stage,
      log,
      calls: new Calls(),
      roll,
      contentVersion: s.contentVersion,
    };
    checkBaggage(this.theatre, s.seed, s.crew?.entrails);
    this.power = s.ability;
    this.director = new Director(this.theatre);
    this.ending = new LastLaugh(this.theatre, s.world, s.seed);
  }
  /** The bank owns every paid impulse. Fill the gaps without creating
   * counterfeit bounces or touching the thermals of a paid rocket. */
  react(previous: CrashShow, show: CrashShow, key: Action) {
    const bank = show.bank;
    if (key === 'secondary' && bank && bank.boosts !== previous.bank?.boosts)
      this.play(lastBoost(bank)?.chain ?? 1);
    const old = show.antics;
    if (!old || show.stomp) return show;
    const { stage, log } = this.theatre;
    const antics = eggOn(old, key, stage.elapsed, previous !== show);
    if (antics === old) return show;
    if (antics.gloveAt !== old.gloveAt) {
      this.ending.wave(true);
      log.emit('donkey-punch', undefined, undefined, 0.65);
    }
    if (antics.devilAt !== old.devilAt) {
      this.ending.wave(false);
      log.emit('hell-burp', undefined, undefined, 0.62);
    }
    return { ...show, antics };
  }
  private play(chain: number) {
    GROUND_MOVES[this.power](
      new Act(this.theatre),
      Math.min(3, Math.max(1, chain)),
    );
  }
  get ready() {
    return this.ending.ready;
  }
  step(
    dt: number,
    hazards: HazardDirector,
    after: AftermathDirector,
    show?: CrashShow,
  ) {
    if (!show) return;
    const { stage, calls } = this.theatre;
    if (show.stomp && !this.ending.ready) this.ending.skip();
    calls.tick(stage.elapsed, dt);
    const brake = brakeAt(show.bank);
    const finish = !!show.stomp || stage.elapsed >= brake;
    if (
      !show.stomp &&
      this.motion.step(stage, dt, finish, show.antics?.devilAt)
    ) {
      after.clearLine();
      breakJam(this.theatre, hazards);
    }
    this.demolition.swingHead(dt, show, finish);
    if (!finish) return this.director.step(this.motion.stuck, show);
    const v = stage.focus.linvel();
    const stopped =
      stage.focus.translation().y > -2.65 &&
      Math.abs(v.y) < 5 &&
      Math.abs(v.x) < 8;
    this.ending.step(show, stopped, brake, this.director);
  }
  contact(a?: Piece, b?: Piece) {
    this.demolition.fallingCargo(a, b);
    const { calls } = this.theatre;
    calls.touch(a, b);
    calls.touch(b, a);
  }
}
