import type { GameRenderer } from '../renderer';
import { HorseAudio } from '../audio';
import { indexAfterTime, replayFrame } from '../replay';
import {
  recordedEvents,
  recordedFrames,
  type PlaybackEvent,
} from '../playback/source';
import { ExportTask } from './export-task';
import { clipWindow, incidentStats } from './story';
import {
  arcadeArt,
  prepareScene,
  primeScene,
  type SceneSurface,
} from './stage';
import {
  captureStream,
  checkCaptureSupport,
  startRecorder,
  stopTracks,
} from './recorder';
import type { GameState } from '../simulation';
import type { Recording } from '../session/model';

/** What the caller asks of an export, and how it hears back about progress. */
export interface ClipOptions {
  portrait: boolean;
  duration?: number;
  captions: boolean;
  signal: AbortSignal;
  progress: (n: number) => void;
}

/** Allocate audio inside the tap, then fetch the picture while it unlocks. */
interface ClipSurface extends SceneSurface {
  ctx: CanvasRenderingContext2D;
  audio: HorseAudio;
  layout: ReturnType<typeof clipLayout>;
}

/** Everything the per-frame pass paints with, gathered once before recording. */
interface ClipStage extends ClipSurface {
  renderer: GameRenderer;
  mark: HTMLImageElement | null;
}

const audioHint = 'Sound is paused. Tap Make video again or save an image.';
const visibleHint =
  'Keep this tab visible while creating your clip. Your incident is safe.';

/** Portrait exports are taller than wide and give the caption a deeper band. */
function clipLayout(portrait: boolean, captions: boolean) {
  const width = portrait ? 720 : 1280,
    height = portrait ? 1280 : 720,
    captionHeight = captions ? (portrait ? 120 : 100) : 0;
  return { width, height, captionHeight, actionHeight: height - captionHeight };
}

/** The capture canvas is opaque. The separate Pixi canvas is never shared. */
function createClipStage(options: ClipOptions): ClipSurface {
  const layout = clipLayout(options.portrait, options.captions);
  const canvas = document.createElement('canvas');
  checkCaptureSupport(canvas);
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx)
    throw new Error('Not enough memory for video. Try saving an image.');
  const source = document.createElement('canvas');
  return {
    ctx,
    source,
    layout,
    audio: new HorseAudio({ monitor: false }),
  };
}

/** Interrupt stalls even when the browser suspends animation frames. */
function watchVisibility(task: ExportTask) {
  const hidden = () => task.fail(new Error(visibleHint));
  task.watch(window, 'pagehide', hidden);
  task.watch(document, 'visibilitychange', () => {
    if (document.hidden) hidden();
  });
  if (document.hidden) hidden();
}

/** Keep one predecessor for interpolation. Earlier costume changes and
 * living effects survive the cut without preparing their entire soundtrack. */
function clipSource(recording: Recording, requested?: number) {
  const range = clipWindow(recording, requested);
  const from = Math.max(0, indexAfterTime(recording.frames, range.first) - 1);
  const frames = recordedFrames(recording.frames, recording.appearance, from);
  const events = recordedEvents(recording.events, recording.frames, range.end);
  const audible = events.filter((e) => e.time >= range.first);
  return {
    ...range,
    frames,
    events,
    audible,
    appearance: recording.appearance,
    opening: audible.slice(0, indexAfterTime(audible, range.first)),
    pose: replayFrame(frames, range.first),
  };
}

type ClipSource = ReturnType<typeof clipSource>;

/** Unlock inside Make video's original tap, before even a cached asset await. */
async function prepareSound(
  audio: HorseAudio,
  recording: ClipSource,
  task: ExportTask,
) {
  await task.wait(() => audio.unlock(), 5000, audioHint);
  const context = audio.context;
  if (context?.state !== 'running') throw new Error(audioHint);
  task.watch(context, 'statechange', () => {
    if (context.state !== 'running') task.fail(new Error(audioHint));
  });
  audio.gentle = !!recording.appearance?.gentle;
  await audio.prepare(recording.audible, recording.pose);
}

/** Start independent preparations together, keeping the audio gesture live. */
async function prepareClip(
  stage: ClipSurface,
  recording: ClipSource,
  task: ExportTask,
) {
  task.watch(stage.source, 'webglcontextlost', () =>
    task.fail(new Error('The picture was interrupted. Try saving an image.')),
  );
  const { width, actionHeight: height } = stage.layout;
  const [, renderer, mark] = await task.wait(
    () =>
      Promise.all([
        prepareSound(stage.audio, recording, task),
        prepareScene(
          stage,
          recording,
          recording.frames,
          { width, height },
          task,
        ),
        arcadeArt('wordmark-608.webp'),
      ]),
    30000,
    'The clip took too long to load. Try again or save an image.',
  );
  return { ...stage, renderer, mark };
}

/** At most two lines of commentary. Long words are fitted by the canvas. */
function wrapCaption(
  ctx: CanvasRenderingContext2D,
  caption: string,
  width: number,
) {
  const lines = [''];
  for (const word of caption.split(' ')) {
    const last = lines.length - 1;
    const line = lines[last] ? lines[last] + ' ' + word : word;
    if (!last && lines[0] && ctx.measureText(line).width > width)
      lines.push(word);
    else lines[last] = line;
  }
  return lines;
}

/** Keep both commentary and live scores in their own band below the action. */
function drawCaption(stage: ClipStage, frame: GameState) {
  const { ctx, layout } = stage;
  const { width, height, actionHeight, captionHeight } = layout;
  const caption =
    frame.wreck?.caption ?? 'THIS WAS A PERFECTLY REASONABLE IDEA.';
  ctx.fillStyle = '#300e35';
  ctx.fillRect(0, actionHeight, width, captionHeight);
  ctx.fillStyle = '#ff4148';
  ctx.fillRect(0, actionHeight, width, 5);
  ctx.fillStyle = '#fff7dc';
  ctx.font = `${width === 720 ? 24 : 28}px "Lilita One", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = wrapCaption(ctx, caption, width - 48);
  const center = actionHeight + (captionHeight - 26) / 2;
  lines.forEach((text, i) =>
    ctx.fillText(
      text,
      width / 2,
      center + (i - (lines.length - 1) / 2) * 29,
      width - 48,
    ),
  );
  ctx.font = '700 20px Nunito, sans-serif';
  ctx.fillStyle = '#ffce32';
  const { distance, style, havoc, points } = incidentStats(frame);
  ctx.fillText(
    `${distance.toFixed(1)} m  ·  ${style} STYLE  ·  ${havoc} HAVOC  ·  ${points} PTS`,
    width / 2,
    height - 18,
    width - 48,
  );
}

/** Draw immediately after Pixi presents, while its WebGL frame is readable. */
function composeClipFrame(stage: ClipStage, frame: GameState) {
  const { ctx, layout, mark } = stage;
  ctx.drawImage(stage.source, 0, 0, layout.width, layout.actionHeight);
  if (mark)
    ctx.drawImage(
      mark,
      16,
      14,
      108,
      (108 * mark.naturalHeight) / mark.naturalWidth,
    );
  else {
    ctx.fillStyle = '#300e35';
    ctx.fillRect(16, 14, 168, 42);
    ctx.fillStyle = '#fff7dc';
    ctx.font = '25px "Lilita One", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HOOF & YEET', 100, 35, 154);
  }
  if (layout.captionHeight) drawCaption(stage, frame);
}

/** Fire every remaining event up to this pose, including skipped refreshes. */
function playClipEvents(
  stage: ClipStage,
  events: readonly PlaybackEvent[],
  at: number,
  eventIndex: number,
) {
  while (eventIndex < events.length) {
    const event = events[eventIndex];
    if (!event || event.time > at) break;
    eventIndex++;
    stage.audio.event(event);
    stage.renderer.event(event);
  }
  return eventIndex;
}

/** Capture at up to 30 fps and always paint the exact settled pose. */
async function renderClipFrames(
  stage: ClipStage,
  window: ClipSource,
  progress: ClipOptions['progress'],
  task: ExportTask,
  nowMs: () => number,
) {
  const started = nowMs();
  let elapsed = 0,
    eventIndex = window.opening.length;
  let painted = 0,
    percent = 0;
  for (const event of window.opening) stage.audio.event(event);
  stage.audio.tick(window.pose);
  while (elapsed < window.duration) {
    const now = await task.frame();
    task.check();
    // The encoder and music keep running even if a phone skips a refresh.
    const position = Math.min(
      window.duration,
      Math.max(elapsed, (now - started) / 1000),
    );
    const frameNumber = Math.floor(position * 30);
    if (frameNumber === painted && position < window.duration) continue;
    painted = frameNumber;
    const dt = position - elapsed;
    elapsed = position;
    const at =
      elapsed === window.duration ? window.end : window.first + elapsed;
    const frame = replayFrame(window.frames, at);
    eventIndex = playClipEvents(stage, window.audible, at, eventIndex);
    stage.audio.tick(frame);
    stage.renderer.draw(frame, dt, frame.time);
    composeClipFrame(stage, frame);
    const next = Math.floor((elapsed / window.duration) * 100);
    if (next > percent) {
      percent = next;
      progress(next / 100);
    }
  }
  // Give captureStream one sampling interval to collect the last composite.
  const until = nowMs() + 1000 / 30;
  while (nowMs() < until) await task.frame();
}

/** Seed capture with a real frame so there is no black leader on mobile. */
function firstPicture(stage: ClipStage, recording: ClipSource) {
  primeScene(stage.renderer, recording, recording.first);
  for (const event of recording.opening) stage.renderer.event(event);
  const frame = recording.pose;
  stage.renderer.draw(frame, 0, frame.time);
  composeClipFrame(stage, frame);
}

/** Return backing stores to memory-constrained browsers after each export. */
function disposeStage(stage: ClipSurface) {
  stage.audio.dispose();
  stage.renderer?.dispose();
  stage.ctx.canvas.width = stage.ctx.canvas.height = 0;
  stage.source.width = stage.source.height = 0;
}

/** Start capture inside the original gesture with a private audio mix.
 * Cancellation and tab hiding interrupt preparation, playback and flushing. */
export async function recordClip(
  recording: Recording,
  options: ClipOptions,
  nowMs: () => number,
): Promise<Blob> {
  const task = new ExportTask(options.signal);
  let stage: ClipSurface | undefined;
  let stream: MediaStream | undefined;
  let recorder: ReturnType<typeof startRecorder> | undefined;
  try {
    task.check();
    watchVisibility(task);
    task.check();
    const window = clipSource(recording, options.duration);
    stage = createClipStage(options);
    const current = await prepareClip(stage, window, task);
    task.check();
    stream = captureStream(
      current.ctx.canvas,
      current.audio.recordingStream(),
      task,
    );
    firstPicture(current, window);
    recorder = startRecorder(stream, task);
    await task.wait(
      () => renderClipFrames(current, window, options.progress, task, nowMs),
      window.duration * 3000 + 8000,
      'Video recording stalled. Try a shorter highlight or save an image.',
    );
    await task.wait(() => current.audio.fadeOut(), 5000, audioHint);
    return await recorder.finish();
  } finally {
    task.dispose();
    recorder?.dispose();
    if (stream) stopTracks(stream);
    if (stage) disposeStage(stage);
  }
}
