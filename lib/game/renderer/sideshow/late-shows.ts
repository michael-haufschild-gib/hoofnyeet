import { Container, type Sprite } from 'pixi.js';
import { KITS } from '../../catalogue/kits';
import {
  cameo,
  chorus,
  cutout,
  OUTLINE,
  type SkyAct,
  type SkyArt,
  type SkyBeat,
} from './rig';

// The stage squashes at takeoff and jumps a second time on a horn.
// Keep the base planted even if the act has tilted it.
function spring(stage: Sprite, p: SkyBeat, size: number, floor: number) {
  const squash = p.dip + p.horn;
  stage.setSize(size + 13 * squash, size - 24 * squash);
  stage.y = floor - size * 0.5 + 12 * squash;
}

function pop(actor: Sprite, amount: number, size: number) {
  actor.visible = amount > 0.03;
  actor.setSize(size * amount);
}

// His tail never gets free. A duet brings emergency supplies of more glue.
function glue(art: SkyArt): SkyAct {
  const view = new Container({ label: 'glue' });
  const kit = KITS.glue;
  const tub = cameo(art, kit.stage, 124),
    lizard = cameo(art, kit.guest, 87);
  const tube = cameo(art, kit.cargo, 60),
    brush = cameo(art, kit.bonus, 89);
  const bond = cutout('bond')
    .roundRect(-5, 0, 10, 62, 5)
    .fill(0xffffdc)
    .stroke(OUTLINE);
  view.addChild(tub, bond, lizard, tube, brush);
  const flies = chorus(view, art, kit.prop);
  return {
    view,
    pose(p) {
      spring(tub, p, 124, 90);
      const springBack = 5 * p.bounce * (1 + p.hit);
      const lift = 49 * p.hit - 34 * p.miss + springBack;
      lizard.position.set(2 * p.march, tub.y - 34 - lift);
      lizard.setSize(
        74 + 15 * p.miss + 6 * p.hit,
        73 - 54 * p.miss + 11 * p.hit,
      );
      lizard.rotation = p.sway * 0.15 + p.miss * 0.56;
      bond.position.set(8, lizard.y + 18);
      bond.visible = p.hit > 0.08;
      bond.scale.set(1.2 - 0.64 * p.hit, Math.max(0, lift / 62));
      pop(brush, p.miss, 87);
      brush.position.set(-18, 14 - 39 * p.miss);
      brush.rotation = -0.24 + 0.52 * p.sway;
      pop(tube, p.duet, 72);
      tube.position.set(52, 16);
      tube.rotation = -1.24 + 0.4 * p.march;
      flies(p, 13 + 18 * p.sway, -p.march);
    },
  };
}

// He sobs his way out of the casket. On a miss he is interred in fondant.
function chapel(art: SkyArt): SkyAct {
  const view = new Container({ label: 'chapel' });
  const kit = KITS.chapel;
  const coffin = cameo(art, kit.stage, 148),
    groom = cameo(art, kit.guest, 88);
  const cake = cameo(art, kit.cargo, 106),
    roses = cameo(art, kit.bonus, 68);
  view.addChild(coffin, groom, cake, roses);
  const bands = chorus(view, art, kit.prop);
  return {
    view,
    pose(p) {
      spring(coffin, p, 150, 84);
      const tilt =
        p.march * (0.04 + 0.11 * p.speed + 0.1 * p.launch) + 0.25 * p.hit;
      coffin.rotation = tilt;
      groom.position.set(
        -tilt * 29,
        coffin.y + 4 + 3 * p.bounce - 55 * p.hit + 15 * p.miss,
      );
      groom.setSize(80 + 14 * p.hit, 79 + 16 * p.hit - 54 * p.miss);
      groom.rotation = tilt - 0.57 * p.hit;
      pop(cake, p.miss, 109);
      cake.position.set(0, 24);
      cake.rotation = -tilt;
      pop(roses, p.duet, 69);
      roses.position.set(31, groom.y + 22);
      roses.rotation = 0.66 + p.sway * 0.27;
      bands(p, 9 + 18 * p.bounce, -0.38 + p.sway * 0.6);
    },
  };
}

// The safe pays out in organs. Gordon follows the smell.
function vault(art: SkyArt): SkyAct {
  const view = new Container({ label: 'vault' });
  const kit = KITS.vault;
  const safe = cameo(art, kit.stage, 145),
    heart = cameo(art, kit.cargo, 92);
  const gold = cameo(art, kit.bonus, 89),
    thief = cameo(art, kit.guest, 83);
  view.addChild(safe, gold, heart, thief);
  const drip = chorus(view, art, kit.prop);
  return {
    view,
    pose(p) {
      spring(safe, p, 138, 78);
      safe.x = 3 - 23 * p.hit;
      safe.rotation = 0.03 * p.march + 0.18 * p.miss;
      const pulse = 7 * p.bounce;
      pop(heart, p.hit, 94 + pulse);
      heart.position.set(-14 + 54 * p.hit, -33 * p.hit + 3 * p.sway);
      heart.rotation = 0.21 * p.sway;
      pop(thief, p.duet, 84);
      thief.position.set(-35, 34 - 12 * p.bounce);
      thief.rotation = 0.5 + 0.28 * p.sway;
      pop(gold, p.miss, 97);
      gold.position.set(-16, 12 + 27 * p.miss);
      gold.rotation = 0.22 * p.sway;
      drip(p, 3 + p.sway * 18, 0.28 * p.bounce);
    },
  };
}

function radio(art: SkyArt): SkyAct {
  const view = new Container({ label: 'radio' });
  const kit = KITS.radio;
  const amp = cameo(art, kit.stage, 133),
    macaw = cameo(art, kit.guest, 109);
  const mic = cameo(art, kit.cargo, 76),
    skull = cameo(art, kit.bonus, 117);
  view.addChild(amp, skull, macaw, mic);
  const records = chorus(view, art, kit.prop);
  return {
    view,
    pose(p) {
      const bass = (p.speed + p.launch) * p.bounce;
      spring(amp, p, 134 + 6 * bass, 74 + 3 * bass);
      amp.rotation = 0.08 * p.march;
      pop(skull, p.miss, 116 + 9 * p.bounce);
      skull.y = amp.y - 24 * p.miss;
      skull.rotation = -0.21 * p.sway;
      pop(macaw, p.hit, 111 + 6 * p.bounce);
      macaw.position.set(20 * p.duet, -22 * p.hit - 7 * p.march);
      macaw.rotation = 0.12 * p.march;
      pop(mic, p.duet, 78);
      mic.position.set(macaw.x - 63, macaw.y + 26);
      mic.rotation = 1.07 + 0.27 * p.sway;
      records(p, 30 - 46 * p.bounce, 2.5 * p.sway);
    },
  };
}

function hatchery(art: SkyArt): SkyAct {
  const view = new Container({ label: 'hatchery' });
  const kit = KITS.hatchery;
  const nest = cameo(art, kit.stage, 130),
    sock = cameo(art, kit.guest, 92);
  const egg = cameo(art, kit.prop, 96),
    star = cameo(art, kit.cargo, 64),
    fried = cameo(art, kit.bonus, 96);
  view.addChild(egg, sock, nest, star, fried);
  const brood = chorus(view, art, kit.prop);
  return {
    view,
    pose(p) {
      spring(nest, p, 130, 92);
      const rattle = (0.09 + 0.17 * p.speed + 0.21 * p.launch) * p.march;
      egg.rotation = rattle;
      egg.y = nest.y - 51 + 4 * p.bounce;
      pop(egg, 1 - p.hit - p.miss, 104);
      pop(sock, p.hit, 104);
      sock.position.set(3 * p.sway, egg.y - 19 * p.hit);
      sock.rotation = 0.21 * p.march;
      pop(star, p.duet, 64);
      star.position.set(sock.x + 37, sock.y + 32);
      star.rotation = p.sway;
      pop(fried, p.miss, 113);
      fried.y = 12;
      fried.rotation = -rattle;
      brood(p, -15 + 13 * p.bounce, 0.73 * p.march);
    },
  };
}

function uranus(art: SkyArt): SkyAct {
  const view = new Container({ label: 'uranus' });
  const kit = KITS.uranus;
  const hole = cameo(art, kit.stage, 140),
    roll = cameo(art, kit.guest, 105);
  const corn = cameo(art, kit.cargo, 72),
    rock = cameo(art, kit.bonus, 96);
  view.addChild(hole, rock, roll, corn);
  const planets = chorus(view, art, kit.prop);
  return {
    view,
    pose(p) {
      spring(hole, p, 132 + 5 * p.bounce, 69);
      hole.rotation = -0.57 * p.march - 1.88 * (p.hit + p.miss);
      pop(rock, p.miss, 105);
      rock.position.set(3 - 41 * p.miss, 29 * p.miss);
      rock.rotation = 0.38 * p.sway;
      pop(roll, p.hit, 102);
      roll.position.set(21 * p.duet, -32 * p.hit - 5 * p.bounce);
      roll.rotation = 0.2 * p.sway - 0.54 * p.duet;
      pop(corn, p.duet, 80);
      corn.position.set(-37, 32 + 10 * p.march);
      corn.rotation = -0.69 + 0.43 * p.sway;
      planets(p, 19 + 39 * p.sway, 0.41 * p.march);
    },
  };
}

/** Third circuit. Each act borrows its six local cells for one airborne gag. */
export const lateShows = { glue, chapel, vault, radio, hatchery, uranus };
