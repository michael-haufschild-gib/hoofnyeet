import { smoothStep as ease } from '../../../weather/clock';
import { at, prop, show, type FootAct } from './act';

function farm(a: FootAct) {
  const { time: t } = a;
  const cuff = at(a, 'ankle', 29, -81);
  const tug = show(t, 0.064, 0.145, 0.392, 0.507);
  const out = ease(0.299, 0.467, t);
  const swing = Math.sin(Math.PI * out);
  prop(
    a,
    'leg',
    cuff.x + 61 * out,
    Math.max(cuff.y - 21 - 87 * out, 8 + 78 * tug - a.top),
    139 * tug,
    cuff.turn + 1.32 * swing,
    tug,
    1 + 0.21 * swing,
    a.back,
  );
  const surrender = ease(0.346, 0.495, t);
  const snap = Math.sin(28 * (t - 0.457)) * ease(0.94, 0.453, t);
  const lift = (39 + 6 * snap) * surrender;
  prop(
    a,
    'sock',
    cuff.x + lift * 0.92,
    cuff.y - lift * 0.52,
    (141 + 12 * snap) * surrender,
    0.017 + 0.18 * snap + cuff.turn * 0.5,
  );
}

function carnival(a: FootAct) {
  const { time: t, floor, front } = a;
  const horn = at(a, 'heel', -24, -14);
  const toot = show(t, 0.012, 0.096, 0.214, 0.35);
  prop(
    a,
    'horn',
    horn.x - 9 * toot,
    horn.y - 10,
    103 * toot,
    0.4 + horn.turn,
    1,
    1 - 0.21 * toot,
  );
  // The parade crosses the arch. Keep each shoe up out of the red spray.
  for (let i = 0; i < 3; i++) {
    const time = t - 0.223 - 0.096 * i;
    const march = ease(0, 0.391, time);
    const point = show(time, 0, 0.067, 0.292, 0.404);
    if (!point) continue;
    const step = Math.cos(42 * time);
    const scale = i === 2 ? 90 : 76;
    front.print(
      'stomp-carnival',
      -94 + 267 * march,
      floor - 42 - 21 * Math.abs(step) - (i % 2) * 11,
      scale * point,
      0.29 * step,
      1,
      1,
      1 - 0.11 * step,
    );
  }
}

function office(a: FootAct) {
  const { time: t, floor } = a;
  const refuse = show(t, 0.156, 0.279, 0.69, 0.82);
  const running = show(t, 0.265, 0.367, 0.607, 0.75);
  const tick = ease(0.265, 0.695, t);
  const hop = Math.sin(51 * t);
  // Jump the cap as the pressed head springs back up, then vault the
  // callout at the edge of the screen. Leave the sign clear of the tail.
  const hurdle = ease(0.286, 0.46, t);
  const escape = ease(0.436, 0.614, t);
  const rise = 53 + 60 * hurdle + 125 * escape + 20 * Math.abs(hop);
  prop(
    a,
    'refusal',
    -26,
    floor - 42,
    126 * refuse,
    -0.111 + 0.12 * (1 - refuse),
  );
  prop(
    a,
    'tooth',
    Math.min(a.right - 38, 47 + 143 * tick),
    Math.max(floor - rise, 52 * running - a.top),
    92 * running,
    0.2 * hop,
  );
}

function clock(a: FootAct) {
  const { time: t } = a;
  const door = at(a, 'cap', 17, -20);
  const launch = show(t, 0.246, 0.35, 0.554, 0.649);
  const peek = ease(0.476, 0.561, t);
  prop(
    a,
    'bird',
    door.x + 45 * launch,
    door.y - 14 * launch,
    114 * launch,
    -0.16 + 0.34 * peek + door.turn,
  );
  const slam = show(t, 0.542, 0.637, 0.684, 0.822);
  prop(
    a,
    'shutters',
    door.x,
    door.y,
    84 * slam,
    door.turn,
    1,
    1 + 0.21 * Math.sin(43 * (t - 0.651)),
  );
}

function vault(a: FootAct) {
  const { time: t } = a;
  const socket = at(a, 'tongue', -18, -21);
  const flip = ease(0.177, 0.416, t);
  const take = ease(0.442, 0.63, t);
  const showCoin = show(t, 0.163, 0.32, 0.514, 0.646);
  const reach = show(t, 0.296, 0.404, 0.449, 0.64);
  const x = socket.x + (1 - take) * (67 + 29 * flip);
  const y =
    socket.y + (1 - take) * (105 - 85 * flip - 76 * Math.sin(Math.PI * flip));
  prop(
    a,
    'coin',
    x,
    y,
    110 * showCoin,
    Math.PI * 2 * (flip - 1) - 0.12,
    1,
    1 + 0.24 * Math.sin(flip * 4 * Math.PI),
  );
  prop(
    a,
    'claw',
    socket.x + reach * 86,
    socket.y - 28 + 4 * reach,
    95 * reach,
    -0.8 + 0.43 * reach,
  );
}

function moon(a: FootAct) {
  const { time: t } = a;
  const lace = at(a, 'tongue', -1, -30);
  const theta = Math.PI * 2 * ease(0.236, 0.895, t) - 0.68;
  const drift = show(t, 0.178, 0.313, 0.816, 0.935);
  const side = Math.sin(theta);
  const layer = side < -0.6 ? a.back : a.front;
  const x = lace.x + 129 * Math.cos(theta);
  const y = lace.y + 65 * side + 24 * Math.cos(theta);
  prop(a, 'pickle', x, y, (102 + 12 * side) * drift, theta * 1.3, 1, 1, layer);
}

/** Printed marks, escaping workers and a very small clown car. */
export const workShoes = { farm, carnival, office, clock, vault, moon };
