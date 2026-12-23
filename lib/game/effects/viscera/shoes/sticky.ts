import { smoothStep as ease } from '../../../weather/clock';
import { at, prop, show, string, type FootAct } from './act';

function candy(a: FootAct) {
  const { time: t, floor, front } = a;
  const toe = at(a, 'cap', 35, 16);
  const grow = show(t, 0.17, 0.465, 0.514, 0.581);
  const strand = show(t, 0.095, 0.186, 0.35, 0.448);
  const pull = ease(0.25, 0.564, t);
  const x = toe.x - 65 * pull;
  const y = toe.y - 114 * pull;
  string(
    front,
    toe.x,
    toe.y,
    toe.x - 9,
    floor,
    10 - 8 * pull,
    0xff8fcc,
    strand,
  );
  prop(a, 'gum', x, y, 159 * grow, 0.21 * t);
  front.print('madMolar', x, y, 73 * grow, -0.21 * Math.cos(24 * t));
  const burst = show(t, 0.52, 0.56, 0.566, 0.73);
  const push = ease(0.52, 0.734, t);
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    prop(
      a,
      'gum',
      x + Math.cos(angle) * push * 93,
      y + Math.sin(angle) * push * 76,
      41 * burst,
    );
  }
}

function feast(a: FootAct) {
  const { time: t } = a;
  for (let i = 0; i < 5; i++) {
    const vent = at(
      a,
      i < 2 ? 'tongue' : 'cap',
      i < 2 ? -25 + i * 28 : -34 + 26 * (i - 2),
      i < 2 ? 7 : -26,
    );
    const wait = t - 0.03 * i;
    const extrude = show(wait, 0.117, 0.311, 0.53, 0.672);
    const lift = i === 2 ? ease(0.531, 0.647, t) : 0;
    const height = extrude * (51 + 3 * Math.sin(9 * wait + i));
    prop(
      a,
      'curl',
      vent.x + 5 * Math.sin(17 * wait) - 6 * lift,
      vent.y + height * 0.41 - 72 * lift,
      height * 1.55,
      0.144 * Math.cos(21 * wait) - 2 * lift,
    );
  }
  const roll = ease(0.415, 0.642, t);
  const elbow = at(a, 'cap', -34, -11);
  const turn = show(t, 0.292, 0.43, 0.641, 0.759);
  prop(
    a,
    'fork',
    elbow.x - 9 + 30 * roll,
    elbow.y + 30 - 91 * roll,
    120 * turn,
    0.37 - 5.9 * roll,
  );
}

function glue(a: FootAct) {
  const { time: t, floor, back } = a;
  const peel = show(t, 0.121, 0.25, 0.43, 0.587);
  const snap = ease(0.462, 0.596, t);
  const sole = floor - (floor + 19) * snap;
  const tongue = at(a, 'tongue', -13, -21);
  prop(
    a,
    'outsole',
    0,
    sole - 18,
    245,
    0.131 * Math.sin(Math.PI * snap),
    peel,
    1,
    back,
  );
  for (let i = -2; i < 3; i++) {
    const heel = at(
      a,
      i < 0 ? 'heel' : 'ball',
      i < 0 ? 60 + 38 * i : 39 * i,
      7,
    );
    string(
      back,
      heel.x,
      heel.y,
      44 * i,
      sole - 21,
      3 + 4 * snap,
      0xffdb5e,
      peel,
    );
  }
  const slap = show(t, 0.476, 0.581, 0.835, 0.922);
  const bow = Math.sin(44 * (t - 0.563)) * ease(0.865, 0.581, t);
  prop(
    a,
    'laces',
    tongue.x,
    tongue.y,
    111 * slap,
    tongue.turn + 0.18 * bow,
    1,
    1 + 0.27 * bow,
  );
}

function reef(a: FootAct) {
  const { time: t } = a;
  const swim = ease(0.382, 0.694, t);
  const flash = show(t, 0.119, 0.274, 0.58, 0.701);
  const blink = show(t, 0.325, 0.364, 0.373, 0.41);
  const toe = at(a, 'cap', 11, 9);
  const sock = at(a, 'ankle', -25, -30);
  const x = toe.x + (sock.x - toe.x) * swim;
  const y = toe.y + (sock.y - toe.y) * swim - 57 * Math.sin(Math.PI * swim);
  const angle =
    toe.turn + 0.566 * Math.sin(Math.PI * swim * 2) + 0.13 * Math.sin(t * 35);
  prop(a, 'sardine', x, y, 119 * flash, angle, 1, 1 - 0.11 * blink);
  a.front.strip(x - 24, y - 17, 19, 2.1, angle, 0x252239, blink);
}

/** Viscous acts timed from the same lift as the gore underneath. */
export const stickySoles = { candy, feast, glue, reef };
