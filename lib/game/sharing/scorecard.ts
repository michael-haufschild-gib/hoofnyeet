import type { Recording } from '../session/model';
import { replayEvent } from '../replay';
import { ExportTask } from './export-task';
import {
  arcadeArt,
  prepareScene,
  primeScene,
  type SceneSurface,
} from './stage';
import { incidentSummary, type IncidentSummary } from './story';

type Pen = CanvasRenderingContext2D;
const PHOTO = { x: 32, y: 155, width: 1136, height: 510 };
const PLUM = '#300e35';
const CREAM = '#fff7dc';
const YELLOW = '#ffcd2c';
const SCARLET = '#ff4148';
const SHADOW = '#8b163f';
const CARD_ERROR = 'Could not create the incident card. Try again.';

/** Fit the longest world names and large scores in the same print layout. */
function displayType(ctx: Pen, text: string, size: number, width: number) {
  const family = '"Lilita One", "Arial Black", sans-serif';
  ctx.font = `${size}px ${family}`;
  const measured = ctx.measureText(text).width;
  if (measured > width)
    ctx.font = `${Math.floor((size * width) / measured)}px ${family}`;
}

/** A skewed block of colour behind the commentator's line or score. */
function ticket(
  ctx: Pen,
  x: number,
  y: number,
  width: number,
  height: number,
  ink: string,
) {
  const cut = height * 0.12;
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + width, y);
  ctx.lineTo(x + width - cut, y + height);
  ctx.lineTo(x, y + height);
  ctx.closePath();
  ctx.fill();
}

/** Race-flag checks along the foot of the card. */
function checks(ctx: Pen) {
  ctx.fillStyle = CREAM;
  for (let x = 0; x < 1200; x += 30) {
    ctx.fillRect(x, 870, 15, 15);
    ctx.fillRect(x + 15, 885, 15, 15);
  }
}

/** Print the game's local wordmark, with a fully typographic offline variant. */
function wordmark(ctx: Pen, mark: HTMLImageElement | null) {
  if (mark) {
    ctx.drawImage(
      mark,
      17,
      7,
      239,
      (239 * mark.naturalHeight) / mark.naturalWidth,
    );
    return;
  }
  ctx.save();
  ctx.translate(138, 81);
  ctx.rotate(-0.095);
  ctx.textAlign = 'center';
  ctx.lineWidth = 10;
  ctx.strokeStyle = PLUM;
  for (const [text, y, color] of [
    ['HOOF &', -26, CREAM],
    ['YEET', 34, YELLOW],
  ] as const) {
    displayType(ctx, text, 72, 210);
    ctx.strokeText(text, 0, y, 210);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, y, 210);
  }
  ctx.restore();
}

/** Headline, location and a clear distinction between footage and illustration. */
function masthead(ctx: Pen, summary: IncidentSummary, photo: boolean) {
  ctx.textAlign = 'center';
  ticket(ctx, 265, 18, 242, 36, SCARLET);
  const tag = photo ? 'PHOTO FINISH' : 'ARTIST’S IMPRESSION';
  displayType(ctx, tag, 24, 217);
  ctx.fillStyle = PLUM;
  ctx.fillText(tag, 386, 37);
  ctx.textAlign = 'left';
  ctx.font = '700 23px Nunito, sans-serif';
  ctx.fillStyle = YELLOW;
  ctx.fillText(summary.location.toUpperCase(), 527, 38, 627);
  const headline = summary.headline.toUpperCase();
  displayType(ctx, headline, 75, 893);
  ctx.fillStyle = SHADOW;
  ctx.fillText(headline, 268, 105, 893);
  ctx.fillStyle = CREAM;
  ctx.fillText(headline, 266, 99, 893);
}

/** The yellow punchline strip sits across the very bottom of the photograph. */
function punchline(ctx: Pen, text: string) {
  ticket(ctx, 50, 656, 1098, 64, SHADOW);
  ticket(ctx, 51, 649, 1098, 64, YELLOW);
  ctx.fillStyle = PLUM;
  ctx.textAlign = 'center';
  displayType(ctx, text, 36, 1005);
  ctx.fillText(text, 600, 682, 1005);
}

/** Four fixed score columns, with an oversized total in the red ticket. */
function scores(ctx: Pen, stats: IncidentSummary['stats']) {
  ticket(ctx, 803, 738, 366, 116, SHADOW);
  ticket(ctx, 805, 732, 366, 116, SCARLET);
  ctx.textAlign = 'center';
  for (const [x, label, value] of [
    [158, 'DISTANCE', `${stats.distance.toFixed(1)} m`],
    [420, 'STYLE', stats.style.toLocaleString('en-US')],
    [662, 'HAVOC', stats.havoc.toLocaleString('en-US')],
    [988, 'ATTEMPT SCORE', stats.points.toLocaleString('en-US')],
  ] as const) {
    const total = label === 'ATTEMPT SCORE';
    ctx.fillStyle = total ? PLUM : YELLOW;
    ctx.font = '700 22px Nunito, sans-serif';
    ctx.fillText(label, x, 757);
    const width = total ? 307 : 225;
    displayType(ctx, value, total ? 74 : 64, width);
    ctx.fillStyle = total ? PLUM : SHADOW;
    ctx.fillText(value, x + 1, 812, width);
    ctx.fillStyle = CREAM;
    ctx.fillText(value, x, 807, width);
  }
}

/** A broad inked oval for a last-resort illustration requiring no image files. */
function oval(
  ctx: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.stroke();
}

/** A startled pony for an offline device with neither game art nor WebGL. */
function startledPony(ctx: Pen) {
  ctx.save();
  ctx.translate(599, 409);
  ctx.rotate(-0.18);
  ctx.lineWidth = 10;
  ctx.strokeStyle = PLUM;
  const fur = '#ffc08f';
  oval(ctx, 68, -141, 35, 71, fur);
  oval(ctx, -96, -140, 31, 68, fur);
  oval(ctx, 0, 0, 148, 162, fur);
  oval(ctx, -123, 2, 43, 126, SCARLET);
  oval(ctx, -39, -40, 50, 69, CREAM);
  oval(ctx, 61, -50, 50, 71, CREAM);
  oval(ctx, -14, -27, 7, 11, PLUM);
  oval(ctx, 39, -57, 7, 11, PLUM);
  oval(ctx, 45, 88, 82, 76, SHADOW);
  oval(ctx, 55, 152, 41, 57, SCARLET);
  oval(ctx, 76, 55, 124, 67, '#ff947f');
  oval(ctx, 42, 54, 13, 8, PLUM);
  oval(ctx, 132, 47, 13, 8, PLUM);
  ctx.restore();
}

/** A local illustrated postcard still works when a second GPU context fails. */
async function paintIllustration(ctx: Pen, task: ExportTask) {
  const [pasture, pony] = await Promise.all([
    arcadeArt('pasture-960.webp'),
    arcadeArt('buttercup-640.webp'),
  ]);
  task.check();
  const { x, y, width, height } = PHOTO;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  if (pasture) {
    const scaled = (width * pasture.naturalHeight) / pasture.naturalWidth;
    ctx.drawImage(pasture, x, y + height - scaled, width, scaled);
  } else {
    const sky = ctx.createLinearGradient(0, y, 0, y + height);
    sky.addColorStop(0, '#2ab2ff');
    sky.addColorStop(0.8, '#ffdc66');
    sky.addColorStop(1, '#ff7748');
    ctx.fillStyle = sky;
    ctx.fillRect(x, y, width, height);
  }
  if (pony) {
    const scaled = (470 * pony.naturalWidth) / pony.naturalHeight;
    ctx.drawImage(pony, 600 - scaled / 2, 170, scaled, 470);
  } else startledPony(ctx);
  ctx.restore();
}

/**
 * Capture one real pose. Draw directly to the card before releasing WebGL,
 * since the default drawing buffer can clear at the next presentation.
 */
async function paintPhoto(
  ctx: Pen,
  recording: Recording,
  frame: IncidentSummary['photo'],
  signal?: AbortSignal,
): Promise<'photo' | 'illustration'> {
  const task = new ExportTask(signal);
  const surface: SceneSurface = { source: document.createElement('canvas') };
  try {
    const renderer = await task.wait(
      () => prepareScene(surface, recording, [frame], PHOTO, task),
      10000,
      CARD_ERROR,
    );
    task.check();
    if (!renderer.ready) return 'illustration';
    primeScene(renderer, recording, frame.time);
    for (const event of recording.events) {
      if (event.time === frame.time)
        renderer.event(replayEvent(event, recording.frames));
    }
    renderer.draw(frame, 0, frame.time);
    // Context loss can clear the buffer before the browser sends its event.
    const native = renderer.app.renderer;
    if ('gl' in native && native.gl.isContextLost()) return 'illustration';
    ctx.drawImage(surface.source, PHOTO.x, PHOTO.y, PHOTO.width, PHOTO.height);
    return 'photo';
  } catch (error) {
    if (signal?.aborted) throw error;
    return 'illustration';
  } finally {
    task.dispose();
    surface.renderer?.dispose();
    surface.source.width = surface.source.height = 0;
  }
}

/** Finish the poster after the photo or illustration has been painted. */
function lettering(
  ctx: Pen,
  summary: IncidentSummary,
  photo: boolean,
  mark: HTMLImageElement | null,
) {
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 8;
  ctx.strokeRect(PHOTO.x, PHOTO.y, PHOTO.width, PHOTO.height);
  masthead(ctx, summary, photo);
  wordmark(ctx, mark);
  punchline(ctx, summary.punchline);
  scores(ctx, summary.stats);
  checks(ctx);
}

/** Reject zero-byte encodes as well as the null result of an exhausted canvas. */
function encodePng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => {
      if (blob?.size) resolve(blob);
      else reject(new Error(CARD_ERROR));
    }, 'image/png'),
  );
}

/**
 * A 1200×900 incident poster, generated locally. The pictured moment and the
 * final score are deliberately independent. The optional signal cancels a
 * dismissed card even if the GPU or PNG encoder is still preparing it.
 */
export async function incidentCard(
  recording: Recording,
  signal?: AbortSignal,
): Promise<Blob> {
  const summary = incidentSummary(recording);
  const task = new ExportTask(signal);
  const canvas = document.createElement('canvas');
  try {
    task.check();
    canvas.width = 1200;
    canvas.height = 900;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error(CARD_ERROR);
    ctx.fillStyle = PLUM;
    ctx.fillRect(0, 0, 1200, 900);
    const [mark, picture] = await task.wait(
      () =>
        Promise.all([
          arcadeArt('wordmark-608.webp'),
          paintPhoto(ctx, recording, summary.photo, signal),
        ]),
      12000,
      CARD_ERROR,
    );
    if (picture === 'illustration')
      await task.wait(() => paintIllustration(ctx, task), 3000, CARD_ERROR);
    lettering(ctx, summary, picture === 'photo', mark);
    return await task.wait(() => encodePng(canvas), 8000, CARD_ERROR);
  } finally {
    task.dispose();
    canvas.width = canvas.height = 0;
  }
}
