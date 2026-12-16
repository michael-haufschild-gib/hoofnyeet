import { COMPANY } from '../lib/game/catalogue/encores/company.ts';

const sheets = new Set(
  Object.keys(COMPANY).map((name) => '/arcade/' + name + '.webp'),
);

/** Include worker fetches. Chromium can return an empty response body for a
 * decoded worker image even when the static server sent a complete file.
 * Vite preview serves the original uncompressed files with Content-Length.
 */
async function assetInfo(response) {
  const path = new URL(response.url()).pathname;
  const type = response.request().resourceType();
  const declared = Number(response.headers()['content-length']);
  const bytes = declared || (await response.body()).byteLength;
  if (!bytes) throw new Error('No size for ' + path);
  return { path, type, bytes };
}

/** Snapshot the total across every request initiated since this page opened. */
export function trackPreviewAssets(page, failures) {
  const pending = [];
  const remaining = new Set(sheets);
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
    // The title's networkidle event cannot tell us when the second and
    // subsequent waves of full-resolution sheets have finished.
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
      bytes: assets.reduce((n, asset) => n + asset.bytes, 0),
    };
  };
}
