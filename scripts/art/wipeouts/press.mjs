// The first contact and second heel press share the same hard floor as
// the original mesh. Between those contacts each injury fights the shoe.
// Muzzle marks are [ms, x, lift, horizontal scale, vertical scale, degrees].
// The cap follows the muzzle. The tongue joint also holds the far eye,
// sausage, squeaker or party blower depending on this performance.
export function coda(muzzle, cap, tip) {
  const face = [
    [0, 0, 0, 1, 0.58],
    [48, 4, -2, 1.04, 0.46],
    ...muzzle,
    [841, 3, -2, 1.035, 0.47],
    [925, -2, 1, 0.97, 0.95],
    [1036, 0, 0, 1, 0.85],
  ];
  const crown = [
    [0, 0, -5, 0],
    ...cap,
    [846, 0, -6, 0],
    [924, 0, 4, -3],
    [1047, 0, 0, 0],
  ];
  const end = [[0, 9], ...tip, [835, 14, 0.78], [951, -8, 1.04], [1060, 0, 1]];
  return {
    muzzle: {
      translate: face.map(([t, x, y]) => ({ time: t / 1000, x, y })),
      scale: face.map(([t, , , x, y]) => ({ time: t / 1000, x, y })),
      rotate: face.map(([t, , , , , value = 0]) => ({ time: t / 1000, value })),
    },
    cap: {
      translate: crown.map(([t, x, y]) => ({ time: t / 1000, x, y })),
      rotate: crown.map(([t, , , value]) => ({ time: t / 1000, value })),
    },
    tongue: {
      rotate: end.map(([t, value]) => ({ time: t / 1000, value })),
      scale: end.map(([t, , x = 1, y = 1]) => ({ time: t / 1000, x, y })),
    },
  };
}
