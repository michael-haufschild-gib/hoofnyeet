// A small overdub session for mobile speakers. Read at 22050 Hz after
// warming the original effects, then print the close microphone with them.
// Pitch sweeps integrate frequency in time so they do not click on slides.
const tau = 2 * Math.PI;

function tap(t, hz, drop = 0, decay = 0.058) {
  if (t < 0) return 0;
  const phase = tau * (hz * t + drop * 0.026 * (1 - Math.exp(-t / 0.026)));
  const volume = (1 - Math.exp(-t / 0.003)) * Math.exp(-t / decay);
  return (
    volume *
    (Math.sin(phase) +
      0.24 * Math.sin(2.01 * phase) +
      0.18 * Math.sin(3.07 * phase))
  );
}

function swell(t, hz, drift, duration, amount = 0) {
  if (t <= 0 || t >= duration) return 0;
  const u = t / duration;
  const phase = tau * t * (hz + drift * u * 0.5) + amount * Math.sin(t * 54);
  const reed =
    Math.sin(phase) - 0.21 * Math.sin(phase * 3) + 0.09 * Math.sin(phase * 5);
  return Math.sin(Math.PI * u) ** 0.66 * reed;
}

function doubleBell(t) {
  return (
    tap(t, 494, 18, 0.084) +
    0.84 * tap(t - 0.077, 740, 36, 0.104) +
    0.41 * tap(t - 0.088, 986, 12, 0.18)
  );
}

function click(t) {
  const bell = tap(t, 697, -22, 0.088) + 0.33 * tap(t, 1140, -9, 0.052);
  return 0.67 * bell + 0.58 * tap(t - 0.014, 352, 82, 0.119);
}

function latch(t) {
  const bolt =
    0.52 * tap(t, 272, 186, 0.024) + 0.39 * tap(t - 0.011, 520, -63, 0.015);
  return (
    bolt +
    0.49 * tap(t - 0.115, 148, 45, 0.048) +
    0.18 * swell(t - 0.047, 348, 310, 0.072, 3)
  );
}

function spine(t) {
  return (
    0.44 * tap(t, 202, -27, 0.031) +
    0.44 * tap(t - 0.057, 336, 174, 0.023) +
    0.12 * swell(t - 0.04, 375, -250, 0.107, 1)
  );
}

function ratchet(t) {
  const pitch = 86 + 60 * t;
  return (
    0.54 * tap(t % 0.102, pitch, 98, 0.034) +
    0.39 * swell(t, 117, 124, 1.68, 1.24)
  );
}

function march(t) {
  // Four bassoons marching. The fifth one has taken the bus.
  const index = Math.floor(t / 0.368);
  const start = index * 0.368;
  const horn = [131, 196, 165, 147, 98][index] ?? 0;
  if (!horn) return 0;
  return (
    0.8 * swell(t - start, horn, -11, index === 4 ? 0.32 : 0.164, 0.31) +
    0.49 * tap(t - start, horn, 54)
  );
}

function current(t) {
  return (
    0.34 * swell(t, 166, 384, 0.32, 4) +
    0.56 * swell(t - 0.25, 306, -171, 0.61, 3.7) +
    tap(t - 0.795, 115, 48)
  );
}

function pummel(t) {
  return (
    tap(t - 0.017, 107, 181, 0.095) +
    0.65 * tap(t - 0.084, 153, -52, 0.068) +
    0.23 * swell(t - 0.08, 190, -65, 0.22)
  );
}

function timber(t) {
  return (
    0.7 * tap(t - 0.024, 188, 140) +
    0.47 * tap(t - 0.076, 313, -22) +
    0.25 * tap(t - 0.289, 276, 35)
  );
}

function belch(t) {
  return (
    0.54 * swell(t, 155, 144, 0.34, 2) +
    0.9 * swell(t - 0.31, 420, -280, 0.54, 1.8)
  );
}

function detonate(t) {
  return (
    tap(t, 87, 182, 0.29) +
    0.68 * tap(t - 0.043, 109, 6, 0.174) +
    0.41 * swell(t - 0.082, 217, -116, 0.81, 3.3) +
    0.26 * tap(t - 0.14, 259, 174, 0.117)
  );
}

function honk(t) {
  return (
    0.84 * swell(t, 357, -56, 0.14, 0.52) +
    swell(t - 0.119, 257, -46, 0.265, 0.54)
  );
}

// [pitch multiplier, cutoff Hz, source level, added part, target RMS dB]
// A softer tenor and two low ghostly contraltos for the crash show.
// The modulated second voice makes the last note rattle like a window.
export const singers = {
  barbershop: [1, 3750, 0.57, () => 0, -19],
  shave: [0.96, 3450, 0.61, () => 0, -20],
  contralto: [
    0.89,
    2700,
    0.47,
    (t) => 0.033 * swell(t, 176, -38, 1.47, 1.22),
    -22,
  ],
  wobble: [0.78, 2900, 0.59, (t) => 0.035 * swell(t, 192, 23, 1.34, 0.91), -22],
};

export const chairs = {
  lovelight: [1, 3400, 0.59, () => 0, -21],
  ...singers,
  ring: [0.67, 3300, 0.37, doubleBell, -21],
  coin: [0.62, 3520, 0.28, click, -23],
  equip: [0.64, 3180, 0.63, latch, -25],
  'bone-pop': [0.76, 3670, 0.76, spine, -26],
  glassbreak: [0.83, 3150, 0.81, (t) => timber(t) * 0.42, -26],
  'organ-windup': [0.66, 3820, 0.45, ratchet, -25],
  piano: [
    0.962,
    3780,
    1,
    (t) => 0.28 * tap(t, 110, 34, 0.21) + 0.19 * tap(t - 0.97, 117, 29),
    -25,
  ],
  baler: [
    0.84,
    3450,
    0.82,
    (t) =>
      0.18 * tap(t - 0.051, 113, 22, 0.087) +
      0.44 * tap(t - 0.478, 132, 5, 0.114) +
      0.22 * tap(t - 0.92, 107, 127),
    -26,
  ],
  'sausage-march': [0.84, 3220, 0.44, march, -23],
  'retina-zap': [0.775, 3300, 0.46, current, -23],
  'ufo-sneeze': [0.88, 3150, 0.53, belch, -23],
  kick: [1, 5300, 0.73, pummel, -22],
  explosion: [1, 5350, 0.74, detonate, -22],
  honk: [0.716, 3480, 0.51, honk, -22],
  laugh: [0.718, 3680, 1, () => 0, -23],
  stamp: [0.86, 3850, 0.88, (t) => 0.38 * tap(t, 127, 163, 0.048), -25],
};

export const squash =
  'highpass=f=65,equalizer=f=242:t=q:w=1.4:g=2,lowpass=f=4800,afade=t=in:st=0:d=0.009,afade=t=out:st=1.042:d=0.077,volume=-8.5dB';
