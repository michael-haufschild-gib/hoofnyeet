import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

/** Like page.screenshot, image and video probes must work on a clean checkout. */
export async function writeProof(path: string, data: Buffer) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
}
