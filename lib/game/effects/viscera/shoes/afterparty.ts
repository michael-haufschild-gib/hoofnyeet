import { smoothStep as ease } from '../../../weather/clock';
import { at, prop, show, type FootAct } from './act';

function morgue(a: FootAct) {
  const { time: t } = a;
  const toe = a.pose.bone('nail4');
  const turn = ease(0.207, 0.452, t);
  const shiver = 0.068 * Math.sin(61 * t);
  const flap = Math.sin(0.65 + 2.74 * turn);
  const scale = show(t, 0.201, 0.382, 0.819, 0.968);
  const pull = Math.sin(turn * Math.PI);
  prop(
    a,
    'tag',
    toe.x - 22 * turn,
    toe.y + 12 - 35 * turn - 61 * flap,
    117 * scale,
    shiver + pull * 3,
    1,
    1 - 0.21 * pull,
  );
}

function flume(a: FootAct) {
  const { time: t, front } = a;
  const pull = ease(0.184, 0.333, t);
  const sole = at(a, 'cap', -18, -39);
  const gasp = show(t, 0.099, 0.268, 0.49, 0.612);
  const blow = show(t, 0.309, 0.362, 0.482, 0.665);
  const x = sole.x - 11 + 23 * pull;
  const y = sole.y - 59 * pull;
  prop(a, 'whistle', x, y, 117 * gasp, -0.49 + 0.13 * Math.cos(46 * t));
  const leap = ease(0.299, 0.679, t);
  front.print(
    'swimring',
    x + 75 * leap,
    y - 83 * Math.sin(Math.PI * leap),
    81 * blow,
    -5.5 * leap,
  );
}

function aviary(a: FootAct) {
  const { time: t } = a;
  const claw = a.pose.bone('nail1');
  const honk = show(t, 0.246, 0.372, 0.481, 0.552);
  const grab = show(t, 0.139, 0.292, 0.663, 0.775);
  const fly = ease(0.573, 0.742, t);
  const x = claw.x + 35 + 55 * fly;
  const y = claw.y - 21 - 69 * honk - 101 * fly;
  prop(
    a,
    'cracker',
    x,
    y,
    165 * grab,
    claw.rotation + 0.13 * Math.sin(42 * t) + 3.3 * fly,
    1,
    0.74 + 0.466 * honk,
  );
}

function crypt(a: FootAct) {
  const { time: t } = a;
  const coil = show(t, 0.173, 0.337, 0.57, 0.759);
  const ankle = at(a, 'ankle', 57, -80);
  const bite = ease(0.372, 0.518, t);
  const arc = Math.sin(bite * Math.PI);
  const x = ankle.x + 65 * coil - 74 * bite;
  const y = ankle.y - 8 * coil + 74 * bite - 30 * arc;
  prop(a, 'mummy', x, y, 122 * coil, ankle.turn - 0.61 * arc);
}

function noon(a: FootAct) {
  const { time: t } = a;
  const spurs = at(a, 'heel', -36, -31);
  const tip = at(a, 'cap', 54, -42);
  const bite = ease(0.276, 0.47, t);
  const recoil = ease(0.533, 0.753, t);
  const leap = Math.sin(bite * Math.PI);
  const snap = show(t, 0.128, 0.288, 0.583, 0.795);
  const x = tip.x * (1 - bite) + spurs.x * bite + 24 + 177 * recoil;
  const y =
    tip.y * (1 - bite) +
    spurs.y * bite -
    59 * leap -
    89 * Math.sin(Math.PI * recoil);
  a.front.print(
    'sole-noon-snake',
    x,
    y,
    113 * snap,
    0.57 * leap - 0.42 * bite + 5 * recoil,
    1,
    -1,
  );
}

function nebula(a: FootAct) {
  const { time: t, back } = a;
  const heel = at(a, 'heel', -12, 11);
  const top = at(a, 'cap', -8, -31);
  const jet = show(t, 0.164, 0.318, 0.448, 0.705);
  const jump = ease(0.218, 0.669, t);
  const lift = Math.sin(jump * Math.PI);
  const arc = show(t, 0.159, 0.268, 0.57, 0.697);
  back.print(
    'bean-propulsion-cloud',
    heel.x,
    heel.y + 39 * jet,
    98 * jet,
    -1.63,
  );
  prop(
    a,
    'yolk',
    top.x + 43 * lift,
    top.y - 139 * lift,
    121 * arc,
    -6.29 * jump,
    1,
    1 + 0.1 * Math.cos(jump * 16),
  );
}

/** The six encore venues still finish on a heel, set of talons or toes. */
export const lastShoes = { morgue, flume, aviary, crypt, noon, nebula };
