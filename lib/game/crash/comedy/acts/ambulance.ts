import { type Act, fling, point, shift, type Spot, weight } from '../act';
import type { Piece } from '../../stage';

/** Front bumper first. The back tyre is late. The driver is considerably
 * later and, to be quite frank, in no position to help. */
function loseCabin(a: Act, car: Piece, at: Spot) {
  const seat = shift(at, 52, -118);
  const driver = a.toss('fireGoose', seat, 127, [14, -15, 7]);
  a.hit(driver, (p) => a.paint('feathers', p, 0.72, 152));
  a.after(0.148, () => {
    if (!a.alive(car)) return;
    car.body.collider(0).setSensor(false);
    car.body.lockRotations(false, true);
    car.body.setGravityScale(2.1, true);
    fling(car, 13, -6, 3.1);
    const wheel = a.toss(
      'swimring',
      shift(point(car), -106, -47),
      114,
      [-24, -8, -19],
    );
    a.hit(wheel, (q) => a.sound('boing', q, 0.54));
  });
}

function flatten(a: Act, car: Piece, victim: Piece) {
  const at = point(car),
    under = point(victim);
  a.blood(under, victim, 2.81);
  a.paint('mince', under, 0.65, 178, [victim]);
  a.paint('treads', under, 0.47, 170, [victim, car]);
  a.sound('squish', under, 0.74, 0.056);
  a.log.announce('THE GOOD NEWS IS YOU ARE NO LONGER ON FIRE.');
  // A side-on 2D hull would shovel the patient ahead forever. Allow the
  // wheels to pass over them *after* a real collision, then put them back.
  car.body.collider(0).setSensor(true);
  car.body.setGravityScale(0, true);
  fling(car, 55, -0.9, 0);
  fling(victim, 8, 3.8, 9);
  loseCabin(a, car, at);
}

function scoop(a: Act, car: Piece, p: Piece) {
  // The low bumper scoops roadside debris over the hose reel. Pushing a
  // drum along the tarmac would turn it into a permanent snowplough.
  if (!car.protected || !a.loose(p)) return;
  const q = point(p);
  if (q.x < point(car).x) return;
  fling(p, 4, -32, -13);
}

/** Drive a fixed course through traffic. No access to the protagonist's
 * position or speed once the truck has entered. The driver can still miss. */
export function emergency(a: Act, braking = false) {
  const lane = { x: a.mark.x - (braking ? 554 : 465), y: -83 };
  const speed = braking ? 41 : 63;
  const car = a.toss('fireWagon', lane, 217, [speed, 0, 0, 1]);
  weight(car, 3.7, 0.048);
  car.body.lockRotations(true, true);
  car.body.collider(0).setRestitution(0);
  car.protected = true;
  a.paint('siren', lane, 0.73, 216, [car]);
  a.sound('honk', lane);
  drive(a, car, speed);
}

function drive(a: Act, car: Piece, speed: number) {
  let drove = false;
  a.hit(
    car,
    (_q, patient) => {
      if (!patient || !car.protected) return;
      drove = true;
      flatten(a, car, patient);
    },
    'star',
    (p) => {
      if (!drove) scoop(a, car, p);
    },
  );
  a.during(0.44, (_age, dt) => {
    if (drove || !a.alive(car)) return;
    const v = car.body.linvel();
    const suspension = Math.min(16, Math.max(0, -point(car).y - 83) * 0.31);
    fling(car, Math.min(speed, v.x + dt * 880), Math.max(v.y, suspension));
  });
  a.after(0.65, () => {
    if (!a.alive(car)) return;
    car.protected = false;
    car.body.lockRotations(false, true);
  });
}
