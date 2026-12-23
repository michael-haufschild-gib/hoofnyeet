import {
  COMPANY,
  LAUNCH_SHEETS,
} from '../lib/game/catalogue/encores/company.ts';

const sheetPath = (name) => '/arcade/' + name + '.webp';
const sheets = new Set(Object.keys(COMPANY).map(sheetPath));

/** Include worker fetches. Chromium can return an empty response body for a
 * decoded worker image even when the static server sent a complete file.
 * Count encoded response bodies separately from decoded resources, so
 * a server adding Brotli does not mask an increase in code or art size.
 */
async function assetInfo(response) {
  const path = new URL(response.url()).pathname;
  const type = response.request().resourceType();
  const headers = response.headers();
  const declared = Number(headers['content-length']);
  const encoding = headers['content-encoding'];
  const bytes =
    !encoding && declared ? declared : (await response.body()).byteLength;
  const transferred =
    declared || (await response.request().sizes()).responseBodySize;
  if (!(bytes > 0 && transferred > 0)) throw new Error('No size for ' + path);
  return { path, type, bytes, transferred, encoding };
}

/** Snapshot the total across every request initiated since this page opened. */
export function trackPreviewAssets(page, failures) {
  const pending = [];
  const remaining = new Set(LAUNCH_SHEETS.map(sheetPath));
  const { promise: printed, resolve } = Promise.withResolvers();
  page.context().on('requestfinished', (request) => {
    if (remaining.delete(new URL(request.url()).pathname) && !remaining.size)
      resolve();
  });
  page.context().on('response', (response) => {
    if (response.status() >= 400) {
      failures.push(`${response.status()} ${response.url()}`);
      return;
    }
    pending.push(
      assetInfo(response).catch((error) => {
        failures.push(String(error));
        return null;
      }),
    );
  });
  return async ({ refined = false } = {}) => {
    // Wait for all three guaranteed grids. Later sheets depend on what
    // enters the frame. Count them as they arrive through the whole run.
    if (refined) {
      let timer;
      try {
        const overdue = new Promise((_, reject) => {
          timer = setTimeout(
            () =>
              reject(new Error('Did not finish ' + [...remaining].join(', '))),
            20000,
          );
        });
        await Promise.race([printed, overdue]);
      } finally {
        clearTimeout(timer);
      }
    }
    const assets = (await Promise.all(pending)).filter(Boolean);
    return {
      assets,
      fullSheets: assets.filter((asset) => sheets.has(asset.path)).length,
      requests: assets.length,
      transferred: assets.reduce((n, asset) => n + asset.transferred, 0),
      bytes: assets.reduce((n, asset) => n + asset.bytes, 0),
    };
  };
}

/** Repeat the same course draw between two measurements without adding
 * any test API to the production game. Omit HOOF_SEED for ordinary rolls. */
export function seedPreview(page) {
  if (!process.env.HOOF_SEED) return;
  return page.addInitScript((seed) => {
    Math.random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }, Number(process.env.HOOF_SEED));
}
