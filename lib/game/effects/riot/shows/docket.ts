import { type Action, socket, link } from '../scene';
import { smoothStep } from '../../../weather/clock';

/** The larger gavel arrives on the judge's own downbeat. */
export const sentence: Action = (d) => {
  const egg = socket(d);
  if (!egg || d.age > 0.394) return;
  const { age, front, alpha, r } = d;
  const wind = smoothStep(0.04, 0.21, age);
  const smack = smoothStep(0.291, 0.395, age);
  const angle = -0.53 * wind + smack * 0.91;
  front.print(
    'gavel',
    egg.x + r * (0.37 - 0.19 * smack),
    egg.y - r * (0.8 + 0.339 * wind - 0.51 * smack),
    r * 0.951,
    angle,
    alpha,
  );
};

/** Becoming a fiancée involves one kneeling frog and extraordinary momentum. */
export const proposal: Action = (d) => {
  const { age, r, front, alpha, x, y } = d;
  const arrive = smoothStep(0.031, 0.344, age);
  const dash = smoothStep(0.618, 1.137, age);
  const halt = smoothStep(1.077, 1.421, age);
  const toe = Math.abs(Math.sin(age * 26)) * (1 - halt);
  const fade = alpha * (1 - smoothStep(1.501, 1.583, age));
  const nose = x + r * (1.691 - 1.97 * dash - 0.123 * halt);
  const up = y - r * (0.494 + 0.086 * toe);
  if (age < 1.081)
    front.print(
      'groom',
      x - r * (0.512 + 0.83 * (1 - arrive)),
      y - r * 0.396,
      r * 0.893,
      0.089 * (1 - arrive),
      alpha,
    );
  front.print('bride', nose, up, r * 1.183, 0.051 * toe - 0.084 * halt, fade);
  const thrown = smoothStep(1.052, 1.352, age);
  const rx =
    x - r * (0.146 + 0.993 * (1 - arrive)) + (nose - x - r * 0.218) * thrown;
  const ry = y - r * (0.533 + 0.272 * Math.sin(thrown * Math.PI));
  front.print(
    'diamond',
    rx,
    ry,
    r * (0.176 + 0.239 * arrive),
    -6.61 * thrown,
    fade,
  );
  if (age > 1.155)
    front.print(
      'keyHeart',
      nose - r * 0.318,
      up - r * (0.416 + halt * 0.356),
      r * halt * 0.28,
      0.241,
      fade,
    );
};

/** The child has managed to turn a pacifier into an extension cord. */
export const dummy: Action = (d) => {
  const pram = socket(d),
    meal = socket(d, 1);
  if (!pram || !meal || d.age > 0.416) return;
  const lip = { x: pram.x - pram.w * 0.133, y: pram.y - pram.h * 0.101 };
  if (!d.lights.strand(d, lip, meal, d.r * 0.052, 0.38))
    link(
      d.front,
      lip.x,
      lip.y,
      meal.x - lip.x,
      meal.y - lip.y,
      d.r * 0.085,
      0xdb2245,
      d.alpha,
    );
};

/** Sing along to five different ivory keys. */
export const hymn: Action = (d) => {
  const bird = socket(d);
  if (!bird) return;
  const { age, r, alpha, front } = d;
  d.lights.paint(d, 'music', bird.x, bird.y, r * 1.253, 1);
  for (let i = 0; i < 5; i++) {
    const beat = smoothStep(0.085 + i * 0.131, 0.341 + i * 0.131, age);
    if (beat > 0 && beat < 1) {
      const angle = Math.sin(beat * Math.PI) * 0.3;
      front.print(
        'tooth',
        bird.x + r * (0.078 + 0.09 * i),
        bird.y - r * (0.284 + beat * 0.521),
        r * 0.314,
        angle,
        alpha * (1 - beat),
      );
    }
  }
};

/** Curtain up on the reigning queen. The rest of her is still in the stalls. */
export const pageant: Action = (d) => {
  const { age, r, front, x, y, alpha } = d;
  const lift = smoothStep(0.17, 0.436, age);
  const stretch = smoothStep(0.611, 1.232, age);
  const height = lift * 0.427 + stretch * 0.887;
  const wiggle = stretch * Math.cos(age * 19);
  const visibility = alpha * (1 - smoothStep(1.208, 1.273, age));
  const pos = { x: x + wiggle * r * 0.174, y: y - r * height };
  d.lights.paint(d, 'marquee', x, y - r * 0.71, r * 1.68, 1);
  if (stretch > 0) {
    const source = { x: x - r * 0.09, y: y - r * 0.168 };
    if (!d.lights.strand(d, source, pos, 0.113 * r, wiggle * 0.494))
      link(
        front,
        source.x,
        source.y,
        pos.x - source.x,
        pos.y - source.y,
        0.16 * r,
        0xc50056,
        visibility,
      );
  }
  front.print(
    'tapeworm',
    pos.x,
    pos.y,
    r * (0.34 + 0.63 * lift),
    0.127 * wiggle,
    visibility * lift,
    1,
    1 + 0.38 * stretch,
  );
  front.print(
    'intestines',
    x - r * 0.094,
    y - r * 0.277,
    r * 0.701,
    0.16,
    visibility,
    1,
    0.94 - 0.21 * stretch,
  );
};

/** Vigorous negotiations. Both delegates lose their entire arms. */
export const treaty: Action = (d) => {
  const grip = socket(d);
  if (!grip || d.age > 0.418) return;
  const { front, r, alpha, age } = d;
  for (const side of [-1, 1]) {
    const dy = r * (0.095 * Math.sin(age * 43) + side * 0.017);
    const dx = side * r * (0.928 + 0.175 * Math.cos(age * 19));
    front.print(
      side < 0 ? 'judgeEgg' : 'officer',
      grip.x + dx,
      grip.y - dy,
      r,
      -side * 0.131,
      alpha,
      side,
    );
    link(
      front,
      grip.x + side * r * 0.317,
      grip.y,
      dx * 0.594,
      -dy,
      r * 0.167,
      side < 0 ? 0xc41c41 : 0x1b4e96,
      alpha,
    );
  }
};

/** The sitter becomes first a little oil portrait, then a huge oil portrait,
 * then a surprisingly solid object on a collision course with the painter. */
export const portrait: Action = (d) => {
  const { front, x, y, r, age, alpha } = d;
  const unveil = smoothStep(0.335, 0.743, age);
  const lunge = smoothStep(1.143, 1.49, age);
  const show = alpha * (1 - smoothStep(1.462, 1.506, age));
  const fx = x + r * 0.382,
    fy = y - r * 0.748;
  const brush = Math.cos(28 * age);
  front.print(
    'portraitist',
    x - r * (0.562 + 0.091 * lunge),
    y - r * 0.519,
    r * 1.064,
    brush * 0.121 * (1 - lunge),
    show,
  );
  front.print('giltFrame', fx, fy, r * 1.428, 0.031 * brush * lunge, show);
  if (age > 0.721)
    front.print('splat', fx, fy, r * (0.695 + lunge * 0.458), 0.231, show);
  front.print(
    d.cue.morsel ?? 'eye',
    fx - r * 0.196 * lunge,
    fy,
    r * (0.652 + 1.094 * lunge),
    0.092 + 0.067 * brush,
    show * unveil,
    1,
    0.728 + unveil * 0.276,
    lunge > 0.01 ? 0xffffff : 0xffdb96,
  );
  if (age > 0.769) d.lights.paint(d, 'plasma', fx, fy, r * 0.725, 1);
};

/** The bather gets a tiny sip of champagne before the first speed bump. */
export const spa: Action = (d) => {
  const bath = socket(d);
  if (!bath) return;
  const { front, alpha, r, age } = d;
  const cy = bath.y - r * 0.243;
  d.lights.paint(d, 'foam', bath.x, cy, r * 0.817);
  if (age < 0.375) {
    front.print('skeleton', bath.x, cy, r * 0.648, age * 0.83, alpha);
    front.print(
      'highTea',
      bath.x - r * 0.323,
      cy - r * 0.11,
      r * 0.312,
      -age * 1.21,
      alpha,
    );
  }
};
