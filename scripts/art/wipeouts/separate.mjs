// No disjointing the live model until Rapier lets the joints go.
// Times after separation of ribs, near fore, far fore and both hind hooves.
// Then the stretch of the first snap, the twist and the time to recoil.
// In particular the pinata tears open at once, the grill goes up one
// limb at a time, and the allergic swelling travels up from just one hoof.
import { keys } from '../special/skeleton.mjs';
const turns = {
  squeeze: [[86, 123, 204, 48, 292], 1.54, 0.5, 12, 125],
  peeper: [[170, 304, 351, 256, 189], 1.28, 1.32, -11, 150],
  pilot: [[69, 112, 177, 217, 257], 0.53, 1.43, 36, 114],
  tongue: [[102, 56, 147, 214, 330], 1.44, 0.78, -46, 132],
  links: [[231, 44, 180, 353, 492], 0.62, 1.55, 17, 179],
  escape: [[64, 292, 177, 143, 224], 0.84, 1.41, -34, 96],
  allergy: [[392, 37, 103, 188, 260], 1.41, 1.25, 9, 156],
  roast: [[478, 372, 295, 160, 55], 0.81, 0.78, 21, 118],
  dice: [[163, 68, 248, 263, 70], 1.12, 0.86, 84, 140],
  bloom: [[86, 221, 361, 312, 461], 0.79, 1.42, -12, 182],
  twins: [[212, 96, 351, 89, 341], 1.43, 1.04, 29, 152],
  pinata: [[33, 40, 48, 49, 42], 1.36, 1.16, -28, 118],
  chomper: [[118, 87, 236, 271, 55], 0.69, 0.57, 23, 93],
  burger: [[239, 117, 362, 479, 58], 1.31, 0.45, -7, 175],
  ghost: [[48, 194, 272, 375, 483], 0.5, 1.19, -31, 221],
};
export const legs = ['limb', 'knee', 'hock', 'heel'];
export const extras = legs
  .slice(1)
  .map((name, i) => ({ name, parent: 'root', x: -51 - i * 34, y: -122 }));
export function separate(id) {
  const [delay, sx, sy, turn, rest] = turns[id];
  const slots = {},
    bones = {};
  for (const [i, name] of ['ribs', ...legs].entries()) {
    const t = delay[i],
      dir = i % 2 ? -1 : 1;
    const w = 128 * (i % 2 ? sy : sx);
    const h = 128 * (i % 2 ? sx : sy);
    const bend = turn * dir;
    slots[name] = {
      attachment: [
        { time: 0, name: 'coat' },
        { time: t / 1000, name },
      ],
    };
    const [track] = keys(
      [
        [Math.max(0, t - 104), 0, 0, 128, 0],
        [
          t - 16,
          0,
          2,
          128 + (128 - w) * 0.44,
          -bend * 0.21,
          128 + (128 - h) * 0.44,
        ],
        [t + 18, 0, -4 * dir, w, bend, h],
        [
          t + rest,
          0,
          3 * dir,
          128 + (128 - w) * 0.65,
          -bend * 0.47,
          128 + (128 - h) * 0.65,
        ],
        [
          t + 1.7 * rest,
          0,
          -2,
          128 + (w - 128) * 0.26,
          bend * 0.24,
          128 + (h - 128) * 0.26,
        ],
        [
          t + 2.6 * rest,
          0,
          1,
          128 + (128 - w) * 0.13,
          -bend * 0.1,
          128 + (128 - h) * 0.13,
        ],
        [t + 3.3 * rest, 0, 0, 128, 0],
      ],
      0,
    );
    bones[name] = track;
  }
  return { bones, slots };
}
