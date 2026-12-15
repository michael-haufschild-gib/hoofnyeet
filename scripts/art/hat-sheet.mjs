import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const source = 'assets/source-art/arcade/mastery-hats.png';
const manifestPath = 'public/art/costumes/manifest.json';
const helmets = ['parasite', 'aquarium', 'choir', 'godhead'];
const transparent = { r: 0, g: 0, b: 0, alpha: 0 };

async function master(index, masterPath) {
  const left = index % 2 === 0 ? 0 : 600;
  const top = index < 2 ? 0 : 615;
  const width = left === 0 ? 600 : 1254 - left;
  const height = top === 0 ? 615 : 1254 - top;
  const square = await sharp(source)
    .extract({ left, top, width, height })
    .linear([1, 1, 1, 1.44], [0, 0, 0, -56])
    .png()
    .toBuffer();
  const art = await sharp(square)
    .trim({ background: transparent, threshold: 12 })
    .png()
    .toBuffer();
  await sharp(art)
    .extend({
      top: 17,
      bottom: 17,
      left: 17,
      right: 17,
      background: transparent,
    })
    .webp({ lossless: true, effort: 5 })
    .toFile(masterPath);
}

async function accessory(index, key, prompt) {
  const id = 'hat-' + key;
  const masterPath = 'assets/source-art/masters/costumes/' + id + '.webp';
  await master(index, masterPath);
  const path = '/art/costumes/' + id + '.webp';
  const { width, height, size } = await sharp(masterPath)
    .resize({ width: 256, height: 256, fit: 'inside' })
    .webp({ quality: 86, alphaQuality: 100, effort: 6, smartSubsample: true })
    .toFile('public' + path);
  const bytes = await sharp('public' + path)
    .extractChannel(3)
    .raw()
    .toBuffer();
  const opaqueRatio = bytes.filter((a) => a > 127).length / bytes.length;
  if (opaqueRatio < 0.33 || opaqueRatio > 0.93)
    throw Error('Poor coverage: ' + key);
  for (let n = 0; n < width; n++) {
    if (bytes[n] || bytes[bytes.length - 1 - n]) throw Error('Clipped: ' + key);
  }
  for (let n = 0; n < bytes.length; n += width) {
    if (bytes[n] || bytes[n + width - 1]) throw Error('Bleed: ' + key);
  }
  return {
    id,
    source,
    prompt,
    originalPath: source,
    masterPath,
    path,
    width,
    height,
    bytes: size,
    alpha: true,
    opaqueRatio,
    verified: true,
  };
}

/** Recover every reward sprite from its authored panel, retaining the
 * uncompressed master and the small version the game loads on demand. */
export async function hatSheet() {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const { prompts } = JSON.parse(
    await readFile('assets/source-art/arcade/prompts.json', 'utf8'),
  );
  for (const [i, hat] of helmets.entries()) {
    const entry = await accessory(i, hat, prompts['mastery-hats']);
    manifest.assets = manifest.assets.filter((a) => a.id !== entry.id);
    manifest.assets.push(entry);
  }
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}
