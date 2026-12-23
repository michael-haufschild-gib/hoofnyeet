// Run with pnpm exec tsx scripts/art/spine/export.mjs. Read the same
// layouts as the arena, including every local socket and shifted joint.
import sharp from 'sharp';
import { ambulanceRig } from '../../../lib/game/effects/rescue/rig.ts';
import { biteRig } from '../../../lib/game/effects/deluge/ambush/rig.ts';
import { frames } from '../../../lib/game/effects/deluge/ink.ts';
import { anatomyRig } from '../../../lib/game/art/anatomy/rig.ts';
import { anatomyCells } from '../../../lib/game/crash/injury/atlas.ts';
import { woundCells } from '../../../lib/game/crash/injury/cells.ts';
import { readFile } from 'node:fs/promises';
import { wipeouts } from '../../../lib/game/crash/injury/catalogue.ts';
import { fileURLToPath } from 'node:url';
import { bookSpecial, scoreFor } from '../../../lib/game/special/repertory.ts';
import { WORLDS } from '../../../lib/game/content.ts';
import { guestSheets, sheets } from '../../../lib/game/renderer/atlas.ts';
import { offcutRig } from '../../../lib/game/effects/viscera/offcut-rig.ts';
import { splashRig } from '../../../lib/game/effects/viscera/shoes/splash-rig.ts';
import { surgeRig } from '../../../lib/game/effects/viscera/shoes/surge-rig.ts';
import { pressedRig } from '../../../lib/game/effects/viscera/press-rig.ts';
import { footRig } from '../../../lib/game/effects/viscera/foot-rig.ts';
import { WILD_FEET } from '../../../lib/game/catalogue/shoes/footwear.ts';
import { bookRival, rivalRig } from '../../../lib/game/art/rivals/company.ts';
import eyelids from '../../../lib/game/art/spine/eyelids.json' with { type: 'json' };
import flight from '../../../lib/game/art/spine/flight.json' with { type: 'json' };
import audience from '../../../lib/game/art/spine/audience.json' with { type: 'json' };
import surrender from '../../../lib/game/art/spine/surrender.json' with { type: 'json' };
import gesture from '../../../lib/game/effects/viscera/gesture.json' with { type: 'json' };
import { editorFiles } from './editor.mjs';
import '../buttercup.mjs';

const atlas = { ...sheets, ...guestSheets, 'giggle-guts': frames() };
function picture(name) {
  if (name.startsWith('anatomy-')) {
    const panel = new URL(
      '../../../public/arcade/butchery.webp',
      import.meta.url,
    );
    return sharp(fileURLToPath(panel)).extract(anatomyCells()[name.slice(8)]);
  }
  if (name === 'straightLeg' || name === 'torso') {
    const file = new URL(
      '../../../public/art/sprites/' + name + '.webp',
      import.meta.url,
    );
    return sharp(fileURLToPath(file));
  }
  for (const [sheet, table] of Object.entries(atlas)) {
    const frame = table[name];
    if (!frame) continue;
    const { left, top, width, height } = frame;
    const file = new URL(
      '../../../public/arcade/' + sheet + '.webp',
      import.meta.url,
    );
    return sharp(fileURLToPath(file)).extract({ left, top, width, height });
  }
  if (name.startsWith('wipeout-')) {
    const split = name.lastIndexOf('-');
    const index = Number(name.slice(split + 1));
    const file = new URL(
      '../../../public/arcade/' + name.slice(0, split) + '.webp',
      import.meta.url,
    );
    const cell = woundCells()[index];
    if (!cell) throw Error('Missing wipeout frame ' + name);
    return sharp(fileURLToPath(file)).extract(cell);
  }
  if (name.startsWith('stomp-')) {
    return sharp(
      fileURLToPath(
        new URL('../../../public/arcade/' + name + '.webp', import.meta.url),
      ),
    );
  }
  throw new Error('Missing Spine painting ' + name);
}

for (const [name, rig] of Object.entries({
  anatomy: anatomyRig(),
  flight,
  eyelids,
  audience,
  surrender,
  gesture,
  pressed: pressedRig(),
  'pressure-wave': surgeRig(),
  'sweet-tooth': biteRig(),
  ambulance: ambulanceRig,
}))
  await editorFiles(name, rig, picture);

for (const { id } of WORLDS) {
  const { paired: _paired, ...skeleton } = offcutRig(id);
  await editorFiles('offcut-' + id, skeleton, picture);
  await bookRival(id);
  await editorFiles('rival-' + id, rivalRig(id), picture);
}
for (const id of [...WORLDS.map(({ id }) => id), ...WILD_FEET])
  await editorFiles('foot-' + id, footRig(id), picture);

for (const { id } of WORLDS) await bookSpecial(id);
for (const id of [...WORLDS.map(({ id }) => id), 'air', 'ground']) {
  const { marks: _marks, ...skeleton } = scoreFor(id);
  await editorFiles('special-' + id, skeleton, picture);
}

for (const id of wipeouts) {
  const file = new URL(
    '../../../assets/source-art/wipeouts/rigs/' + id + '.json',
    import.meta.url,
  );
  const { imprint, ...actor } = JSON.parse(await readFile(file, 'utf8'));
  await editorFiles('wipeout-' + id, actor, picture);
  await editorFiles('impact-' + id, splashRig(id), picture);
  await editorFiles(
    'pressed-' + id,
    pressedRig('wipeout-' + id + '-9', imprint),
    picture,
  );
}
