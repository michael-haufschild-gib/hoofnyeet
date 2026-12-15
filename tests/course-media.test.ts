import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EFFECT_AUDIO, MUSIC_AUDIO } from '../lib/game/catalogue/audio-assets';
import { companySheets, guestSheets, sheets } from '../lib/game/renderer/atlas';
import { courseMedia } from '../scripts/vite/course-media';

void test('packed frames, guest costumes, lodgers and every recorded sound have matching production media revisions', () => {
  const urls = courseMedia();
  const paths = [
    ...[
      ...Object.keys(sheets),
      ...Object.keys(companySheets),
      ...Object.keys(guestSheets),
      'lodger-0',
      'lodger-1',
      'lodger-2',
      'lodger-3',
    ]
      .filter((name) => !name.startsWith('props-'))
      .map((name) => '/arcade/' + name + '.webp'),
    ...[...EFFECT_AUDIO, ...MUSIC_AUDIO].map(
      (name) => '/audio/' + name + '.mp3',
    ),
  ];
  assert.deepEqual(Object.keys(urls).sort(), paths.sort());
  for (const path of paths) {
    const bytes = readFileSync('public' + path);
    const hash = createHash('sha256').update(bytes).digest('hex');
    const publicUrl = urls[path];
    if (!publicUrl) assert.fail('Missing media URL');
    const url = new URL(publicUrl, 'https://game.invalid/');
    assert.equal(url.pathname, path);
    assert.equal(url.searchParams.get('v'), hash.slice(0, 12));
  }
});
