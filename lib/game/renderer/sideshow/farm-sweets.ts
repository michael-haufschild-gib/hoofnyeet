import { Container } from 'pixi.js';
import { INK } from '../../crew/ink';
import { OUTLINE, cameo, cutout, type SkyAct, type SkyArt } from './rig';

const yolk = 0xffad19;
const cherry = 0xf04247;

function barn() {
  const g = cutout('barn');
  g.moveTo(-23, -34)
    .bezierCurveTo(-53, -77, -5, -76, -10, -48)
    .bezierCurveTo(-3, -91, 29, -87, 16, -49)
    .bezierCurveTo(41, -70, 54, -41, 22, -33)
    .closePath()
    .fill(cherry)
    .stroke(OUTLINE);
  g.roundRect(-55, -26, 110, 66, 7).fill(cherry).stroke(OUTLINE);
  g.poly([23, -24, 52, -24, 52, 35, 42, 35, 42, -5]).fill(0xbf294a);
  g.rect(-49, -12, 5, 38).fill(0xff934a);
  g.rect(-36, 6, 72, 34).fill(0x591e3d);
  g.poly([
    -66, -16, -42, -42, 1, -54, 45, -42, 66, -16, 58, -9, 37, -28, -35, -28,
    -59, -9,
  ])
    .fill(0x347b92)
    .stroke(OUTLINE);
  g.moveTo(-57, -18)
    .lineTo(-38, -38)
    .lineTo(1, -48)
    .stroke({ color: INK.cream, width: 5 });
  g.ellipse(-14, -17, 14, 17)
    .ellipse(14, -17, 14, 17)
    .fill(INK.cream)
    .stroke({ color: INK.plum, width: 4 });
  g.ellipse(-17, -16, 5, 8).ellipse(9, -16, 5, 8).fill(INK.plum);
  g.rect(-20, -21, 4, 4).rect(6, -21, 4, 4).fill(INK.cream);
  return g;
}

function door(side: number) {
  const g = cutout('barn-door');
  g.rect(0, 0, 35, 34).fill(0xc32943).stroke({ color: INK.cream, width: 4 });
  g.moveTo(4, 3)
    .lineTo(31, 31)
    .moveTo(31, 3)
    .lineTo(4, 31)
    .stroke({ color: INK.cream, width: 5 });
  g.position.set(-36 * side, 7);
  return g;
}

function henWing() {
  return cutout('chicken-wing')
    .moveTo(0, -9)
    .bezierCurveTo(20, -8, 35, -31, 42, -20)
    .quadraticCurveTo(48, -11, 35, -3)
    .quadraticCurveTo(44, 11, 29, 14)
    .quadraticCurveTo(27, 32, 1, 16)
    .closePath()
    .fill(INK.cream)
    .stroke(OUTLINE)
    .moveTo(12, 9)
    .lineTo(26, 5)
    .stroke({ color: 0xffb24d, width: 5 });
}

function runner(label: string) {
  return cutout(label)
    .moveTo(-7, -9)
    .lineTo(-7, 23)
    .lineTo(-29, 20)
    .bezierCurveTo(-46, 23, -23, 33, -18, 34)
    .bezierCurveTo(-25, 49, -6, 43, 0, 38)
    .quadraticCurveTo(16, 45, 8, 29)
    .lineTo(8, -9)
    .closePath()
    .fill(yolk)
    .stroke(OUTLINE)
    .moveTo(-19, 27)
    .lineTo(-5, 27)
    .stroke({ color: INK.cream, width: 4 });
}

/** The barn runs off on hen legs. Its doors drop an egg, jam, or sit on it. */
export function runningCoop(art: SkyArt): SkyAct {
  const view = new Container({ label: 'farm' });
  const house = new Container({ label: 'henhouse' });
  const egg = cameo(art, 'panicEgg', 60);
  const left = runner('left-foot'),
    right = runner('right-foot');
  const a = henWing(),
    b = henWing();
  const west = door(1),
    east = door(-1);
  const beak = cutout('squawk')
    .poly([-18, -6, 16, -6, -4, 12])
    .fill(yolk)
    .stroke({ color: INK.plum, width: 4 });
  a.position.set(-45, 3);
  b.position.set(45, 3);
  a.scale.x = -1;
  house.addChild(a, b, barn(), west, east, beak);
  view.addChild(right, left, house, egg);
  return {
    view,
    pose(p) {
      const effort = 0.17 + 0.25 * p.speed + 0.48 * p.launch;
      const step = effort * p.march;
      const delivery = p.hit + p.miss;
      const squat = p.dip + p.stampede;
      const y = -8 + 4 * effort * p.bounce - 11 * p.hit + 21 * squat;
      house.y = y;
      house.scale.set(1 + 0.12 * squat, 1 - 0.26 * squat);
      house.rotation = step * 0.087 + 0.2 * p.miss;
      beak.scale.y = 1 + 0.65 * p.horn + 0.33 * p.hit;
      left.position.set(-33, y + 29);
      right.position.set(32, y + 29);
      left.rotation = step + 0.43 * delivery;
      right.rotation = -step - 0.43 * delivery;
      left.scale.y = right.scale.y = 1 - 0.35 * squat;
      a.rotation = 0.15 + p.bounce * effort * 0.58 + 0.66 * delivery;
      b.rotation = -a.rotation;
      west.scale.x = 1 - 0.71 * delivery;
      east.scale.x = -west.scale.x;
      egg.visible = delivery > 0.03;
      egg.y = 12 + 17 * p.miss + 36 * p.hit + 18 * p.duet + 13 * p.stampede;
      egg.rotation = 0.38 * p.miss + 0.12 * p.sway;
      egg.setSize(
        52 * delivery + 20 * p.stampede,
        54 * delivery - 16 * p.stampede,
      );
    },
  };
}

function lock(label: string) {
  return cutout(label)
    .moveTo(-3, 1)
    .bezierCurveTo(14, -33, 45, 12, 68, -12)
    .bezierCurveTo(82, -26, 64, -32, 57, -19)
    .bezierCurveTo(45, -16, 52, -52, 79, -40)
    .bezierCurveTo(111, -24, 82, 43, 22, 22)
    .quadraticCurveTo(2, 17, -3, 1)
    .closePath()
    .fill(0xff9eca)
    .stroke(OUTLINE)
    .moveTo(12, 12)
    .quadraticCurveTo(51, 29, 81, 1)
    .quadraticCurveTo(64, 34, 12, 12)
    .fill(0xed518b)
    .moveTo(4, -2)
    .quadraticCurveTo(17, -12, 32, -3)
    .quadraticCurveTo(55, 6, 70, -5)
    .quadraticCurveTo(57, 16, 32, 10)
    .quadraticCurveTo(12, 3, 4, -2)
    .fill(INK.cream)
    .moveTo(64, -33)
    .quadraticCurveTo(76, -40, 82, -25)
    .stroke({ color: INK.cream, width: 6 });
}

function bonbon() {
  return cutout('mint-wrapper')
    .poly([0, -14, 36, -36, 30, -12, 41, -4, 29, 8, 37, 29, 0, 14])
    .fill(0x4ddfd4)
    .stroke(OUTLINE)
    .poly([3, -5, 29, -26, 23, -6, 37, -4, 13, 2])
    .fill(0xafffee);
}

/** A flying bonbon sprouts a sugar moustache that sneezes clean off on duet. */
export function sugarWhiskers(art: SkyArt): SkyAct {
  const view = new Container({ label: 'candy' });
  const icing = cameo(art, 'frosty', 134);
  const whiskers = new Container({ label: 'moustache' });
  const left = lock('left-curl'),
    right = lock('right-curl');
  const nose = cutout('gumdrop')
    .ellipse(0, 0, 15, 13)
    .fill(0xe52550)
    .stroke(OUTLINE)
    .ellipse(-5, -4, 6, 4)
    .fill(INK.cream);
  const a = bonbon(),
    b = bonbon();
  a.scale.x = -1;
  a.x = -53;
  b.x = 53;
  whiskers.addChild(left, right, nose);
  view.addChild(a, b, icing, whiskers);
  return {
    view,
    pose(p) {
      const puff = p.dip + p.horn;
      const curl = 0.49 + 0.45 * p.hit + 0.24 * p.miss;
      const lift = Math.max(p.duet, 0.12 * p.stampede);
      a.rotation = 0.26 * p.bounce + 0.53 * p.hit;
      b.rotation = -a.rotation;
      icing.rotation = p.sway * 0.12 - 0.26 * p.miss;
      icing.setSize(134 + 9 * puff, 134 - 17 * puff);
      icing.y = 6 + p.bounce * 4 + 10 * lift;
      whiskers.position.set(7 - p.sway * 5, icing.y - 6 - 68 * lift);
      whiskers.rotation = icing.rotation - 0.06 * p.duet;
      whiskers.scale.set(1 - 0.12 * lift);
      left.scale.set(-curl, curl + 0.24 * p.stampede);
      right.scale.set(curl, left.scale.y);
      left.rotation = 0.13 + 0.13 * p.march + 0.25 * p.horn;
      right.rotation = -left.rotation + 1.15 * p.miss;
      nose.scale.set(0.7 + 0.33 * p.hit + 0.56 * p.horn);
    },
  };
}
