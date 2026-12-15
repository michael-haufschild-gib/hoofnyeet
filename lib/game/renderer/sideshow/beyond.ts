import { Container } from 'pixi.js';
import { INK } from '../../crew/ink';
import { OUTLINE, cameo, cutout, type SkyAct, type SkyArt } from './rig';

function tractorBeam(label: string, color: number) {
  const g = cutout(label)
    .poly([-14, -41, 14, -41, 58, 46, -58, 46])
    .fill({ color, alpha: 0.64 })
    .moveTo(-16, -40)
    .lineTo(-59, 43)
    .moveTo(16, -40)
    .lineTo(59, 43)
    .stroke({ color, width: 6 });
  for (const y of [-13, 10]) {
    g.moveTo(-17, y)
      .lineTo(0, y + 10)
      .lineTo(17, y)
      .stroke({ color: INK.cream, width: 7, miterLimit: 1.4 });
  }
  return g;
}

// Paired bolt traces share the sprite batch with the wedge and the shuttle.
// Length and direction follow the port even while the ship is tumbling.
function tracer(label: string) {
  return cutout(label)
    .roundRect(-4.5, -12, 9, 24, 4.5)
    .fill(0xdb047e)
    .roundRect(-2, -9, 4, 18, 2)
    .fill(0xfffbc4)
    .circle(0, 8, 3)
    .fill(0xffffff);
}

function chase(
  line: ReturnType<typeof tracer>,
  ship: Container,
  wedge: Container,
  side: number,
  beat: number,
  intensity: number,
) {
  line.visible = intensity > 0.04;
  const t = 0.53 + side * 0.34 * beat;
  const x = ship.x + side * 23;
  const y = ship.y + 21;
  const dx = wedge.x - x + side * 13;
  const dy = wedge.y - y - 8;
  line.position.set(x + dx * t, y + dy * t);
  line.rotation = -Math.atan2(dx, dy);
  line.scale.y = 0.78 + 0.28 * side * beat;
  line.alpha = intensity;
}

function antenna() {
  return cutout('stolen-antenna')
    .moveTo(0, 0)
    .lineTo(32, -24)
    .stroke({ color: INK.plum, width: 12 })
    .moveTo(0, 0)
    .lineTo(32, -24)
    .stroke({ color: INK.lemon, width: 5 })
    .circle(34, -27, 12)
    .fill(0x08cdd3)
    .stroke(OUTLINE)
    .circle(31, -31, 5)
    .fill(INK.cream);
}

function orbit(art: SkyArt) {
  const pair = new Container({ label: 'flying-saucers' });
  const a = cameo(art, 'ufo', 39, 37);
  const b = cameo(art, 'ufo', 39, 37);
  a.position.set(70, -21);
  b.position.set(-70, 21);
  pair.addChild(a, b);
  return pair;
}

/** The wedge swivels its own tractor beam upward and keeps the antenna. */
export function reverseAbduction(art: SkyArt): SkyAct {
  const view = new Container({ label: 'moon' });
  const down = tractorBeam('alien-beam', INK.blue);
  const up = tractorBeam('cheese-beam', INK.lemon);
  up.rotation = Math.PI;
  const saucer = cameo(art, 'ufo', 98, 93);
  const cheese = cameo(art, 'wedge', 99);
  const prize = antenna(),
    fleet = orbit(art);
  const left = tracer('port-bolt'),
    right = tracer('starboard-bolt');
  view.addChild(down, up, saucer, prize, left, right, cheese, fleet);
  return {
    view,
    pose(p) {
      const caught = p.hit;
      const gain = Math.max(p.duet, p.stampede);
      const surrender = 1 - 0.65 * caught - 0.23 * gain;
      const bob = 4 * p.bounce;
      const drift = 25 * p.sway;
      down.alpha = 1 - caught - p.miss;
      down.visible = down.alpha > 0.03;
      down.rotation = drift * 0.009;
      up.visible = caught > 0.03;
      up.alpha = caught;
      up.scale.x = 1 + 0.08 * p.bounce;
      saucer.position.set(
        drift * (1 - caught),
        -45 + bob + 42 * caught + 40 * gain + 72 * p.miss,
      );
      saucer.setSize(98 * surrender, 93 * surrender);
      saucer.rotation = 0.21 * p.sway + 1.9 * caught - 0.3 * p.miss;
      cheese.position.set(drift * p.miss, 45 - 89 * p.miss - 5 * p.horn);
      cheese.setSize(99 + 11 * p.horn, 99 - 18 * p.dip);
      cheese.rotation = -0.08 * p.march + 0.2 * caught + 0.37 * p.miss;
      chase(left, saucer, cheese, -1, p.bounce, down.alpha);
      chase(right, saucer, cheese, 1, p.bounce, down.alpha);
      prize.visible = p.duet > 0.03;
      prize.scale.set(p.duet);
      prize.position.set(31, 51);
      prize.rotation = p.march * 0.26;
      fleet.visible = p.full && p.stampede > 0.03;
      fleet.rotation = -0.44 + 0.4 * p.sway;
      fleet.scale.set(p.stampede);
      fleet.y = -8;
    },
  };
}

function halo(label: string) {
  return cutout(label)
    .ellipse(0, 0, 50, 17)
    .fill(INK.plum)
    .ellipse(0, 0, 45, 13)
    .fill(INK.lemon)
    .ellipse(0, 0, 36, 6)
    .fill(0x1db8e9);
}

function innerTube() {
  return cutout('tube-back')
    .moveTo(-44, -3)
    .bezierCurveTo(-34, -23, 36, -23, 44, -3)
    .lineTo(41, 3)
    .quadraticCurveTo(0, -14, -41, 3)
    .closePath()
    .fill(0xed542c)
    .stroke(OUTLINE);
}

function swimRing() {
  return cutout('swim-ring')
    .moveTo(-44, -5)
    .bezierCurveTo(-30, 4, 28, 4, 44, -5)
    .bezierCurveTo(56, 25, -56, 25, -44, -5)
    .closePath()
    .fill(0xff7824)
    .stroke(OUTLINE)
    .poly([-29, 4, -16, 6, -19, 13, -31, 10])
    .poly([17, 6, 29, 4, 31, 10, 20, 13])
    .fill(INK.cream);
}

function splash() {
  return cutout('high-dive')
    .moveTo(-31, 10)
    .bezierCurveTo(-43, 2, -57, -1, -47, -13)
    .quadraticCurveTo(-40, -20, -23, -6)
    .bezierCurveTo(-34, -35, -18, -44, -10, -11)
    .quadraticCurveTo(2, -39, 9, -9)
    .quadraticCurveTo(43, -29, 27, 8)
    .closePath()
    .fill(INK.blue)
    .stroke(OUTLINE)
    .circle(19, -28, 6)
    .circle(-39, -30, 4)
    .fill(INK.cream);
}

/** Dive through one halo and pop out of the other wearing a lifesaver. */
export function secondHalo(art: SkyArt): SkyAct {
  const view = new Container({ label: 'afterlife' });
  const entry = halo('first-halo'),
    exit = halo('second-halo');
  const bones = cameo(art, 'skeleton', 75, 92),
    soap = cameo(art, 'soap', 78);
  const diver = new Container({ label: 'high-diver' });
  diver.addChild(bones, soap);
  const ghost = cameo(art, 'ghost', 68, 112);
  const board = cutout('springboard')
    .roundRect(-8, -6, 78, 12, 5)
    .fill(0xf27baa)
    .stroke(OUTLINE);
  const rim = innerTube(),
    ring = swimRing(),
    spray = splash();
  board.position.set(-85, 27);
  entry.position.set(-43, 56);
  exit.position.set(45, 28);
  view.addChild(entry, exit, board, diver, rim, ghost, ring, spray);
  return {
    view,
    pose(p) {
      const dive = p.hit;
      const jump = Math.sin(dive * Math.PI);
      const pull = p.duet;
      const lure = p.miss;
      const swing = 0.13 * p.march;
      bones.visible = !p.gentle;
      soap.visible = p.gentle;
      board.rotation = 0.07 * p.bounce - 0.34 * dive + 0.15 * p.dip;
      diver.position.set(
        -46 + 9 * jump,
        -16 - 30 * jump + 67 * dive - 35 * pull + 3 * p.bounce,
      );
      diver.rotation = swing + 2.6 * dive + 0.42 * lure;
      diver.scale.set(1 - 0.86 * dive + 0.62 * pull - 0.16 * lure);
      ghost.visible = dive > 0.08;
      ghost.position.set(45 - 11 * pull, 24 - 52 * dive + 4 * p.sway);
      ghost.setSize(68 * dive, 112 * dive);
      ghost.rotation = -swing - 0.39 * pull;
      ring.position.set(
        45 - 90 * lure - 9 * pull,
        27 - 39 * dive + 22 * lure - 69 * p.stampede,
      );
      ring.rotation = swing + 0.4 * p.horn;
      rim.position.copyFrom(ring.position);
      rim.rotation = ring.rotation;
      spray.visible = p.full && dive > 0.25;
      spray.position.set(-36, 53);
      spray.scale.set((dive - 0.25) * (1.2 - pull));
    },
  };
}
