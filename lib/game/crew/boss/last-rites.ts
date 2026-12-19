import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { CrashFrame } from '../../catalogue/wreck';
import { smoothStep } from '../../weather/clock';
import { WALL_SHUT } from '../../effects/motion/rupture';
import type { ArcadeShot } from '../sightlines';
import { INK } from '../ink';
import { bossSeat, inSight } from './seat';

type Prints = Record<string, Texture>;

function cel(name: string) {
  return new Sprite({ label: name, visible: false, anchor: 0.5 });
}

// Two flat wings, each with a meaty hinge. Flip cels when the feather
// tips pass through horizontal, not while the wing is at full span.
function flap(
  wing: Sprite,
  art: Prints,
  side: number,
  beat: number,
  size: number,
) {
  const up = beat >= 0;
  wing.visible = size > 0;
  if (!wing.visible) return;
  wing.texture = (up ? art.bossWing : art.bossDown) ?? Texture.EMPTY;
  wing.anchor.set(0.13, up ? 0.82 : 0.2);
  wing.setSize(90 * size, (29 + 53 * Math.abs(beat)) * size);
  wing.scale.x = side * Math.abs(wing.scale.x);
  wing.position.set(side * 47, 0);
  wing.rotation = side * ((up ? 0.27 : -0.27) - 0.23 * beat);
}

const life = 2.22;
const span = 264;

// The dynamite tear already fills the frame with the wounded opponent.
// Wait for the paper to close, even when seeking directly past the blast.
function ageAt(wreck: CrashFrame, at: number, still: boolean) {
  if (still) return wreck.time - at;
  const blast = wreck.carnage?.cues.find(
    (cue) =>
      cue.kind === 'nuclear' && cue.at <= at + 0.13 && cue.at + WALL_SHUT > at,
  );
  return wreck.time - (blast ? blast.at + WALL_SHUT : at);
}

// The coronation lasts until the first good whack. Use the contact
// clock rather than integrating a spring so the bounce also rewinds.
function knock(wreck: CrashFrame, still: boolean) {
  const hit = wreck.bossHit;
  if (still || !hit) return 0;
  const age = wreck.time - hit.at;
  return smoothStep(0, 0.13, age) * (1 - smoothStep(0.13, 0.49, age));
}

/** The crown identifies the live opponent among identical obstacles.
 * After the actual last hit the same costume sprouts wings. The boss can
 * leave the physics stage mid-flap without cutting off the punchline. */
export class LastRites extends Container {
  private readonly jet = cel('heaven-propulsion');
  private readonly left = cel('left-feathers');
  private readonly right = cel('right-feathers');
  private readonly face = cel('departed');
  private readonly hat = cel('royal-halo');
  private readonly jewels = new Graphics({ label: 'crown-jewels' });
  private score = -1;
  private quota = 0;
  private readonly word = cel('knockout');

  constructor() {
    super({ label: 'last-rites', visible: false, eventMode: 'none' });
    this.addChild(
      this.jet,
      this.left,
      this.right,
      this.face,
      this.hat,
      this.jewels,
      this.word,
    );
  }

  /** Space the masked planet can use on either side. */
  get area() {
    if (!this.visible || !this.face.visible) return;
    const half = span * this.scale.x * 0.5;
    return {
      left: this.x - half,
      right: this.x + half,
      top: this.y - half,
      bottom: this.y + half,
    };
  }

  // The red band on the 160px crown carries two or three empty sockets.
  // Set stones in them on contact, even if the first two hits coincide.
  private stud(hits: number, goal: number) {
    this.jewels.visible = goal > 1;
    if (!this.jewels.visible || (this.score === hits && this.quota === goal))
      return;
    this.score = hits;
    this.quota = goal;
    this.jewels.clear();
    for (let i = 0; i < goal; i++) {
      const x = (i - (goal - 1) / 2) * 36;
      const y = 45 - x * 0.15;
      this.jewels.circle(x + 9, y, 16).fill(INK.plum);
      if (i < hits) {
        this.jewels.circle(x + 9, y, 11).fill(INK.blue);
        this.jewels.circle(x + 6, y - 4, 5).fill(INK.cream);
      }
    }
  }

  crown(
    shot: ArcadeShot,
    wreck: CrashFrame,
    print: Texture,
    still: boolean,
    goal: number,
  ) {
    const boss = wreck.bodies.find((b) => b.boss);
    if (!boss?.alpha || wreck.show?.stomp) return;
    const x = shot.x + (boss.x - wreck.focusX) * shot.zoom;
    const y = shot.y + (boss.y - wreck.focusY) * shot.zoom;
    if (!inSight(shot, x, y)) return;
    const size = Math.min(85, Math.max(47, boss.w * shot.zoom * 0.55));
    const bob = still ? 0 : Math.sin(wreck.time * 12);
    const hop = knock(wreck, still);
    const high =
      y - boss.h * shot.zoom * 0.44 - size * (0.44 + 0.55 * hop) + 4 * bob;
    const seat = bossSeat(shot, x, high, 1.3 * size * (1 + 0.15 * hop));
    if (seat.size < 37) return;
    this.visible = this.hat.visible = true;
    this.word.visible = this.face.visible = this.jet.visible = false;
    this.left.visible = this.right.visible = false;
    this.alpha = boss.alpha;
    this.position.set(seat.x, seat.y);
    this.scale.set(seat.size / (1.3 * 160));
    this.rotation = -0.1 - bob * 0.1 + hop * 0.52;
    this.stud(wreck.bossHits, goal);
    this.hat.texture = print;
    this.hat.position.set(0, 0);
    this.hat.rotation = 0;
    this.hat.setSize(160);
  }

  fly(
    shot: ArcadeShot,
    wreck: CrashFrame,
    at: number,
    print: Texture,
    art: Prints,
    still: boolean,
  ) {
    const age = ageAt(wreck, at, still);
    if (age < 0 || age >= life || wreck.show?.stomp) return;
    // Reserve one corner for the whole animation. Avoid chasing a rapidly
    // tumbling head from side to side and leave the right to the jury.
    const available = shot.bottom - shot.top;
    const size = Math.min(302, shot.w * 0.49, available * 0.81);
    const seat = bossSeat(
      shot,
      Math.min(shot.w * 0.18, size * 0.67),
      shot.top + Math.min(size * 0.59, available * 0.44),
      size,
    );
    if (seat.size < 64) return;
    this.jewels.visible = false;
    this.rotation = 0;
    this.visible = true;
    this.position.set(seat.x, seat.y);
    this.scale.set(seat.size / span);
    this.alpha = still ? 1 : 1 - smoothStep(1.99, life, age);
    this.pose(art, print, still ? 0.95 : age, still);
  }

  private pose(art: Prints, print: Texture, t: number, still: boolean) {
    const enter = smoothStep(0.04, 0.31, t);
    const recoil = Math.sin(enter * Math.PI);
    const wind = smoothStep(1.24, 1.52, t) * (1 - smoothStep(1.52, 1.69, t));
    const lift = smoothStep(1.58, life, t);
    const beat = still ? 0.84 : Math.sin((t - 0.35) * 14);
    const open = smoothStep(0.32, 0.59, t);
    const y = -28 + 42 * (1 - enter) - 4 * beat + 13 * wind - 177 * lift;
    const grow = enter + 0.41 * recoil;
    const squash = 1 + 0.25 * wind - 0.17 * lift + 0.12 * recoil;
    flap(this.left, art, -1, beat, open);
    flap(this.right, art, 1, beat, open);
    this.left.y = this.right.y = y + 3;
    this.face.texture = print;
    this.face.visible = true;
    this.face.position.set(0, y);
    this.face.setSize(158 * grow * squash, (158 * grow) / squash);
    this.face.rotation = 0.55 * (1 - enter) - 0.12 + 0.06 * beat;
    this.regalia(art, t, y, beat);
    this.stamp(art, t);
    this.exhaust(art, t, y);
  }

  private regalia(art: Prints, t: number, y: number, beat: number) {
    const crown = t < 0.48;
    const fly = smoothStep(0.12, 0.48, t);
    const halo = smoothStep(0.48, 0.71, t);
    this.hat.visible = t >= 0.12;
    this.hat.texture = (crown ? art.bossCrown : art.bossHalo) ?? Texture.EMPTY;
    this.hat.position.set(
      crown ? 80 * fly : -6,
      y - (crown ? 51 + 45 * fly : 71 + 2 * beat),
    );
    this.hat.rotation = crown ? 4.2 * fly : -0.12 - 0.07 * beat;
    this.hat.setSize(crown ? 64 * (1 - fly) : 82 * halo);
  }

  private stamp(art: Prints, t: number) {
    const press = smoothStep(0.16, 0.31, t);
    const punch = Math.sin(press * Math.PI);
    this.word.texture = art.bossKO ?? Texture.EMPTY;
    this.word.visible = t > 0.16 && t < 1.64;
    const scale = (press + 0.42 * punch) * (1 - smoothStep(1.4, 1.64, t));
    this.word.setSize(144 * scale);
    this.word.rotation = -0.1 - 0.26 * punch;
    this.word.position.set(-21, 59);
  }

  private exhaust(art: Prints, t: number, y: number) {
    this.jet.visible = t > 1.5;
    if (!this.jet.visible) return;
    const vent = smoothStep(1.5, 1.69, t);
    this.jet.texture = art.bossJet ?? Texture.EMPTY;
    this.jet.anchor.set(0.5, 0.05);
    this.jet.position.set(3, y + 28);
    this.jet.rotation = 0.16 * Math.sin(t * 48);
    this.jet.setSize(
      (85 + 15 * Math.cos(t * 42)) * vent,
      (126 + 10 * Math.sin(t * 32)) * vent,
    );
  }
}
