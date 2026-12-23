import { smoothStep as ease } from '../../../weather/clock';
import { at, prop, show, type FootAct } from './act';

function jurassic(a: FootAct) {
  const { time: t, front } = a;
  const nail = a.pose.bone('nail4');
  const grab = show(t, 0.254, 0.332, 0.612, 0.805);
  const pick = ease(0.363, 0.582, t);
  const toss = ease(0.592, 0.812, t);
  const x = nail.x + 1 + 27 * Math.sin(pick * Math.PI) - 78 * toss;
  const y = nail.y + 17 - 31 * pick - 115 * toss;
  front.print('bone', x, y, 82 * grab, -0.54 + pick * 1.68 - toss * 6);
}

function gut(a: FootAct) {
  const { time: t, age, floor } = a;
  const wash = show(t, 0.16, 0.274, 0.536, 0.743);
  const flee = ease(0.21, 0.707, t);
  const lead = a.pose.bone('nail2');
  const step = Math.cos(54 * t);
  prop(
    a,
    'soap',
    lead.x + (143 - lead.x) * flee,
    lead.y - 24 - 53 * flee - 14 * Math.abs(step),
    110 * wash,
    0.22 * step,
  );
  const gas = show(t, 0.068, 0.291, 0.464, 0.655);
  prop(
    a,
    'stench',
    18 + 7 * Math.sin(t * 27),
    -74 - 75 * gas,
    134 * gas,
    0.16 * Math.sin(29 * t),
  );
  for (let i = 0; i < 3; i++) {
    const faint = ease(0.29 + i * 0.052, 0.57 + i * 0.05, t);
    const orbit = age * 9 + 2.13 * i;
    const x = 110 * Math.cos(orbit);
    const high = -152 + 40 * Math.sin(orbit);
    const y = high + (floor - 12 - high) * faint;
    prop(
      a,
      'fly',
      x,
      y,
      show(t, -3, -2, 0.699, 0.812) * (53 - 4 * i),
      0.35 * Math.cos(orbit) + Math.PI * faint,
    );
  }
}

function afterlife(a: FootAct) {
  const { time: t, age, front } = a;
  // Each eye checks its own toe before any solver hit is possible.
  const look = ease(0.069, 0.167, age) * ease(0.736, 0.513, t);
  for (let i = 0; i < 5; i++) {
    const nail = a.pose.bone('nail' + i);
    const blink = show(
      t,
      0.268 + 0.036 * i,
      0.302 + 0.036 * i,
      0.316 + 0.036 * i,
      0.383 + 0.036 * i,
    );
    const squash = 1 - 0.62 * blink;
    front.print(
      i % 2 ? 'eye' : 'eyeball-right',
      nail.x,
      nail.y - 2 - (i % 2) * 6,
      look * (34 - i) * squash,
      Math.sin(17 * age + 0.9 * i),
      1,
      1,
      squash,
    );
  }
}

function hatchery(a: FootAct) {
  const { time: t, front } = a;
  const boot = a.pose.bone('nail0');
  const egg = show(t, 0.168, 0.253, 0.443, 0.647);
  const bird = show(t, 0.313, 0.427, 0.68, 0.826);
  const split = ease(0.326, 0.687, t);
  const x = boot.x - 17 - 91 * split;
  const y = boot.y - 68 * split - 45 * Math.sin(split * Math.PI);
  front.print('stomp-hatchery', x, y, 124 * bird, 0.39 * Math.cos(split * 7));
  prop(
    a,
    'shell',
    boot.x - 16 * split,
    boot.y + 9 * split,
    96 * egg,
    -0.48 * split,
  );
}

function uranus(a: FootAct) {
  const { time: t } = a;
  const lip = at(a, 'cap', 10, -11);
  const smell = show(t, 0.069, 0.267, 0.396, 0.579);
  const peek = show(t, 0.156, 0.325, 0.549, 0.691);
  const lean = Math.sin(t * 18);
  prop(
    a,
    'stench',
    lip.x + 20 + 12 * lean,
    lip.y - 66 * smell,
    99 * smell,
    -0.27 * lean,
  );
  prop(
    a,
    'nose',
    lip.x + 19 * peek,
    lip.y - 29 * peek,
    106 * peek,
    lip.turn + 0.25 * lean,
  );
}

/** Independent toes carry the joke, even when the ankle is upside down. */
export const unrulyToes = { jurassic, gut, afterlife, hatchery, uranus };
