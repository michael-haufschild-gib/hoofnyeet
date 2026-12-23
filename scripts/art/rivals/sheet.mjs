// Two columns of three, beside each venue's souvenir on the same page.
// Source pivots use the entire 288px square, including its clear margin.
import sharp from 'sharp';

export async function castCells(world) {
  const sheet = sharp('assets/source-art/fury/' + world + '.webp');
  const rows = [];
  for (let i = 0; i < 6; i++) {
    const input = await sheet
      .clone()
      .extract({
        left: (i % 3) * 288,
        top: Math.floor(i / 3) * 288,
        width: 288,
        height: 288,
      })
      .resize(128, 128)
      // Trim the small alpha lobes Lanczos leaves in the empty margin.
      .extract({ left: 2, top: 2, width: 124, height: 124 })
      .png()
      .toBuffer();
    rows.push({
      input,
      left: 258 + (i % 2) * 128,
      top: 2 + Math.floor(i / 2) * 128,
    });
  }
  return rows;
}
