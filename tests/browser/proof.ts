import type { TestInfo } from '@playwright/test';
import type { Page } from './fixtures';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

/** Like page.screenshot, image and video probes must work on a clean checkout. */
export async function writeProof(path: string, data: Buffer) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
}

// Codec lists can contain commas before the base64 separator.
export function mediaPayload(url: string) {
  const comma = url.lastIndexOf(',');
  if (comma < 0 || !url.slice(0, comma).endsWith(';base64'))
    throw new Error('Missing media payload');
  return Buffer.from(url.slice(comma + 1), 'base64');
}

declare global {
  interface Window {
    __attachFrame: (id: string, url: string) => Promise<void>;
    __freezeFrame: () => () => boolean;
  }
}

/**
 * WebKit may give us full PNGs for a WebP request. Send each still on its
 * own so a long series never builds one giant Playwright protocol message.
 * Compare uncompressed pixels in the page, before any lossy encoding.
 */
export async function streamFrames(page: Page, info: TestInfo, series: string) {
  await page.exposeFunction('__attachFrame', (id: string, url: string) =>
    info.attach(`${info.project.name}-${series}-${id}`, {
      body: mediaPayload(url),
      contentType: url.slice(5, url.indexOf(';')),
    }),
  );
  await page.evaluate(() => {
    const renderer = window.__hoof.renderer.app.renderer;
    if (!('gl' in renderer)) throw new Error('No WebGL driver');
    const gl = renderer.gl;
    const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
    const first = new Uint8Array(w * h * 4);
    const next = new Uint8Array(first.length);
    const sample = (pixels: Uint8Array) => {
      if (
        !w ||
        !h ||
        w !== gl.drawingBufferWidth ||
        h !== gl.drawingBufferHeight
      )
        throw new Error('Drawing buffer changed during a frozen shot');
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      if (gl.getError() !== gl.NO_ERROR)
        throw new Error('Frame readback failed');
    };
    window.__freezeFrame = () => {
      sample(first);
      return () => {
        sample(next);
        for (let i = 0; i < first.length; i++)
          if (first[i] !== next[i]) return false;
        return true;
      };
    };
  });
}
