import { pinAt, type Entrails, cargoFace } from '../../catalogue/encores/offal';
import { random } from '../../content';
import { type Piece } from '../stage';
import {
  Act,
  type Theatre,
  fling,
  point,
  shift,
  type Spot,
  weight,
} from './act';

function sickBag(a: Act, stomach: Piece, at: Spot) {
  stomach.part = 'queasy';
  a.after(0.104, () => {
    if (!a.alive(stomach)) return;
    stomach.part = 'screaming';
    const pos = point(stomach);
    a.paint('fountain', pos, 0.49, 126);
    const breakfast = a.toss('hotcakes', shift(pos, 16, -53), 57, [
      a.forward + 5,
      -14,
      9,
      4,
    ]);
    weight(breakfast, 0.078);
    fling(stomach, a.forward - 4, -4, -5);
  });
  a.sound('squish', at, 0.42);
}

function unpack(a: Act, bag: Piece, at: Spot, guest: Entrails['guest']) {
  if (guest === 'captain') return sickBag(a, bag, at);
  if (guest === 'aceLiver') {
    a.paint('fire', at, 0.39, 156, [bag]);
    fling(bag, a.forward + 8, -18, 9);
  } else if (guest === 'parasol') {
    bag.body.setGravityScale(0.69, true);
    fling(bag, a.forward + 1, -11, -4);
    a.paint('feathers', at, 0.38, 115);
  } else if (guest === 'strayEye') {
    a.paint('tearduct', at, 0.57, 105, [bag]);
    fling(bag, a.forward + 4, -11, 13);
  } else {
    a.paint('mince', at, 0.48, 136);
    a.blood(at, bag, 1.41);
  }
}

function detachment(a: Act, rope: Entrails) {
  const hero = a.hero;
  if (!hero) return;
  const tip = rope.xy.length - 2;
  const pos = a.at(pinAt(rope.xy, tip), pinAt(rope.xy, tip + 1));
  pos.y = Math.min(-30, pos.y);
  const part = cargoFace(rope, rope.at, true);
  const organ = a.toss(part, pos, 67, [a.forward + 4, -7.3, -3, 3.7]);
  weight(organ, 0.13);
  a.paint('nerve', pos, 0.43, 153, [hero, organ]);
  a.spring(organ, 0.196, (q) => unpack(a, organ, q, rope.guest));
}

/** Wait for buildPony. This job has a private source of variation, leaving
 * the director's draws and every other performance's seeds untouched. */
export function checkBaggage(room: Theatre, seed: number, rope?: Entrails) {
  if (!rope) return;
  const privateRoom = { ...room, roll: random(seed ^ 0x9a13ca) };
  room.calls.at(0, () => detachment(new Act(privateRoom), rope));
}
