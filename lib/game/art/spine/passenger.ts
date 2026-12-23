import type { GameState } from '../../game-state';
import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { Audience } from './audience';
import { Regions } from './regions';
import sheet from './flight.json';

const regulars = new Set(sheet.skins.map((s) => s.name));
const curled = new Set([
  'siren',
  'gecko',
  'snooze',
  'friar',
  'leech',
  'sock',
  'tissue',
]);
const swimmers = new Set(['flaps', 'moonique', 'honcho']);

/** One seat from invitation to catch. Its fixed local bounds keep the
 * tap target and formation independent of tails, ears and flapping. */
export class Passenger extends Container {
  private readonly still = this.addChild(new Sprite({ anchor: 0.5 }));
  private wings?: Regions;
  private active?: Audience;
  private readonly local = new Map<string, Audience>();

  constructor() {
    super({ label: 'passenger' });
    this.boundsArea = new Rectangle(-50, -50, 100, 100);
  }

  get texture() {
    return this.still.texture;
  }

  private stillOnly(
    quiet: boolean,
    state: GameState,
    host: boolean,
    body: Texture | undefined,
  ) {
    return quiet || (state.contentVersion ?? 0) < 10 || (host && !body);
  }

  draw(
    art: Record<string, Texture>,
    name: string,
    state: GameState,
    quiet: boolean,
    age = -1,
    index = 0,
  ) {
    const texture = art[name] ?? Texture.EMPTY;
    this.still.texture = texture;
    const host = regulars.has(name);
    this.still.visible = this.stillOnly(quiet, state, host, art[name + 'Body']);
    if (this.active && (host || this.still.visible))
      this.active.visible = false;
    if (this.wings) this.wings.visible = host && !this.still.visible;
    if (this.still.visible) {
      this.still.setSize(100, 100);
      return;
    }
    const time = state.phaseTime + index * 0.127;
    if (host) this.perform(art, name, time, age);
    else this.visitor(texture, name, time, age);
  }

  private perform(
    art: Record<string, Texture>,
    name: string,
    time: number,
    age: number,
  ) {
    const rig = (this.wings ??= this.addChild(new Regions(sheet)));
    rig.visible = true;
    rig.dress(art, name);
    if (swimmers.has(name)) rig.pose.apply('paddle', time % 0.63);
    else rig.pose.apply('flutter', time % 0.41);
    if (age >= 0 && age < 0.36) rig.pose.apply('grab', age, 1, true);
    rig.resolve();
  }

  private visitor(texture: Texture, name: string, time: number, age: number) {
    const type = curled.has(name) ? 'eel' : 'crowd';
    let actor = this.local.get(type);
    if (!actor) {
      actor = this.addChild(new Audience(type));
      actor.scale.set(100);
      this.local.set(type, actor);
    }
    if (this.active && this.active !== actor) this.active.visible = false;
    this.active = actor;
    actor.texture = texture;
    actor.visible = true;
    actor.soar(time, age);
  }
}
