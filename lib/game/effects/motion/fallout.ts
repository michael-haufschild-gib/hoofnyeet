import type { Container, MeshSimple } from 'pixi.js';
import { clamp } from './easing';
import { ESCALATION_AT } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import type { ImpactShot } from '../impact-caption';
import type { nuclearPose } from './nuclear-motion';

type Picture = Pick<ImpactShot, 'w' | 'h' | 'captionInset' | 'world'>;
type Pose = NonNullable<ReturnType<typeof nuclearPose>>;

/** One intake as the portal opens. Release before the first regular bite. */
export function gulpCloud(time: number) {
  return clamp((time - ESCALATION_AT) / 0.76);
}

// Borrow the blast's own duck. Keep the feet planted next to the road
// as the belly swells. The descending helmet has the same origin.
function perch(duck: Container, r: Picture, pulse: number) {
  const { world, w, h } = r;
  const scale = Math.max(0.6, Math.min(1.46, Math.min(w, h) * 0.0025));
  const zoom = world.scale.x;
  const seat = Math.max(46 * scale, Math.min(0.14 * w, 142));
  const floor = h - r.captionInset - Math.max(16, Math.min(84, h * 0.124));
  const size = scale * (1 + 0.41 * pulse);
  duck.scale.set(size / zoom, (scale * (1 + 0.28 * pulse)) / zoom);
  duck.position.set(
    (seat - world.x - 120 * size) / zoom,
    (floor - world.y) / zoom,
  );
}

function throat(planet: Container) {
  const angle = planet.rotation;
  const size = planet.scale.x;
  return {
    x: planet.x - size * (0.086 * Math.cos(angle) + 0.2 * Math.sin(angle)),
    y: planet.y + size * (0.2 * Math.cos(angle) - 0.086 * Math.sin(angle)),
  };
}

// Draw one end of the mushroom into a point first. The trailing end
// gets one lash sideways on the way in. The 9x10 mesh gets its original
// billow back from the blast pose before each sample, even on rewind.
function pull(
  cloud: MeshSimple,
  columns: number,
  u: number,
  up: boolean,
  x: number,
  y: number,
) {
  const v = cloud.vertices;
  const rows = v.length / (2 * columns);
  // A wide shot needs the stem to travel sideways before the cap
  // folds in, or it crosses the driver as a long stripe.
  const reach = smoothStep(48, 400, Math.abs(x));
  for (let j = 0; j < rows; j++) {
    const t = j / (rows - 1);
    const delay = (up ? t : 1 - t) * 0.32;
    const scoop = smoothStep(delay, delay + 0.68, u);
    const swing = scoop * (1 + reach * 0.76 * (1 - scoop));
    const whip = 32 * Math.sin(4.2 * t + u * 5.3) * scoop * (1 - scoop) * 4;
    const narrow = (1 - scoop) * (1 - scoop * 0.22);
    for (let col = 0; col < columns; col++) {
      const i = 2 * (j * columns + col);
      v[i] = (v[i] ?? 0) * narrow + x * swing + whip;
      v[i + 1] = (v[i + 1] ?? 0) * (1 - scoop) + y * scoop;
    }
  }
}

/** On mailed blasts the next guest eats the scenery. If Saturn isn't
 * booked, the rubber duck handles all the radioactive waste itself. */
export function serveFallout(
  r: Picture,
  blast: Container,
  duck: Container,
  cloud: MeshSimple,
  columns: number,
  pose: Pose,
  planet?: Container,
) {
  const u = gulpCloud(pose.at);
  const gulp =
    pose.still || planet
      ? 0
      : smoothStep(0.37, 0.95, u) *
        smoothStep(1.16, 0.83, pose.at - ESCALATION_AT);
  perch(duck, r, gulp);
  if (u === 1) {
    blast.visible = false;
    return;
  }
  if (!u) return;
  if (pose.still) {
    blast.alpha *= 1 - smoothStep(0.22, 0.83, u);
    return;
  }
  const world = r.world;
  const spot = planet && throat(planet);
  const x = spot
    ? (spot.x - world.x) / world.scale.x
    : duck.x + 159 * duck.scale.x;
  const y = spot
    ? (spot.y - world.y) / world.scale.y
    : duck.y + (pose.duckY - 22) * duck.scale.y;
  pull(
    cloud,
    columns,
    u,
    !!planet,
    (x - blast.x) / blast.scale.x,
    (y - blast.y) / blast.scale.y - cloud.y,
  );
}
