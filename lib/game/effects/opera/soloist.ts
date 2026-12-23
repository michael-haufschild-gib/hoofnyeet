import type { Texture } from 'pixi.js';
import { PROGRAMMES, type Soloist } from '../../acts/soloists';
import { mouthful } from '../../catalogue/encores/chorus';
import { ROLLOUT_RATE } from '../../catalogue/encores/link';
import { Troupe } from '../../mayhem/puppet';
import type { OperaPose } from './blocking';
import { belt, GROW } from './guest-voice';

function expression(p: OperaPose, rise: number) {
  const { shut, open } = mouthful(rise);
  if (p.time > shut && p.time < open) return 'gulp';
  if (p.time > open && p.time < open + 0.22) return 'wide';
  if (p.voice < 0.16) return 'rest';
  return p.voice < 0.56 ? 'mid' : 'wide';
}

/** Down it goes, and up it comes again. */
function throat(p: OperaPose, rise: number) {
  const { shut, open } = mouthful(rise);
  const down = p.time - shut;
  const up = p.time - open;
  if (up > 0) return 0.24 * Math.exp(-up * 6) * Math.cos(up * 17);
  if (down > 0) return -0.17 * Math.exp(-down * 2.6) * Math.cos(down * 15);
  return 0;
}

/** Four hand-drawn faces of one guest singer, cut to the recording. */
export class Showstopper {
  private readonly art: Record<string, Texture>;
  private readonly troupe: Troupe;

  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.troupe = new Troupe(art, 'showstopper');
  }

  get view() {
    return this.troupe.view;
  }

  /** The drawings are optional downloads. */
  ready(id: Soloist) {
    return !!this.art[`solo-${PROGRAMMES[id].face}-rest`];
  }

  draw(p: OperaPose, id: Soloist) {
    const { face } = PROGRAMMES[id];
    const rise = p.entry ?? 0;
    const pop = Math.max(0, p.voice - belt(id, rise, p.time - 0.12));
    const gulp = throat(p, rise);
    this.troupe.begin();
    this.troupe.print(
      'solo-' + face,
      {
        x: p.x,
        y: p.y,
        size: p.size * GROW,
        lean: p.angle,
        squash: 1 + p.motion * (0.05 * p.voice + 0.13 * pop + gulp),
        t: p.time / ROLLOUT_RATE,
        mood: p.motion * (0.45 + p.voice),
      },
      this.art[`solo-${face}-${expression(p, rise)}`],
    );
    this.troupe.end();
  }

  dispose() {
    this.troupe.dispose();
  }
}
