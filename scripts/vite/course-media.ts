import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { COMPANY } from '../../lib/game/catalogue/encores/company';
import type { Plugin } from 'vite';

/** Independent revisions allow an unchanged atlas or sample to stay cached
 * when a different drawing or recording changes in the next release. */
export function courseMedia(): Record<string, string> {
  const audio = readdirSync(new URL('../../public/audio/', import.meta.url))
    .filter((file) => file.endsWith('.mp3'))
    .map((file) => '/audio/' + file);
  const sheets = readdirSync(new URL('../../lib/game/art/', import.meta.url))
    .filter(
      (file) => file.endsWith('-frames.json') && file !== 'prop-frames.json',
    )
    .map((file) => '/arcade/' + file.replace('-frames.json', '.webp'));
  // Grid sheets have their cell geometry in code.
  const company = new Set(Object.keys(COMPANY).map((sheet) => sheet + '.webp'));
  const guests = readdirSync(new URL('../../public/arcade/', import.meta.url))
    .filter(
      (file) =>
        company.has(file) ||
        /^(?:(?:kit|grudge|lodger)-.+|tour-rails|understudies|broadside|faces)\.webp$/.test(
          file,
        ),
    )
    .map((file) => '/arcade/' + file);
  return Object.fromEntries(
    [...audio, ...sheets, ...guests].map((path) => {
      const body = readFileSync(
        new URL('../../public' + path, import.meta.url),
      );
      const version = createHash('sha256')
        .update(body)
        .digest('hex')
        .slice(0, 12);
      return [path, path + '?v=' + version];
    }),
  );
}

/** Vite rewrites public CSS references here. The renderer and mixer construct
 * their URLs at runtime, so give them the same table for matching requests. */
export function versionCourseMedia(): Plugin {
  return {
    name: 'version-course-media',
    apply: 'build',
    config() {
      const urls = courseMedia();
      return {
        define: { __HOOF_COURSE_MEDIA__: JSON.stringify(urls) },
        experimental: {
          renderBuiltUrl(file, { type }) {
            return type === 'public' ? urls['/' + file] : undefined;
          },
        },
      };
    },
  };
}
