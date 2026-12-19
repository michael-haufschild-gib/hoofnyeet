import sharp from 'sharp';

// These masters have a painted blue field near (0, 14, 252). Use
// excess blue so the teal helmet stays opaque. Unmix the edge ink before
// the first resize or it picks up a blue halo on light backgrounds.
/** Recover alpha and unmix the matte before trimming and packing. */
export async function unkeyBlue(cell, turquoise = false) {
  const { data, info } = await cell
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const blue = data[i + 2] - Math.max(data[i], data[i + 1]);
    if (blue <= 14) continue;
    // The clock bird has saturated blue-green feathers inside the
    // black outline. They have more green than the blue field can supply.
    if (turquoise && data[i + 1] > data[i] + 34) continue;
    const mix = Math.min(1, (blue - 14) / 216);
    const alpha = 1 - mix;
    data[i + 3] = Math.round(255 * alpha);
    if (!alpha) continue;
    data[i] = Math.min(255, data[i] / alpha);
    data[i + 1] = Math.max(0, Math.min(255, (data[i + 1] - 14 * mix) / alpha));
    data[i + 2] = Math.max(0, Math.min(255, (data[i + 2] - 252 * mix) / alpha));
  }
  return sharp(data, { raw: info });
}
