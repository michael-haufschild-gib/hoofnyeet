import type { ExportTask } from './export-task';

const formats = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];
const failed = 'Your browser could not finish recording. Try saving an image.';
const unsupported = 'This browser cannot record a clip. Save an image instead.';

// Capture only needs live track controls. Keep the concrete browser stream
// as the return type so it can go straight into the platform encoder.
type Track = EventTarget &
  Pick<MediaStreamTrack, 'enabled' | 'readyState' | 'stop'>;
type Channels = {
  getTracks(): Track[];
  getAudioTracks(): Track[];
  getVideoTracks(): Track[];
  addTrack(track: Track): void;
};

/** Stop the capture source as well as the sound destination after every attempt. */
export function stopTracks(stream: Pick<Channels, 'getTracks'>) {
  for (const track of stream.getTracks()) track.stop();
}

/** Combine exactly one live video and sound track without microphone access. */
export function captureStream<Stream extends Channels>(
  canvas: { captureStream(fps: number): Stream },
  mix: Pick<Stream, 'getAudioTracks'> | null,
  task: ExportTask,
) {
  const sound = mix?.getAudioTracks()[0];
  if (!sound?.enabled || sound.readyState !== 'live')
    throw new Error('Sound capture is unavailable. Save an image instead.');
  const stream = canvas.captureStream(30);
  try {
    const video = stream.getVideoTracks()[0];
    if (!video?.enabled || video.readyState !== 'live')
      throw new Error(unsupported);
    stream.addTrack(sound);
    if (!stream.getAudioTracks().length) throw new Error(unsupported);
    for (const track of stream.getTracks())
      task.watch(track, 'ended', () => task.fail(new Error(failed)));
    return stream;
  } catch (error) {
    stopTracks(stream);
    throw error;
  }
}

/** The recording API is optional. Report its absence before loading any art. */
export function checkCaptureSupport(canvas: HTMLCanvasElement) {
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof canvas.captureStream !== 'function'
  )
    throw new Error(unsupported);
}

type Encoder = Pick<
  MediaRecorder,
  | 'ondataavailable'
  | 'onerror'
  | 'onstop'
  | 'mimeType'
  | 'state'
  | 'start'
  | 'stop'
>;

/** An encoder's callbacks must retire before a cleanup stop can dispatch events. */
function detach(recorder: Encoder) {
  recorder.ondataavailable = null;
  recorder.onerror = null;
  recorder.onstop = null;
  if (recorder.state === 'inactive') return;
  try {
    recorder.stop();
  } catch (cause) {
    return new Error(failed, { cause });
  }
  return undefined;
}

function videoBlob(chunks: Blob[], mime: string | undefined, type: string) {
  const first = chunks[0];
  if (!first)
    throw new Error(
      'Your browser returned an empty video. Try saving an image.',
    );
  return new Blob(chunks, {
    type: mime || first.type || type,
  });
}

/**
 * Recorder failures can arrive before the render loop finishes. Interrupt
 * that loop directly and reserve the stop promise for successful flushes.
 */
function startProfile(recorder: Encoder, task: ExportTask, type: string) {
  const chunks: Blob[] = [];
  let finishing = false;
  const done = new Promise<void>((resolve) => {
    recorder.onstop = () => {
      if (!finishing) task.fail(new Error(failed));
      resolve();
    };
  });
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };
  recorder.onerror = () => task.fail(new Error(failed));
  try {
    recorder.start();
  } catch (error) {
    throw detach(recorder) ?? error;
  }
  return {
    async finish() {
      task.check();
      finishing = true;
      recorder.stop();
      await task.wait(() => done, 8000, failed);
      return videoBlob(chunks, recorder.mimeType, type);
    },
    dispose() {
      const error = detach(recorder);
      if (error) task.fail(error);
      chunks.length = 0;
    },
  };
}

// A supplied encoder owns its source type. Browser capture still requires
// a real MediaStream when relying on the native MediaRecorder constructor.
type Codec<Source> = {
  new (stream: Source, options: MediaRecorderOptions): Encoder;
  isTypeSupported?(type: string): boolean;
};

/** Some phones advertise an MP4 profile their hardware cannot start. */
function tryProfiles<Source>(
  stream: Source,
  task: ExportTask,
  Recorder: Codec<Source>,
) {
  const choices =
    typeof Recorder.isTypeSupported === 'function' ? formats : [''];
  let lastFailure: unknown;
  for (const mimeType of choices) {
    task.check();
    try {
      if (mimeType && !Recorder.isTypeSupported?.(mimeType)) continue;
      const recorder = new Recorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 3500000,
        audioBitsPerSecond: 128000,
      });
      return startProfile(recorder, task, mimeType);
    } catch (cause) {
      // Keep the platform diagnostic if every advertised profile fails.
      lastFailure = cause;
    }
  }
  task.check();
  throw new Error(unsupported, { cause: lastFailure });
}

/** Open the first working profile, reusing the same stream through every attempt. */
export function startRecorder<Source>(
  ...args:
    | [stream: MediaStream, task: ExportTask]
    | [stream: Source, task: ExportTask, recorder: Codec<Source>]
) {
  if (args.length === 2) return tryProfiles(args[0], args[1], MediaRecorder);
  return tryProfiles(...args);
}
