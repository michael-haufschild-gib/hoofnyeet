import { smoothStep as ease } from '../../../weather/clock';
import { at, prop, show, type FootAct } from './act';

function chapel(a: FootAct) {
  const { time: t, floor, front } = a;
  const mat = show(t, 0.085, 0.212, 0.575, 0.75);
  const toe = at(a, 'cap', 30, -18);
  const fling = show(t, 0.212, 0.374, 0.55, 0.753);
  const rise = ease(0.246, 0.542, t);
  const wed = ease(0.419, 0.575, t);
  const fly = Math.sin(rise * Math.PI);
  prop(a, 'welcome', -52, floor - 32, 165 * mat, -0.042, 1, 0.773);
  front.print(
    'bouquet',
    toe.x - 78 + 81 * rise,
    toe.y + (floor + 36) * (1 - rise) - 67 * fly,
    90 * fling,
    -0.43 + 5.7 * rise,
  );
  prop(
    a,
    'ring',
    toe.x + 7 * (1 - wed),
    toe.y - 12 - 65 * Math.sin(wed * Math.PI),
    138 * wed,
    0.16 * wed + toe.turn,
  );
}

function opera(a: FootAct) {
  const { time: t } = a;
  const snap = ease(0.241, 0.548, t);
  const pop = show(t, 0.195, 0.285, 0.477, 0.587);
  const ankle = at(a, 'ankle', -26, -17);
  prop(
    a,
    'bow',
    ankle.x - 38 * snap,
    ankle.y - 85 * snap,
    114 * pop,
    ankle.turn - 3 * snap,
  );
  const fan = at(a, 'cap', 8, -14);
  for (let i = 0; i < 5; i++) {
    const j = i - 2;
    const open = show(t - 0.012 * i, 0.23, 0.395, 0.615, 0.742);
    const bow = show(t - 0.013 * i, 0.404, 0.489, 0.525, 0.61);
    const stage = 1 - 0.313 * bow;
    const size = open * (73 - 5 * Math.abs(j)) * stage;
    prop(
      a,
      'toe',
      fan.x + j * 21 * open,
      fan.y - (34 - 5 * Math.abs(j)) * open * stage,
      size,
      j * 0.249 * open + 0.34 * bow,
      1,
      stage,
    );
  }
}

function radio(a: FootAct) {
  const { time: t, floor, front } = a;
  const sync = show(t, 0.264, 0.49, 0.532, 0.791);
  if (!sync) return;
  const heel = at(a, 'heel', -3, 7);
  const slide = ease(0.504, 0.794, t);
  // On narrow screens or with a callout on the left, kick diagonally
  // from above the toe. Both paths meet at the same heel click.
  const tight = Math.max(ease(335, 207, a.left), ease(0, 19, a.left - a.right));
  const arrive = show(t, 0.264, 0.353, 0.692, 0.791);
  const size = (166 - 37 * tight) * arrive;
  const wing = 94 - tight * 16 - a.left;
  const pair = Math.max(wing + 18 * tight, heel.x - 68 + 33 * tight);
  const reach = Math.min(137, a.right - 88);
  const cross = tight * (1 - show(t, 0.345, 0.487, 0.551, 0.735));
  const run = pair - (1 - sync) * Math.min(174, pair - wing);
  const x = run + (reach - run) * cross;
  const click = Math.sin(Math.PI * sync);
  const leap = Math.min(158, Math.max(0, a.top + heel.y - 158));
  const y = heel.y - 53 + (36 - 44 * tight) * click - leap * cross;
  front.print('stomp-radio', x, y, size, -0.37 * click + 0.84 * slide, 1, -1);
  const tooth = show(t, 0.432, 0.525, 0.678, 0.784);
  const spit = ease(0.512, 0.773, t);
  front.print(
    'tooth',
    run + 37,
    heel.y + 12 + (floor - heel.y - 48) * spit - 38 * Math.sin(Math.PI * spit),
    52 * tooth,
    0.62 + slide * 7,
  );
}

/** Choreography for pointe, the dance floor and the wedding march. */
export const danceShoes = { chapel, opera, radio };
