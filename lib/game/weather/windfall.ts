import { Container, Sprite, type Texture } from 'pixi.js';
import { smoothStep } from './clock';
import type { StormShot, WeatherCamera } from './framing';

function suit(art: Texture | undefined, label: string) {
  if (!art) throw new Error('Missing weather illustration ' + label);
  return new Sprite({ label, texture: art, anchor: 0.5, visible: false });
}

function dress(
  sprite: Sprite,
  x: number,
  y: number,
  width: number,
  rotation: number,
) {
  sprite.visible = true;
  sprite.position.set(x, y);
  sprite.scale.set(width / sprite.texture.width);
  sprite.rotation = rotation;
}

// Let things take the short turn to meet the face, even if the pony has
// already somersaulted through six pi since the incident.
function turn(radians: number) {
  return Math.atan2(Math.sin(radians), Math.cos(radians));
}

/** The stolen hat and whiskers briefly keep their target after impact. */
export function dressesHorse(visible: boolean, returned: number) {
  return returned >= 0.065 && (visible || returned < 0.26);
}

/** The first roll can literally take the weather's moustache. A complete
 * confiscation entitles the pony to a second hat, on top of the first. */
export class Windfall {
  readonly view = new Container({ label: 'windfall' });
  private moustache: Sprite;
  private bowler: Sprite;
  private frog: Sprite;
  private fish: Sprite;
  constructor(art: Record<string, Texture>) {
    this.moustache = suit(art.moustache, 'liberated-whiskers');
    this.bowler = suit(art.bowler, 'liberated-bowler');
    this.frog = suit(art.frog, 'frog-commuter');
    this.fish = suit(art.herring, 'wet-herring');
    this.view.addChild(this.fish, this.frog, this.bowler, this.moustache);
  }
  private dressHorse(shot: StormShot, zoom: number, reduced: boolean) {
    const { cloud, muzzle, crown } = shot;
    const t = shot.returned - 0.065;
    const reach = smoothStep(0.014, 0.73, t);
    const first = 4 * reach * (1 - reach);
    const arc = reduced ? 0 : Math.min(cloud.width * 0.3, 78);
    const width = cloud.width * 0.77 * (1 - reach) + zoom * 87 * reach;
    const tip = reduced ? 0 : Math.sin(t * 16) * 0.056 * reach;
    dress(
      this.moustache,
      cloud.x + (muzzle.x - cloud.x) * reach,
      (cloud.y + cloud.height * 0.25) * (1 - reach) +
        muzzle.y * reach -
        first * arc,
      width * (1 + 0.15 * first),
      reach * turn(muzzle.angle + 0.19) + first * 0.47 + tip,
    );
    const cap = smoothStep(0.07, 1.16, t);
    const second = 4 * cap * (1 - cap);
    const launch = cloud.y - 0.39 * cloud.height;
    const x = crown.x + Math.sin(crown.angle) * zoom * 16;
    const y = crown.y - Math.cos(crown.angle) * zoom * 16;
    dress(
      this.bowler,
      cloud.x + (x - cloud.x) * cap + second * arc * 0.65,
      launch + (y - launch) * cap - second * arc * 0.56,
      cloud.width * 0.18 * (1 - cap) + zoom * 55 * cap,
      cap * (turn(crown.angle) - 0.05) + (reduced ? 0 : cap * 2 * Math.PI),
    );
  }
  private commute(shot: StormShot, r: WeatherCamera, missed: boolean) {
    const { wet, cloud } = shot;
    const t = wet - 0.27;
    if (t < 0 || t > 2.61) return;
    const falling = t / 2.61;
    const who = missed ? this.frog : this.fish;
    const unit = Math.min(1.42, Math.max(0.65, r.w / 740));
    const x = cloud.x + cloud.width * (missed ? 0.28 : 0.07);
    const y = cloud.y + cloud.height * 0.19;
    const height = r.h - y + 140 * unit;
    const sway = r.reduced ? 0 : Math.sin(t * 5.3);
    if (missed) {
      dress(
        who,
        x + sway * 24 * unit,
        y + height * falling,
        122 * unit,
        0.21 * sway,
      );
    } else {
      dress(
        who,
        x + Math.min(280, r.w * 0.58) * falling,
        y + height * falling * falling,
        118 * unit,
        0.24 * sway + Math.PI * 0.35,
      );
    }
    who.alpha = smoothStep(0.0, 0.09, t) * (1 - smoothStep(0.71, 1, falling));
  }

  draw(shot: StormShot, r: WeatherCamera, missed: boolean) {
    this.moustache.visible =
      this.bowler.visible =
      this.fish.visible =
      this.frog.visible =
        false;
    if (dressesHorse(r.pony.visible, shot.returned))
      this.dressHorse(shot, r.framing?.subjectZoom ?? r.zoom, r.reduced);
    else if (shot.returned < 0) this.commute(shot, r, missed);
  }
}
