import type { Playbill } from '../../acts/casting';
import { flyingLunch } from './supper';
import { Players } from '../gear/players';
import { conduct } from './chorus';
import { shortCut } from '../../catalogue/encores/pace';
import { Container, Sprite, type Texture } from 'pixi.js';
import { INK, inkTitle } from '../../crew/ink';
import type { ArcadeShot } from '../../crew/staging';
import { biteCue } from '../../catalogue/encores/aria';
import { landingStage } from '../../catalogue/encores/procession';
import type { CrashFrame } from '../../catalogue/wreck';
import { lip, operaPose, platePose, type OperaPose } from './blocking';
import { Soprano } from './face';
import { Orchestra } from './orchestra';
import type { Soloist } from '../../acts/soloists';
import { Showstopper } from './soloist';
import { Balloon, popped } from '../../mayhem/balloon';
import { recital } from '../../catalogue/encores/recital';

function finale(w: CrashFrame) {
  switch (biteCue(w)) {
    case 'kick':
      return ['KICK FIRST!', INK.lemon] as const;
    case 'wait':
      return ['TEETH LOOSE!', INK.lemon] as const;
    case 'now':
      return ['BITE ME!', INK.lime] as const;
  }
  return undefined;
}

function prompt(p: OperaPose, w: CrashFrame) {
  if (p.bite >= 0)
    return p.bite < 0.56 ? (['GHRRLP!', INK.rose] as const) : undefined;
  if (p.cue)
    return p.cue.open
      ? (['HONK BACK!', INK.lime] as const)
      : (['LISTEN…', INK.lemon] as const);
  if (p.ready && w.show?.bank) return ['LOOSE TEETH!', INK.lemon] as const;
  if (p.ready) return finale(w);
  return reaction(p);
}

function reaction(p: OperaPose) {
  if (p.age < 0 || p.age > 0.58) return;
  const note = p.duet.second ?? p.duet.first;
  return note?.hit
    ? (['POP!', INK.lemon] as const)
    : (['FLAT!', INK.rose] as const);
}

/** The soloist is behind the world so neither a gloved finger nor a
 * spat-out high note can swallow a playable character or a boss. */
export class OperaTheatre {
  readonly view = new Container({ label: 'operatic-incident' });
  readonly response = new Container({ label: 'answer-the-soprano' });
  /** What the guest singer says, in front of everything. */
  get words() {
    return this.balloon.view;
  }
  private readonly head: Soprano;
  private readonly star: Showstopper;
  private readonly guest: Players;
  private readonly orchestra: Orchestra;
  private readonly top: Sprite;
  private readonly bottom: Sprite;
  private readonly call = inkTitle('', 32);
  private readonly balloon = new Balloon();

  constructor(art: Record<string, Texture>) {
    if (!art.soprano) throw new Error('Missing soprano artwork.');
    this.guest = new Players(art);
    this.orchestra = new Orchestra(art);
    this.head = new Soprano(art.soprano);
    this.star = new Showstopper(art);
    this.top = new Sprite({ anchor: 0.5, texture: art.upperPlate });
    this.bottom = new Sprite({ anchor: 0.5, texture: art.lowerPlate });
    this.view.addChild(
      this.orchestra.pit,
      this.head.view,
      this.star.view,
      this.orchestra.hands,
      this.guest.view,
      this.top,
      this.bottom,
    );
    this.response.addChild(this.call);
    this.reset();
  }

  /** Borrow the singer's real program and artwork on her first booked course. */
  get singer() {
    return this.head.view;
  }

  /** Never leave a response on screen after the glasses come off. */
  reset() {
    this.view.visible = this.response.visible = false;
    this.balloon.hide();
  }

  /** WeatherStage rebinds the program alongside the other booked meshes. */
  restoreGraphics() {
    this.call.unload();
  }

  private plate(shot: ArcadeShot, p: OperaPose, index: 0 | 1) {
    const card = index === 0 ? this.top : this.bottom;
    const plate = platePose(shot, p, index);
    card.visible = !!plate;
    if (!plate) return;
    card.position.set(plate.x, plate.y);
    card.rotation = plate.angle;
    card.setSize(plate.width, plate.width * (index === 0 ? 0.24 : 0.174));
  }

  private direction(shot: ArcadeShot, p: OperaPose, w: CrashFrame) {
    const words = shot.live && p.bite < 0 ? undefined : prompt(p, w);
    this.response.visible = !!words;
    if (!words) return;
    const [text, tint] = words;
    this.call.text = text;
    this.call.tint = tint;
    this.call.rotation = p.motion * -0.049;
    this.call.scale.set(1);
    const target = Math.min(
      shot.w * 0.47 + p.tall * shot.w * 0.29,
      p.size * 1.39,
    );
    this.call.scale.set(
      Math.min(
        1.38,
        Math.max(0.6, p.size / 219),
        target / Math.max(1, this.call.width),
      ),
    );
    const half = this.call.width / 2 + 7;
    const gap = this.call.height / 2 + 8;
    const bottom = Math.min(shot.bottom - gap, p.y + p.size * 0.5 + gap);
    const x = Math.max(half, Math.min(shot.w - half, p.x));
    this.call.position.set(x, Math.max(shot.top + gap, bottom));
    this.response.alpha = p.alpha;
  }

  draw(
    shot: ArcadeShot,
    w: CrashFrame | null,
    ground: number,
    reduced: boolean,
    density: number,
    bill?: Playbill,
    seed = 0,
    gentle = false,
  ) {
    if (!w || (w.show?.rolling && w.show.curtain === undefined))
      return this.reset();
    const guest = this.understudy(w, bill);
    const pose = operaPose(
      shot,
      w.show?.duet ?? (w.show?.rolling ? {} : undefined),
      w.time,
      reduced,
      !!w.show?.bank,
      shortCut(w.show),
      w.show?.curtain,
      guest,
    );
    if (!pose) return this.reset();
    conduct(pose, shot, w, bill, seed);
    if (pose.alpha <= 0) return this.reset();
    const stage = landingStage(w);
    const baseX =
      stage?.runout === undefined
        ? shot.x + ((stage?.x ?? w.focusX) - w.focusX) * shot.zoom
        : pose.x - pose.size * 0.14;
    this.view.visible = true;
    this.view.alpha = pose.alpha;
    this.orchestra.draw(pose, baseX, ground, density);
    this.guest.begin(density, gentle);
    flyingLunch(this.guest, pose, seed, shot);
    this.guest.end();
    this.perform(shot, pose, guest);
    this.speak(shot, pose, w, bill);
    this.plate(shot, pose, 0);
    this.plate(shot, pose, 1);
    this.direction(shot, pose, w);
  }

  private perform(
    shot: ArcadeShot,
    pose: OperaPose,
    guest: Soloist | undefined,
  ) {
    this.head.view.visible = !guest;
    this.star.view.visible = !!guest;
    if (guest) this.star.draw(pose, guest);
    else this.head.draw(shot, pose);
  }

  private speak(
    shot: ArcadeShot,
    p: OperaPose,
    wreck: CrashFrame,
    bill?: Playbill,
  ) {
    const { balloon } = this;
    const words = recital({ wreck, bill });
    if (!words) return balloon.hide();
    const side = p.x > shot.w / 2 ? 1 : -1;
    balloon.write(words.text);
    const { tall } = balloon.room;
    const room = Math.min(shot.w / 900, shot.h / 560);
    const size = Math.max(0.68, Math.min(1.25, room));
    const mouth = lip(p);
    balloon.hang({
      x: mouth.x - side * p.size * (0.27 + 0.05 * p.tall),
      y: Math.max(shot.top + tall * size, mouth.y - p.size * 0.38),
      shift: -side,
      size,
      lean: side * (0.05 * p.motion * p.voice - 0.035),
      open: popped(words.age, words.life, p.reduced),
    });
  }

  /** The duet and its dentures belong to the soprano. */
  private understudy(w: CrashFrame, bill?: Playbill) {
    const id = w.show?.duet ? undefined : bill?.soloist;
    return id && this.star.ready(id) ? id : undefined;
  }

  dispose() {
    this.star.dispose();
    this.balloon.dispose();
    this.guest.dispose();
    this.head.dispose();
  }
}
