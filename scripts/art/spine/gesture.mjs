// The gloves share rolled cuffs. Keep them at the same height on each
// cut so the switch from a fist to the gesture doesn't move the wrist.
import { stickerSheet } from './stickers.mjs';
await stickerSheet(
  'assets/source-art/offcuts/fingers.png',
  'kit-lens',
  88,
  [0, 512, 1024],
  4,
);
