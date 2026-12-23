// Importable Spine skeleton alongside lossless PNGs of the pony's masters.
import rig from '../../lib/game/art/spine/buttercup.json' with { type: 'json' };
import { editorFiles } from './spine/editor.mjs';
import { ponyPart } from './spine/legs.mjs';

await editorFiles('buttercup', rig, ponyPart);
