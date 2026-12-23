// Keep the nine original cells at fixed offsets so an old cached page
// still works. Add the print, gestures and impact in independent rows.
const side = 168;
const strip = { left: 4, top: 508, width: 496, height: 120 };
const square = (x: number, y: number) => ({
  left: x * side,
  top: y,
  width: side,
  height: side,
});
const grid = Array.from({ length: 9 }, (_, i) =>
  square(i % 3, Math.floor(i / 3) * side),
);
const stamped = [...grid, strip];
const extended = [...stamped, square(0, 632), square(1, 632), square(2, 632)];

const complete = [...extended, { left: 4, top: 804, width: 496, height: 160 }];

/** Identical physical cuts for the runtime and the Spine project export. */
export function woundCells(height = 968) {
  const cells = height < 632 ? grid : height < 800 ? stamped : extended;
  return Object.fromEntries((height >= 968 ? complete : cells).entries());
}
