// Late bounces and bursts pay off different halves of the injury.
// The prop stays local to the tumbling head. Each line is a contact pose
// in milliseconds, x, y, width, clockwise angle, height, tip deflection.
import { keys } from '../special/skeleton.mjs';
import { strays } from './strays.mjs';

const reflexes = {
  // Clamp the concertina shut and catch the teeth, or play castanets.
  squeeze: [
    [
      [0, 38, 7, 1],
      [67, 53, 8, 67, -12, 49, 7],
      [147, 94, -9, 68, 12, 83, -14],
      [211, 77, 8, 71, -16, 44, 13],
      [289, 70, 3, 66, 8, 82, -17],
      [347, 51, 6, 82, -8, 29, 10],
      [451, 41, 9, 13, 5, 63],
      [490, 30, 8, 1],
    ],
    [
      [0, 26, 9, 1],
      [112, 50, 9, 35, 17, 64],
      [165, 90, 19, 83, -8, 49, -11],
      [241, 97, 17, 69, 16, 81, 17],
      [291, 89, 12, 84, -19, 35, -17],
      [369, 92, 4, 62, 15, 80, 6],
      [416, 85, -5, 84, -17, 39, 18],
      [533, 78, -48, 61, -219, 47, -14],
      [614, 42, -88, 1, -391],
    ],
  ],
  // Ram the sucker home, pull the eye into a straw, then come unstuck.
  peeper: [
    [
      [0, 102, -61, 1],
      [48, 81, -38, 79, 0, 107, 6],
      [107, 47, -18, 73, 13, 62, -21],
      [202, 53, -15, 87, 38, 73, 23],
      [314, 57, -27, 89, 10, 82, -8],
      [384, 89, -48, 71, 6, 104, 8],
      [485, 97, -60, 57, 102],
      [599, 111, -75, 1, 331],
    ],
    [
      [0, 49, -14, 1],
      [118, 44, -6, 84, 57, 62, 17],
      [202, 81, 4, 95, 31, 74, -22],
      [312, 85, -5, 88, 53, 69, 13],
      [388, 106, -2, 88, 34, 78, -17],
      [424, 84, 14, 77, 76, 72, 21],
      [521, 59, 46, 75, 249, 65, 18],
      [642, 30, 105, 1, 437],
    ],
  ],
  // The driver gets tossed back by the airbag, or abandons ship.
  pilot: [
    [
      [0, 17, 11, 1],
      [92, 20, 9, 37, -17, 32],
      [159, 30, -15, 59, 34, 64, -20],
      [239, 44, -60, 61, 71, 74, -8],
      [330, 48, -76, 60, 33, 67, 16],
      [414, 29, -32, 48, 8, 84, 17],
      [468, 23, 10, 55, -9, 27],
      [523, 17, 17, 1],
    ],
    [
      [0, 29, 9, 1],
      [95, 29, 3, 59, -15, 34],
      [142, 35, -28, 57, 14, 92, -21],
      [224, 37, -88, 70, -11, 91, 12],
      [326, 10, -112, 77, -33, 69, 16],
      [450, -37, -95, 79, -69, 87, 21],
      [552, -81, -32, 71, -196, 73, -12],
      [652, -97, 38, 1, -293],
    ],
  ],
  // A wet balloon dog rolls over, then begs for its own tail back.
  tongue: [
    [
      [0, 28, 20, 1],
      [86, 46, 18, 68, -17, 48, 14],
      [169, 80, -28, 81, -93, 72, -9],
      [266, 65, -51, 84, -214, 73, 17],
      [366, 49, -45, 65, -316, 82, -19],
      [455, 68, 10, 89, -357, 49, 13],
      [598, 48, 23, 1, -371],
    ],
    [
      [0, 28, 26, 1],
      [84, 50, 29, 55, 18, 19],
      [191, 85, 39, 97, 14, 63, -23],
      [279, 79, 17, 77, -6, 99, 17],
      [338, 95, 37, 82, 7, 66, -9],
      [428, 82, 10, 71, -17, 98, 16],
      [499, 62, 36, 88, 23, 48, -14],
      [603, 29, 23, 1, 54],
    ],
  ],
  // The sausage sprints over the brow or doubles back into lunch.
  links: [
    [
      [0, 33, 18, 1],
      [65, 59, 26, 70, 23, 53, -22],
      [133, 78, -24, 63, -34, 80, 12],
      [208, 44, -63, 79, -17, 68, -25],
      [293, 27, -77, 71, 16, 79, 16],
      [354, -10, -62, 86, -13, 55, -8],
      [464, -48, -99, 66, 18, 80, 18],
      [555, -97, -67, 1, -7],
    ],
    [
      [0, 43, 25, 1],
      [121, 68, 17, 59, -21, 42],
      [192, 96, 0, 73, 4, 81, 27],
      [258, 107, 12, 82, 37, 65, -27],
      [342, 99, 38, 83, -16, 63, 14],
      [419, 80, 29, 72, -48, 81, -12],
      [511, 56, 6, 67, -115, 56, 13],
      [643, 37, 11, 1, -197],
    ],
  ],
  // Evict the brain. The suitcase drags it back in, or it finds a cab.
  escape: [
    [
      [0, 7, -16, 1],
      [87, 6, -43, 77, 13, 48],
      [139, -2, -79, 69, -27, 81, 13],
      [204, 10, -74, 81, 8, 59, -12],
      [301, 29, -94, 71, 18, 76, 17],
      [396, 20, -44, 62, 69, 84, -22],
      [474, 14, -38, 83, 157, 23],
      [539, 5, -18, 1, 173],
    ],
    [
      [0, 10, -16, 1],
      [84, 12, -38, 58, 29, 36],
      [167, 24, -88, 68, 18, 85, -9],
      [248, 51, -58, 80, -13, 58, 17],
      [326, 69, -67, 74, 14, 79, -17],
      [385, 78, -49, 80, -8, 64, 16],
      [470, 98, -36, 69, 17, 79, -13],
      [545, 107, -16, 78, 19, 55, 21],
      [654, 128, 31, 1, 65],
    ],
  ],
};

const slot = (...values) => ({
  attachment: values.map(([ms, name]) => ({ time: ms / 1000, name })),
});

// Match each follow-through to the silhouette's weight. The brow
// and jaw trade the impulse as the weight shifts between them.
function recoil(curve, side) {
  const [m, angle, heave, press, shake] = curve;
  const n = side === 0 ? 1 : -1;
  const peak = m + side * 38;
  const hold = peak + (side === 0 ? 64 : 117);
  const [face] = keys(
    [
      [0, 0, 0, 128],
      [38, 0, heave * n, 128 + press * n, -angle * n, 128 - press * n],
      [
        peak,
        0,
        -heave * n,
        128 - press * n * 0.68,
        angle * n,
        128 + press * n * 0.75,
      ],
      [hold, 0, 2, 128 + shake * n, -angle * 0.35 * n, 128 - shake * n],
      [
        hold + 132,
        0,
        -2,
        128 - shake * n * 0.42,
        angle * 0.25 * n,
        128 + shake * n * 0.52,
      ],
      [580, 0, 0, 128],
    ],
    0,
  );
  const [forelock] = keys(
    [
      [0, 0, 0, 128],
      [60, 0, -heave, 128, angle * -1.27],
      [peak + 56, 0, heave, 128, angle * 0.87],
      [hold + 104, 0, -heave * 0.53, 128, -angle * 0.44],
      [552, 0, 0, 128],
    ],
    0,
  );
  const [chin] = keys(
    [
      [0, 0, 0, 128],
      [peak - 32, 0, n * shake, 128, angle * 0.84],
      [peak + 59, 0, shake, 128, -angle * n],
      [hold + 106, 0, -shake * 0.43, 128, angle * 0.49],
      [577, 0, 0, 128],
    ],
    0,
  );
  return { face, forelock, chin };
}

const force = {
  squeeze: [116, -8, 5, 38, 13],
  peeper: [107, 14, 8, 24, 18],
  pilot: [139, -13, 6, 19, 16],
  tongue: [154, 18, 9, 21, 12],
  links: [114, -14, 6, 28, 10],
  escape: [123, 8, 9, 23, 16],
  allergy: [149, -12, 7, 33, 12],
  roast: [128, 9, 6, 28, 17],
  dice: [103, 19, 10, 17, 11],
  bloom: [161, -17, 8, 19, 17],
  twins: [109, 13, 3, 22, 18],
  pinata: [145, -16, 6, 33, 15],
  chomper: [99, 11, 11, 35, 20],
  burger: [129, -9, 9, 32, 18],
  ghost: [186, 15, 9, 23, 18],
};

/** The setup and recovery are authored in the same unit as a physical
 * press. Unrelated game and effect clocks never drive these bones. */
export function retorts(id) {
  const moves = reflexes[id] ?? strays[id];
  return Object.fromEntries(
    ['recoil', 'belch'].map((action, i) => {
      const path = moves[i];
      const [prop, tip] = keys(path, 0);
      const end = path.at(-1)[0];
      const hit = force[id][0];
      const face =
        i === 0
          ? slot(
              [0, 'grit'],
              [hit - 63, 'crunch'],
              [end - 93, 'scream'],
              [end, 'stare'],
            )
          : slot(
              [0, 'crunch'],
              [hit - 30, 'retch'],
              [end - 67, 'grit'],
              [end, 'stare'],
            );
      return [
        action,
        {
          bones: { ...recoil(force[id], i), prop, tip },
          slots: { face, prop: slot([0, 'answer'], [end, null]) },
        },
      ];
    }),
  );
}
