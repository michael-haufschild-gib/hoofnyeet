import { Container } from 'pixi.js';
import { INK } from '../../crew/ink';
import { OUTLINE, cameo, cutout, type SkyAct, type SkyArt } from './rig';

function topHat() {
  return cutout('silk-hat')
    .moveTo(-52, 24)
    .lineTo(-43, 72)
    .bezierCurveTo(-37, 89, 40, 89, 44, 72)
    .lineTo(52, 24)
    .closePath()
    .fill(0x60338c)
    .stroke(OUTLINE)
    .poly([-46, 36, -32, 38, -27, 76, -38, 73])
    .fill(0x9860e0)
    .moveTo(-49, 30)
    .lineTo(-46, 49)
    .quadraticCurveTo(0, 65, 47, 49)
    .lineTo(49, 30)
    .closePath()
    .fill(0xde325d)
    .stroke(OUTLINE)
    .moveTo(-78, 18)
    .bezierCurveTo(-43, 29, 43, 29, 78, 18)
    .lineTo(78, 27)
    .bezierCurveTo(62, 47, -62, 47, -78, 27)
    .closePath()
    .fill(0x9254c6)
    .stroke(OUTLINE)
    .poly([-60, 25, -22, 28, -28, 33, -48, 31])
    .fill(0xf4c4ec)
    .star(5, 49, 5, 20, 10, 0.13)
    .fill(INK.lemon)
    .stroke({ color: INK.plum, width: 4 });
}

function ears() {
  const g = cutout('bunny-ears');
  for (const side of [-1, 1]) {
    g.moveTo(0, 3)
      .bezierCurveTo(0, -53, 45 * side, -52, 14 * side, 4)
      .closePath()
      .fill(INK.cream)
      .stroke(OUTLINE);
    g.moveTo(side * 8, -5)
      .lineTo(side * 15, -23)
      .stroke({ color: INK.rose, width: 6 });
  }
  return g;
}

function glove() {
  return cutout('ta-da')
    .moveTo(-10, 19)
    .bezierCurveTo(-18, 16, -37, -9, -27, -13)
    .quadraticCurveTo(-23, -16, -15, -7)
    .bezierCurveTo(-31, -43, -11, -43, -7, -19)
    .bezierCurveTo(-11, -51, 7, -47, 6, -19)
    .bezierCurveTo(14, -45, 30, -33, 17, -8)
    .bezierCurveTo(32, -23, 43, -8, 11, 19)
    .closePath()
    .fill(INK.cream)
    .stroke(OUTLINE)
    .poly([-17, 0, -7, 10, 9, 5, 19, 0, 11, 13, -10, 13])
    .fill(0xe8bcee)
    .roundRect(-14, 14, 29, 11, 5)
    .fill(0xf4c4ec)
    .stroke({ color: INK.plum, width: 4 });
}

function tinyHat() {
  return cutout('hat-in-a-hat')
    .poly([-15, 0, -20, -23, 19, -23, 15, 0])
    .fill(0x7437b5)
    .stroke(OUTLINE)
    .rect(-16, -12, 32, 8)
    .fill(INK.lemon)
    .roundRect(-26, -4, 52, 10, 5)
    .fill(INK.plum);
}

/** Pull out clip-on ears, a disapproving goose, then the concealed second hat. */
export function disappearingGoose(art: SkyArt): SkyAct {
  const view = new Container({ label: 'carnival' });
  const back = cutout('velvet')
    .ellipse(0, 18, 81, 18)
    .fill(INK.plum)
    .ellipse(0, 17, 68, 11)
    .fill(0x612043);
  const bird = cameo(art, 'goose', 74, 110);
  const helper = cameo(art, 'goose', 44, 65);
  const mirror = -helper.scale.x;
  const height = helper.scale.y;
  helper.label = 'apprentice';
  const rabbit = ears(),
    mini = tinyHat(),
    hand = glove();
  view.addChild(back, helper, rabbit, bird, mini, hand, topHat());
  return {
    view,
    pose(p) {
      const rise = p.hit;
      const peel = Math.max(p.duet, p.stampede);
      const tug = 0.2 * p.bounce + p.horn * 0.54;
      const twin = p.full ? p.stampede : 0;
      helper.visible = twin > 0.03;
      helper.position.set(-52, 20 - 32 * twin);
      helper.scale.set(mirror * twin, height * twin);
      helper.rotation = -0.18 * p.sway;
      bird.visible = rise > 0.16;
      bird.setSize(74 * rise, 110 * rise);
      bird.y = 43 - 51 * rise;
      bird.rotation = -0.13 * p.march;
      rabbit.x = -8 + 54 * peel - 23 * p.miss - 95 * twin;
      rabbit.y =
        15 - 70 * rise + 21 * peel - 63 * p.miss + 4 * p.march - 6 * twin;
      rabbit.rotation = -0.2 * p.sway + 0.84 * (peel - twin) - 0.4 * p.miss;
      rabbit.scale.set(1 - 0.28 * twin);
      mini.visible = peel > 0.03;
      mini.position.set(-7 + 8 * bird.rotation, bird.y - 51);
      mini.scale.set(peel);
      mini.rotation = bird.rotation - 0.24;
      hand.visible = p.full;
      hand.position.set(
        56 + 10 * rise,
        15 - 22 * rise - 16 * p.miss + 4 * p.bounce,
      );
      hand.rotation = 0.34 + tug - 0.92 * peel;
      hand.scale.set(0.67 + 0.29 * rise);
    },
  };
}

function paperwork() {
  const g = cutout('appeal-form')
    .moveTo(-81, 19)
    .quadraticCurveTo(-71, -28, -18, -33)
    .lineTo(21, -33)
    .quadraticCurveTo(71, -28, 81, 19)
    .lineTo(51, 10)
    .lineTo(24, 17)
    .lineTo(0, 10)
    .lineTo(-24, 17)
    .lineTo(-51, 10)
    .closePath()
    .fill(INK.cream)
    .stroke(OUTLINE);
  for (const side of [-1, 1]) {
    g.poly([side * 25, -28, side * 45, -17, side * 52, 7, side * 26, 13]).fill(
      0xa8d6e6,
    );
    g.moveTo(side * 29, -11)
      .lineTo(side * 48, -6)
      .moveTo(side * 30, -1)
      .lineTo(side * 44, 2)
      .stroke({ color: 0x345175, width: 4 });
  }
  g.poly([-9, -25, 10, -25, 5, -14, 11, 1, 0, 11, -11, 1, -5, -14])
    .fill(0xf04055)
    .stroke({ color: INK.plum, width: 4, miterLimit: 1.4 });
  return g;
}

function parachute() {
  const group = new Container({ label: 'paper-chute' });
  const cords = cutout('lanyards')
    .moveTo(-72, 12)
    .lineTo(-20, 68)
    .lineTo(-27, 12)
    .moveTo(72, 12)
    .lineTo(20, 68)
    .lineTo(27, 12)
    .stroke({ color: INK.plum, width: 4 });
  group.addChild(cords, paperwork());
  return group;
}

function rescueStationery(art: SkyArt) {
  const spare = parachute();
  const hammer = cutout('emergency-gavel')
    .roundRect(-8, 62, 16, 77, 7)
    .fill(0xce6935)
    .stroke({ color: INK.plum, width: 11 })
    .roundRect(-38, 52, 76, 40, 9)
    .fill(0xbe4e32)
    .stroke({ color: INK.plum, width: 11 })
    .rect(-10, 57, 20, 30)
    .fill(INK.lemon);
  const stamp = cameo(art, 'stamp', 142);
  stamp.y = 102;
  spare.addChild(hammer, stamp);
  return { spare, hammer, stamp };
}

/** A judge ejects on office stationery. A bad roll puts the parachute below. */
export function emergencyChair(art: SkyArt): SkyAct {
  const view = new Container({ label: 'office' });
  const paper = parachute();
  const judge = cameo(art, 'officeGoose', 96, 128);
  const { spare, hammer, stamp } = rescueStationery(art);
  view.addChild(paper, judge, spare);
  return {
    view,
    pose(p) {
      const open = p.hit + p.miss;
      const lift = Math.max(p.duet, p.stampede);
      const tilt = 0.105 * p.sway + Math.PI * p.miss + 0.24 * p.horn;
      const sin = Math.sin(tilt),
        cos = Math.cos(tilt);
      const chute = 17 + 38 * open - 9 * p.dip;
      const hang = 7 + 13 * open + 4 * p.bounce;
      paper.position.set(sin * chute, -cos * chute);
      paper.rotation = tilt;
      paper.scale.set(0.2 + 0.69 * open + 0.13 * lift, 0.52 + 0.48 * open);
      judge.position.set(8 * lift - sin * hang, cos * hang);
      judge.rotation = tilt - 0.09 * p.march;
      spare.visible = p.full && lift > 0.03;
      spare.position.set(-68 + 6 * p.sway, -13 + 7 * p.bounce);
      spare.scale.set(0.32 * lift);
      spare.rotation = -0.27 + 0.08 * p.march;
      stamp.visible = p.stampede > 0;
      hammer.visible = !stamp.visible;
    },
  };
}
