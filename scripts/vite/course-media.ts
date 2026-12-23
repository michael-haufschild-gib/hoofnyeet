import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { COMPANY } from '../../lib/game/catalogue/encores/company';
import { hasSlimPrint } from '../../lib/game/data/slim-prints';
import { looseSpritePaths } from '../../lib/game/data/sprite-list';
import type { Plugin } from 'vite';
import { soundBanks, stuntBanks, injuryBanks } from './sound-banks';
import { songPrint, type SongPrint } from './song-prints';

/** Independent revisions allow an unchanged atlas or sample to stay cached
 * when a different drawing or recording changes in the next release. */
export function courseMedia() {
  const prints = new Map<string, SongPrint>();
  const tracks = new Map<string, Buffer>();
  const audio = readdirSync(new URL('../../public/audio/', import.meta.url))
    .filter((file) => file.endsWith('.mp3'))
    .map((file) => '/audio/' + file);
  const sheets = readdirSync(new URL('../../lib/game/art/', import.meta.url))
    .filter(
      (file) => file.endsWith('-frames.json') && file !== 'prop-frames.json',
    )
    .map((file) => '/arcade/' + file.replace('-frames.json', '.webp'));
  sheets.push('/arcade/crew.avif', '/arcade/faces.avif');
  // Grid sheets have their cell geometry in code.
  const company = new Set(Object.keys(COMPANY).map((sheet) => sheet + '.webp'));
  const guests = readdirSync(new URL('../../public/arcade/', import.meta.url))
    .filter(
      (file) =>
        company.has(file) ||
        /^props-[a-f\d]{12}\.avif$/.test(file) ||
        (file.endsWith('.avif') &&
          hasSlimPrint('/arcade/' + file.replace(/avif$/, 'webp'))) ||
        /^(?:(?:kit|ground|grudge|jaw|lodger|mayhem|party|rail|fan|offcut|solo|special|stomp|wipeout)-.+|understudies|broadside|faces|butchery)\.webp$/.test(
          file,
        ),
    )
    .map((file) => '/arcade/' + file);
  const urls: Record<string, string> = Object.fromEntries(
    [...audio, ...sheets, ...guests].map((path) => {
      const body = readFileSync(
        new URL('../../public' + path, import.meta.url),
      );
      const version = createHash('sha256')
        .update(body)
        .digest('hex')
        .slice(0, 12);
      if (path.endsWith('.mp3')) {
        tracks.set(path, body);
        const print = songPrint(body, version);
        if (print && path === '/audio/' + print.id + '.mp3') {
          prints.set(path, print);
          return [path, '/' + print.fileName];
        }
      }
      return [path, path + '?v=' + version];
    }),
  );
  return {
    urls,
    prints,
    banks: soundBanks(tracks),
    stunts: stuntBanks(tracks),
    injuries: injuryBanks(tracks),
  };
}

/** Vite rewrites public CSS references here. The renderer and mixer construct
 * their URLs at runtime, so give them the same table for matching requests. */
export function versionCourseMedia() {
  let sounds: Pick<SongPrint, 'fileName' | 'source'>[] = [];
  return {
    name: 'version-course-media',
    apply: 'build',
    config(this: void) {
      const manifest = new URL(
        '../../public/art/sprites.json',
        import.meta.url,
      );
      const sprites = looseSpritePaths(
        JSON.parse(readFileSync(manifest, 'utf8')),
        'Invalid public/art/sprites.json. Check required keys and sprite paths.',
      );
      const { urls, prints, banks, stunts, injuries } = courseMedia();
      const songs = Array.from(prints.values());
      const effects = [...banks, ...stunts, ...injuries];
      sounds = [...songs, ...effects];
      const recordings = effects.map(({ fileName, lengths }) => [
        '/' + fileName,
        lengths,
      ]);
      const starts = Object.fromEntries(
        songs.map(({ id, skip }) => [id, skip]),
      );
      return {
        define: {
          __HOOF_SPRITE_PATHS__: JSON.stringify(sprites),
          __HOOF_COURSE_MEDIA__: JSON.stringify(urls),
          __HOOF_SOUND_BANKS__: JSON.stringify(recordings),
          __HOOF_PHRASE_STARTS__: JSON.stringify(starts),
        },
        experimental: {
          renderBuiltUrl(file, { type }) {
            return type === 'public' ? urls['/' + file] : undefined;
          },
        },
      };
    },
    buildStart() {
      for (const { fileName, source } of sounds)
        this.emitFile({ type: 'asset', fileName, source });
    },
  } satisfies Plugin;
}
