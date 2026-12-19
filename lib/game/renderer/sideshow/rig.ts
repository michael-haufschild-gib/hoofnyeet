import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { INK } from '../../crew/ink';
import { GATE } from '../../catalogue/crew';
import { noise } from '../../catalogue/escalation';
import { ease } from '../../effects/motion/easing';
import {
  PHYSICS,
  TRACK,
  trampolineDip,
  type GameState,
} from '../../game-state';

/** A single course's illustration and its joints in a centered 200-unit square. */
export interface SkyAct {
  view: Container;
  pose: (beat: SkyBeat) => void;
}

/** Textures owned by the renderer, also shared with spectators and crash cargo. */
export type SkyArt = Readonly<Record<string, Texture>>;

/** A shallow miter limit keeps tight corners tidy without tessellating round joins. */
export const OUTLINE = { color: INK.plum, width: 6, miterLimit: 1.4 };

/** Each static part can share the sprite batch. Pose changes only its transform. */
export function cutout(label: string) {
  const g = new Graphics({ label });
  g.context.batchMode = 'batch';
  return g;
}

/** Match the atlas aspect even while its image source is being rebound. */
export function cameo(art: SkyArt, key: string, width: number, height = width) {
  const sprite = new Sprite({
    label: key,
    texture: art[key] ?? Texture.EMPTY,
    anchor: 0.5,
  });
  sprite.setSize(width, height);
  return sprite;
}

const turn = Math.PI * 2;

/**
 * Reusable pose channels, all sampled from the current receipt and playhead.
 * Flight uses the band's four beats per gate. The short delay leaves room for
 * the pickup pop before the scenery answers, then resets before the next gate.
 */
export class SkyBeat {
  march = 0;
  bounce = 0;
  sway = 0;
  speed = 0;
  dip = 0;
  launch = 0;
  hit = 0;
  miss = 0;
  duet = 0;
  stampede = 0;
  horn = 0;
  full = false;
  gentle = false;

  sample(
    s: GameState,
    time: number,
    reduced: boolean,
    density: number,
    gentle: boolean,
  ) {
    const flying = s.phase === 'flight';
    const clock = flying ? s.phaseTime - GATE.first : (s.sceneTime ?? time);
    const bar = (turn * clock) / GATE.gap;
    this.full = density === 1 && !reduced;
    this.gentle = gentle;
    this.march = reduced ? 0 : Math.sin(bar * 2);
    this.bounce = reduced ? 0 : Math.cos(bar * 4);
    this.sway = reduced ? 0 : Math.sin(bar + turn * noise(s.seed, 138));
    this.speed = reduced
      ? 0
      : ease(
          (s.speed - PHYSICS.minSpeed) / (PHYSICS.maxSpeed - PHYSICS.minSpeed),
        );
    this.dip = reduced ? 0 : trampolineDip(s) / TRACK.compressionDepth;
    this.launch = flying ? 1 : 0;
    this.answer(s, reduced);
  }

  private answer(s: GameState, reduced: boolean) {
    const crew = s.phase === 'flight' ? s.crew : undefined;
    const last = crew?.last;
    const age = s.phaseTime - (last?.at ?? Infinity);
    const honk = s.phaseTime - (crew?.honkAt ?? Infinity);
    this.horn = reduced ? 0 : ease(honk / 0.095) * ease((0.39 - honk) / 0.295);
    const peak = reduced
      ? Number(age >= 0)
      : ease((age - 0.08) / 0.28) * ease((GATE.gap - 0.3 - age) / 0.34);
    const reply = reduced
      ? peak
      : ease((age - 0.31) / 0.29) * ease((1.12 - age) / 0.28);
    this.hit = last?.points ? peak : 0;
    this.miss = last?.points === 0 ? peak : 0;
    this.duet = last?.honked ? reply : 0;
    this.stampede = last?.stampede ? reply : 0;
  }
}

/** A pair of local sprites answers a third catch at full detail only. */
export function chorus(view: Container, art: SkyArt, key: string) {
  const left = cameo(art, key, 40),
    right = cameo(art, key, 40);
  view.addChild(left, right);
  return (p: SkyBeat, y: number, tilt: number) => {
    const size = 44 * p.stampede;
    left.visible = right.visible = p.full && size > 1;
    left.setSize(size);
    right.setSize(size);
    left.position.set(-65 * p.stampede, y - 15 * p.march);
    right.position.set(65 * p.stampede, y + 15 * p.march);
    left.rotation = tilt;
    right.rotation = -tilt;
  };
}
