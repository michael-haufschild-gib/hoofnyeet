import { Container } from 'pixi.js';
import { KITS, type KitWorld } from '../../catalogue/kits';
import { cameo, type SkyAct, type SkyArt, type SkyBeat } from './rig';
import { tourProps } from './tour-props';

// Two extra players answer the third successful catch. All six productions
// borrow from the current six-cell sheet and keep their own clockless rigs.
function chorus(view: Container, art: SkyArt, key: string) {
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

// The cup pumps over the mouth of the bowl. A blocked flush yields a
// stopper. A clean one crowns the furious little fish behind it.
function reef(art: SkyArt): SkyAct {
  const view = new Container({ label: 'reef' });
  const kit = KITS.reef;
  const loo = cameo(art, kit.stage, 115),
    pump = cameo(art, kit.bonus, 83);
  const fish = cameo(art, kit.guest, 98),
    plug = cameo(art, kit.cargo, 64);
  const water = tourProps.jet(),
    prize = tourProps.crown();
  view.addChild(loo, water, plug, pump, fish, prize);
  const jewels = chorus(view, art, kit.prop);
  return {
    view,
    pose(p) {
      const pressure = p.dip + p.horn;
      const flow = p.hit;
      const rise = flow * (1 - 0.2 * p.duet);
      const stroke = (0.35 + 0.3 * p.speed + 0.48 * p.launch) * p.march;
      loo.position.set(12, 32 + 4 * p.dip);
      loo.setSize(115 + 12 * pressure, 115 - 21 * pressure);
      water.position.set(-4, 35);
      water.scale.set(0.87 + 0.13 * p.bounce, flow);
      water.visible = flow > 0.04;
      pump.position.set(
        1 + 53 * flow - 17 * p.miss,
        -1 + 15 * stroke - 40 * flow + 22 * p.miss + 9 * pressure,
      );
      pump.rotation = -0.47 + 0.11 * stroke + 1.7 * flow - 1.12 * p.miss;
      pump.setSize(87 - 34 * flow - 13 * p.miss);
      plug.visible = p.miss > 0.03;
      plug.position.set(-11, 41);
      plug.rotation = 0.3 * p.sway;
      plug.setSize(64 * p.miss);
      fish.visible = flow > 0.03;
      fish.position.set(-10 + 6 * p.sway, 20 - 61 * rise + 4 * p.bounce);
      fish.rotation = -0.09 * p.sway;
      fish.setSize((96 + 6 * p.bounce) * flow, (99 - 8 * p.bounce) * flow);
      prize.visible = p.duet > 0.03;
      prize.position.set(fish.x + 4, fish.y - 40);
      prize.scale.set(p.duet);
      prize.rotation = fish.rotation - 0.12;
      jewels(p, 9 - 33 * p.bounce, 0.42 * p.sway);
    },
  };
}

// Desserts wear their own silverware. A failed catch spreads butter
// all over the toast-thin jelly, while a duet gets the tuxedo treatment.
function feast(art: SkyArt): SkyAct {
  const view = new Container({ label: 'feast' });
  const kit = KITS.feast;
  const lid = cameo(art, kit.stage, 140),
    jelly = cameo(art, kit.bonus, 80);
  const butter = cameo(art, kit.cargo, 78);
  const dish = tourProps.platter(),
    tie = tourProps.bow();
  view.addChild(dish, jelly, butter, lid, tie);
  const puddings = chorus(view, art, kit.prop);
  return {
    view,
    pose(p) {
      const shimmy = p.march * (0.05 + 0.05 * p.speed + 0.04 * p.launch);
      const squash = p.dip + p.horn;
      const shock = p.miss;
      const bounce = p.bounce * p.hit;
      dish.position.set(0, 53 + 3 * p.bounce);
      dish.rotation = shimmy * 0.38;
      const height = 52 + 36 * p.hit - 35 * shock + 6 * bounce;
      jelly.y = dish.y - height * 0.41;
      jelly.setSize(86 + 43 * shock - 6 * bounce, height);
      jelly.rotation = shimmy;
      lid.position.set(
        shimmy * 62,
        3 - 46 * p.hit + 17 * shock + 13 * squash - 5 * bounce,
      );
      lid.rotation = -shimmy - 0.26 * shock;
      lid.setSize(
        146 - 38 * p.hit + 8 * squash,
        139 - 39 * p.hit - 25 * squash - 34 * shock,
      );
      butter.visible = shock > 0.04;
      butter.position.set(-46, 31);
      butter.setSize(88 * shock, 52 * shock);
      tie.visible = p.duet > 0.03;
      tie.position.set(-4, jelly.y + 29);
      tie.rotation = -shimmy;
      tie.scale.set(p.duet);
      puddings(p, 39 - 59 * p.stampede + 18 * p.sway, 0.34 + 0.23 * p.march);
    },
  };
}

function jurassic(art: SkyArt): SkyAct {
  const view = new Container({ label: 'jurassic' });
  const kit = KITS.jurassic;
  const hill = cameo(art, kit.stage, 136),
    hatch = cameo(art, kit.bonus, 65);
  const rock = cameo(art, kit.prop, 77);
  const left = tourProps.wing(),
    right = tourProps.wing();
  const lava = tourProps.lava();
  view.addChild(hill, lava, left, right, hatch, rock);
  const family = chorus(view, art, kit.bonus);
  return {
    view,
    pose(p) {
      const belch = p.hit;
      const tremor = p.horn + p.dip;
      const lean = 0.035 * p.sway + 0.17 * p.miss;
      hill.setSize(136 + 14 * tremor, 132 - 25 * tremor);
      hill.position.set(0, 25 + 6 * tremor);
      hill.rotation = lean;
      lava.visible = belch > 0.03;
      lava.position.set(0, 13);
      lava.scale.set(1 - 0.17 * p.bounce, belch);
      const hop = (2 + 3 * p.speed + 3 * p.launch) * p.bounce;
      hatch.position.set(6 * p.march, 4 + hop - 48 * belch + 11 * tremor);
      hatch.visible = p.miss < 0.75;
      hatch.setSize((60 + 31 * belch) * (1 - p.miss));
      hatch.rotation = -lean + 0.2 * p.march;
      rock.visible = p.miss > 0.05;
      rock.position.set(-8, 14 - hop);
      rock.rotation = 0.08 - 2.4 * p.miss;
      rock.setSize(82 * p.miss);
      left.visible = right.visible = p.duet > 0.03;
      left.position.set(hatch.x - 26, hatch.y + 4);
      right.position.set(hatch.x + 26, hatch.y + 4);
      left.scale.set(-p.duet, p.duet);
      right.scale.set(p.duet);
      left.rotation = 0.55 * p.bounce;
      right.rotation = -left.rotation;
      family(p, 4 + 19 * p.bounce, 0.5 - 0.42 * p.bounce);
    },
  };
}

// The hanging lights swing from the hook. Both masks get the same
// review when the chandelier falls, even the cheerful one.
function opera(art: SkyArt): SkyAct {
  const view = new Container({ label: 'opera' });
  const kit = KITS.opera;
  const lamp = cameo(art, kit.stage, 115),
    masks = cameo(art, kit.bonus, 94);
  const chain = tourProps.chain();
  const sound = tourProps.notes(),
    tip = cameo(art, kit.cargo, 64);
  view.addChild(chain, masks, lamp, sound, tip);
  const bells = chorus(view, art, kit.prop);
  return {
    view,
    pose(p) {
      const drop = p.miss;
      const sing = p.hit;
      const speed = 0.28 + 0.2 * p.speed + 0.39 * p.launch;
      const spin = p.sway * speed * 0.3 * (1 - drop);
      const height = 116 - 15 * sing - 23 * p.dip;
      const cable = 17 + 38 * drop - 13 * sing + 11 * p.horn;
      chain.position.set(0, -87);
      chain.rotation = spin;
      chain.scale.y = cable / 100;
      lamp.setSize(118 + 13 * drop, height);
      lamp.rotation = spin;
      const radius = cable + 0.44 * height;
      lamp.position.set(
        -Math.sin(spin) * radius,
        -87 + Math.cos(spin) * radius,
      );
      masks.position.set(-13 * spin, 44 + 20 * drop - 7 * sing + 5 * p.bounce);
      masks.setSize(98 + 47 * drop + 12 * sing, 91 - 63 * drop + 14 * sing);
      masks.rotation = 0.12 * p.march * (1 - drop);
      sound.visible = sing > 0.03;
      sound.y = 28 - 38 * sing - 14 * p.sway;
      sound.scale.set(sing);
      sound.rotation = 0.18 * p.march;
      tip.visible = p.duet > 0.03;
      tip.position.set(masks.x - 34, 58);
      tip.setSize(59 * p.duet);
      tip.rotation = -1.24 + 0.14 * p.bounce;
      bells(p, -25 - 17 * p.sway, 0.78 * p.march);
    },
  };
}

function gut(art: SkyArt): SkyAct {
  const view = new Container({ label: 'gut' });
  const kit = KITS.gut;
  const font = cameo(art, kit.stage, 120),
    bulb = cameo(art, kit.bonus, 96);
  const a = tourProps.drop('left-tear'),
    b = tourProps.drop('right-tear');
  const halo = tourProps.halo();
  view.addChild(font, bulb, a, b, halo);
  const bugs = chorus(view, art, kit.prop);
  return {
    view,
    pose(p) {
      const cry = 1 + p.miss * 0.29;
      const swell = p.dip + p.horn;
      const snivel = p.bounce * (3 + 3 * p.speed + 2 * p.launch);
      font.y = 34 + 5 * swell;
      font.setSize(118 + 20 * swell, 117 - 22 * swell);
      bulb.y = -35 + snivel + 13 * swell + 8 * p.duet;
      bulb.setSize(95 + 8 * p.miss - 9 * p.duet, 102 - 9 * swell - 6 * p.duet);
      bulb.rotation = -0.13 * p.sway;
      const spread = 54 + 6 * p.march + 4 * p.hit;
      const fall = cry * 31 - 57 * p.hit + 7 * p.bounce;
      a.position.set(-spread, bulb.y + fall);
      b.position.set(spread, bulb.y + fall + 7 * p.sway);
      a.rotation = -0.62 + 2.04 * p.hit;
      b.rotation = -a.rotation;
      a.scale.set(cry - 0.15 * p.bounce);
      b.scale.set(cry + 0.15 * p.bounce);
      halo.visible = p.duet > 0.03;
      halo.y = bulb.y - 48;
      halo.scale.set(p.duet);
      halo.rotation = 0.2 * p.sway;
      bugs(p, 19 + 14 * p.sway, p.hit * 1.2 + p.march);
    },
  };
}

// The bob travels on the swinging arm until the owl steals it for sunrise.
// Fail the roll and an alarm clock takes its place.
function clock(art: SkyArt): SkyAct {
  const view = new Container({ label: 'clock' });
  const kit = KITS.clock;
  const house = cameo(art, kit.stage, 129);
  const sun = cameo(art, kit.bonus, 70),
    alarm = cameo(art, kit.cargo, 75);
  const owl = cameo(art, kit.guest, 74);
  const arm = new Container({ label: 'clock-arm', y: -13 });
  const rod = tourProps.rod();
  arm.addChild(rod, sun, alarm);
  view.addChild(arm, house, owl);
  const cogs = chorus(view, art, kit.prop);
  return {
    view,
    pose(p) {
      const swing = (0.25 + 0.17 * p.speed + 0.44 * p.launch) * p.march;
      const squawk = p.dip + p.horn;
      const morning = p.duet;
      house.position.set(0, -24 + 10 * squawk + 6 * p.hit);
      house.setSize(131 + 12 * squawk, 133 - 26 * squawk);
      house.rotation = -0.057 * swing;
      arm.rotation = swing - swing * morning;
      rod.scale.y = 1 - 0.94 * morning;
      sun.visible = p.miss < 0.67;
      sun.position.set(-51 * morning, 72 - 116 * morning);
      sun.setSize(62 + 9 * morning);
      sun.rotation = 0.29 * p.sway;
      alarm.visible = p.miss >= 0.67;
      alarm.y = 69;
      alarm.rotation = -0.19 * p.bounce;
      owl.visible = p.hit > 0.03;
      owl.position.set(22 + p.sway * 10, house.y + 7 + 5 * p.bounce);
      owl.rotation = 0.11 * p.march;
      owl.setSize(80 * p.hit);
      cogs(p, 4 + 18 * p.bounce, p.march * 1.65);
    },
  };
}

/** Six airborne gags cast from the current course's atlas. */
export const tourActs: Record<KitWorld, (art: SkyArt) => SkyAct> = {
  reef,
  feast,
  jurassic,
  opera,
  gut,
  clock,
};
