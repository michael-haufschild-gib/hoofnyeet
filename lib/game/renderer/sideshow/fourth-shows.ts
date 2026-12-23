import { Container, type Sprite } from 'pixi.js';
import { KITS } from '../../catalogue/kits';
import { cameo, chorus, type SkyAct, type SkyArt, type SkyBeat } from './rig';

type Cast = 'morgue' | 'flume' | 'aviary' | 'crypt' | 'noon' | 'nebula';

interface Actors {
  base: Sprite;
  host: Sprite;
  cargo: Sprite;
  accent: Sprite;
}

function show(id: Cast, draw: (cast: Actors, beat: SkyBeat) => void) {
  return (art: SkyArt): SkyAct => {
    const view = new Container({ label: id });
    const kit = KITS[id];
    const base = cameo(art, kit.stage, 132);
    const host = cameo(art, kit.guest, 78);
    const cargo = cameo(art, kit.cargo, 58);
    const accent = cameo(art, kit.bonus, 61);
    const cast = { base, host, cargo, accent };
    view.addChild(base, host, cargo, accent);
    const refrain = chorus(view, art, kit.prop);
    return {
      view,
      pose(p) {
        const recoil = 16 * p.dip + 9 * p.horn;
        base.setSize(131 + recoil, 126 - recoil);
        base.position.set(0, 29 + recoil * 0.5);
        base.rotation = p.sway * 0.06;
        accent.visible = p.horn + p.miss > 0.015;
        cargo.visible = p.duet + p.hit > 0.015;
        draw(cast, p);
        refrain(p, -47, p.sway * 0.46);
      },
    };
  };
}

// The morgue drawer is a diving board. On a miss it tells you exactly
// what it thinks of your timing with a single knitted finger.
const morgue = show('morgue', ({ base, host, cargo, accent }, p) => {
  const kick = 22 * p.hit - 28 * p.miss;
  host.position.set(-17 + 14 * p.march, base.y - 62 - kick + 4 * p.bounce);
  host.rotation = 0.2 * p.sway - 0.4 * p.hit;
  host.setSize(77 + 17 * p.miss, 75 + 8 * p.hit - 21 * p.miss);
  cargo.position.set(39, -16 - 27 * p.duet - 11 * p.bounce);
  cargo.rotation = 0.65 * p.march;
  accent.position.set(21, -18 - 25 * (p.miss + p.horn));
  accent.rotation = -0.24 + 0.21 * p.bounce;
});

const flume = show('flume', ({ base, host, cargo, accent }, p) => {
  base.rotation = -0.14 * p.sway;
  host.position.set(
    23 - 51 * p.hit,
    -35 + 67 * p.hit + 21 * p.miss + 7 * p.bounce,
  );
  host.rotation = 0.34 * p.march + 3 * p.hit;
  host.setSize(68 + 14 * p.miss, 72 - 23 * p.miss);
  cargo.position.set(-38 + 15 * p.bounce, 33 - 57 * p.duet - 24 * p.hit);
  cargo.rotation = p.sway * 0.4;
  accent.position.set(42, 41 - 65 * p.horn);
  accent.rotation = 0.82 * p.sway;
});

const aviary = show('aviary', ({ host, cargo, accent }, p) => {
  host.position.set(16 * p.sway, -41 + 14 * p.bounce - 8 * p.hit + 37 * p.miss);
  host.rotation = -0.22 * p.sway + 1.3 * p.miss;
  host.setSize(78 + 13 * p.speed, 79 - 9 * p.bounce);
  cargo.position.set(-44, 44 - 86 * p.duet);
  cargo.rotation = -0.37 + 1.9 * p.hit;
  accent.position.set(18 + 24 * p.march, -33 + 56 * p.miss);
  accent.rotation = 1.38 * p.sway;
});

const crypt = show('crypt', ({ host, cargo, accent }, p) => {
  const trapped = 1 - 0.79 * p.miss;
  host.setSize(79 * trapped, 83 * trapped);
  host.position.set(16 * p.march, -16 - 38 * p.hit - 17 * p.sway + 51 * p.miss);
  host.rotation = 0.25 * p.bounce + 1.5 * p.horn;
  cargo.position.set(37, 28 - 65 * p.duet);
  cargo.rotation = p.sway * 0.74;
  accent.position.set(-28, -33 + 29 * p.sway);
  accent.rotation = -0.6 * p.march;
});

const noon = show('noon', ({ host, cargo, accent }, p) => {
  host.position.set(44 * p.sway, 22 - 48 * p.hit - 17 * Math.abs(p.march));
  host.rotation = p.sway * 2 + p.miss * 1.53;
  host.setSize(78 + 17 * p.miss, 73 - 34 * p.miss);
  cargo.position.set(-41 * p.sway, 25 - 68 * p.hit);
  cargo.rotation = p.march * 2.5;
  accent.position.set(34, -16 - 16 * p.bounce);
  accent.rotation = 3 * p.sway;
});

const nebula = show('nebula', ({ host, cargo, accent }, p) => {
  host.position.set(-28 * p.sway, -33 + 16 * p.march - 8 * p.hit + 33 * p.miss);
  host.rotation = 0.51 * p.sway - 1.5 * p.miss;
  host.setSize(78 + 11 * p.hit, 71 - 20 * p.miss);
  cargo.position.set(53 * p.sway, -32 * p.march - 25 * p.hit);
  cargo.rotation = -0.58 * p.sway;
  accent.position.set(17, -19 + 26 * p.march);
  accent.rotation = 0.6 + p.sway * 0.65;
});

/** Six travelling rivals from the last circuit, each with a distinct entrance and finish. */
export const lastShows = { morgue, flume, aviary, crypt, noon, nebula };
