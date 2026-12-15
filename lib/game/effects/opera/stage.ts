import { shortCut } from '../../catalogue/encores/pace';
import { Container, Sprite, type Renderer, type Texture } from 'pixi.js';
import { INK, inkTitle } from '../../crew/ink';
import type { ArcadeShot } from '../../crew/staging';
import { biteCue } from '../../catalogue/encores/aria';
import { landingStage } from '../../catalogue/encores/procession';
import type { CrashFrame } from '../../catalogue/wreck';
import { operaPose, platePose, type OperaPose } from './blocking';
import { Soprano } from './face';
import { Orchestra } from './orchestra';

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
  private readonly head: Soprano;
  private readonly orchestra: Orchestra;
  private readonly top: Sprite;
  private readonly bottom: Sprite;
  private readonly call = inkTitle('', 32);
  private prepared = false;

  constructor(art: Record<string, Texture>) {
    if (!art.soprano) throw new Error('Missing soprano artwork.');
    this.orchestra = new Orchestra(art);
    this.head = new Soprano(art.soprano);
    this.top = new Sprite({ anchor: 0.5, texture: art.upperPlate });
    this.bottom = new Sprite({ anchor: 0.5, texture: art.lowerPlate });
    this.view.addChild(
      this.orchestra.pit,
      this.head.view,
      this.orchestra.hands,
      this.top,
      this.bottom,
    );
    this.response.addChild(this.call);
    this.reset();
  }

  prepare(renderer: Renderer) {
    const shader = this.head.view.shader;
    if (this.prepared || !shader || !('gl' in renderer)) return;
    renderer.shader.bind(shader, true);
    this.prepared = true;
  }

  /** Never leave a response on screen after the glasses come off. */
  reset() {
    this.view.visible = this.response.visible = false;
  }

  /** A renderer restore invalidates both the lettering and the program. */
  restoreGraphics() {
    this.call.unload();
    this.prepared = false;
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
  ) {
    if (!w) return this.reset();
    const pose = operaPose(
      shot,
      w.show?.duet,
      w.time,
      reduced,
      !!w.show?.bank,
      shortCut(w.show),
    );
    if (!pose) return this.reset();
    const stage = landingStage(w);
    const baseX =
      stage?.runout === undefined
        ? shot.x + ((stage?.x ?? w.focusX) - w.focusX) * shot.zoom
        : pose.x - pose.size * 0.14;
    this.view.visible = true;
    this.view.alpha = pose.alpha;
    this.orchestra.draw(pose, baseX, ground, density);
    this.head.draw(shot, pose);
    this.plate(shot, pose, 0);
    this.plate(shot, pose, 1);
    this.direction(shot, pose, w);
  }

  dispose() {
    this.head.dispose();
  }
}
