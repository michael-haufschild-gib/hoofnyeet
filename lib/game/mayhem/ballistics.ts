/** Where loose things come down and how much of the fall they give back. */
export interface Ground {
  gravity: number;
  floor: number;
  spring: number;
}

/** Height of something thrown `t` seconds ago, bounces included. Down is
 * positive, as on the track. */
export function falling(
  t: number,
  y: number,
  vy: number,
  { gravity, floor, spring }: Ground,
) {
  for (let hop = 0; hop < 5; hop++) {
    const room = Math.max(0, floor - y);
    const land = (-vy + Math.sqrt(vy * vy + 2 * gravity * room)) / gravity;
    if (t <= land) return y + vy * t + 0.5 * gravity * t * t;
    t -= land;
    vy = -(vy + gravity * land) * spring;
    y = floor;
  }
  return floor;
}

/** Distance covered by something that loses its speed to drag. */
export function coasting(t: number, speed: number, drag: number) {
  return (speed * (1 - Math.exp(-drag * t))) / drag;
}
