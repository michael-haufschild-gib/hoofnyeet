import test from 'node:test';
import assert from 'node:assert/strict';
import { ExportTask } from '../lib/game/sharing/export-task';
import {
  captureStream,
  startRecorder,
  stopTracks,
} from '../lib/game/sharing/recorder';

void test('cancelling a stalled native operation settles it immediately and the caller can discard late success', async () => {
  const abort = new AbortController();
  const task = new ExportTask(abort.signal);
  const { promise, resolve: release } = Promise.withResolvers<void>();
  const pending = task.wait(() => promise, 1000, 'unexpected timeout');
  abort.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  release();
  let created = false;
  await assert.rejects(
    task.wait(
      async () => {
        created = true;
      },
      1000,
      'late task',
    ),
    { name: 'AbortError' },
  );
  assert.equal(created, false);
  task.dispose();
});

void test('bounded native waits report a stalled encoder and release their event listeners on disposal', async () => {
  const task = new ExportTask();
  const target = new EventTarget();
  let hidden = 0;
  task.watch(target, 'visibilitychange', () => {
    hidden++;
  });
  target.dispatchEvent(new Event('visibilitychange'));
  await assert.rejects(
    task.wait(() => new Promise(() => {}), 1, 'Encoder took too long'),
    /Encoder took too long/,
  );
  task.dispose();
  target.dispatchEvent(new Event('visibilitychange'));
  assert.equal(hidden, 1);
});

class Encoder {
  static isTypeSupported = (type: string) =>
    /^(video\/mp4|video\/webm)$/.test(type);
  static instances: Encoder[] = [];
  mimeType: string;
  state: RecordingState = 'inactive';
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  complete = true;
  constructor(
    _stream: Pick<MediaStream, 'getTracks'>,
    options: MediaRecorderOptions,
  ) {
    if (!options.mimeType) throw new Error('Missing selected encoder profile');
    this.mimeType = options.mimeType;
    Encoder.instances.push(this);
  }
  start() {
    if (this.mimeType === 'video/mp4')
      throw new DOMException('Unsupported profile', 'NotSupportedError');
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    if (this.complete) this.onstop?.();
  }
}

function recordingTest(signal?: AbortSignal) {
  Encoder.instances = [];
  const task = new ExportTask(signal);
  const stream = { getTracks: () => [] };
  const recorder = startRecorder(stream, task, Encoder);
  const selected = Encoder.instances[1];
  if (!selected) throw new Error('No second encoder after the MP4 refusal');
  return { task, recorder, selected };
}

void test('a falsely advertised MP4 profile falls back to WebM and keeps only nonempty data in order', async () => {
  const { task, recorder, selected } = recordingTest();
  assert.deepEqual(
    Encoder.instances.map((e) => e.mimeType),
    ['video/mp4', 'video/webm'],
  );
  for (const text of ['', 'a', 'bc'])
    selected.ondataavailable?.({ data: new Blob([text]) });
  const video = await recorder.finish();
  assert.equal(video.type, 'video/webm');
  assert.equal(await video.text(), 'abc');
  recorder.dispose();
  task.dispose();
  assert.equal(selected.ondataavailable, null);
  assert.equal(selected.onerror, null);
  assert.equal(selected.onstop, null);
});

void test('a recorder error during playback interrupts the wait instead of leaving a rejected stop promise behind', async () => {
  const { task, recorder, selected } = recordingTest();
  const rendering = task.wait(
    () => new Promise(() => {}),
    1000,
    'frame loop stuck',
  );
  selected.onerror?.();
  await assert.rejects(rendering, /recording/i);
  recorder.dispose();
  task.dispose();
  assert.equal(selected.state, 'inactive');
});

void test('refusal of all advertised encoder profiles preserves the last platform cause and offers an image', () => {
  const failure = new DOMException('Device busy', 'NotReadableError');
  class BusyEncoder extends Encoder {
    override start() {
      throw failure;
    }
  }
  Encoder.instances = [];
  const task = new ExportTask();
  assert.throws(
    () => startRecorder({ getTracks: () => [] }, task, BusyEncoder),
    (error: unknown) =>
      error instanceof Error &&
      error.cause === failure &&
      /image/i.test(error.message),
  );
  assert.deepEqual(
    Encoder.instances.map(({ mimeType }) => mimeType),
    ['video/mp4', 'video/webm'],
  );
  task.dispose();
});

void test('a disconnected device during cleanup retires callbacks and reports failure without hiding prior cancellation', () => {
  const cause = new DOMException('Device gone', 'InvalidStateError');
  for (const cancelled of [false, true]) {
    const abort = new AbortController();
    const { task, recorder, selected } = recordingTest(abort.signal);
    selected.stop = () => {
      throw cause;
    };
    if (cancelled) abort.abort();
    recorder.dispose();
    assert.equal(selected.onstop, null);
    assert.equal(selected.ondataavailable, null);
    assert.equal(selected.onerror, null);
    if (cancelled) assert.throws(() => task.check(), { name: 'AbortError' });
    else
      assert.throws(
        () => task.check(),
        (error: unknown) => error instanceof Error && error.cause === cause,
      );
    task.dispose();
  }
});

void test('an empty final blob fails clearly and cancellation while stopping never publishes late media', async () => {
  const empty = recordingTest();
  await assert.rejects(empty.recorder.finish(), /empty/i);
  empty.recorder.dispose();
  empty.task.dispose();
  const abort = new AbortController();
  const { task, recorder, selected } = recordingTest(abort.signal);
  selected.complete = false;
  selected.ondataavailable?.({ data: new Blob(['too late']) });
  const waiting = recorder.finish();
  abort.abort();
  await assert.rejects(waiting, { name: 'AbortError' });
  recorder.dispose();
  task.dispose();
  assert.equal(selected.state, 'inactive');
});

void test('disposal also retires a sibling asset continuation after the other half of preparation rejected', async () => {
  const task = new ExportTask();
  const { promise, resolve: continueLoad } = Promise.withResolvers<void>();
  const late = promise.then(() => {
    task.check();
    return 'resurrected';
  });
  await assert.rejects(
    task.wait(
      () => Promise.all([late, Promise.reject(new Error('Audio failed'))]),
      1000,
      'timeout',
    ),
    /Audio failed/,
  );
  task.dispose();
  continueLoad();
  await assert.rejects(late, { name: 'AbortError' });
});

void test('older encoders without a support probe receive no forced MIME type and keep their actual format', async () => {
  class OldRecorder extends Encoder {
    constructor(
      stream: Pick<MediaStream, 'getTracks'>,
      options: MediaRecorderOptions,
    ) {
      if ('mimeType' in options) throw new Error('Default encoder only');
      super(stream, { mimeType: 'video/webm' });
    }
  }
  Object.defineProperty(OldRecorder, 'isTypeSupported', { value: undefined });
  Encoder.instances = [];
  const task = new ExportTask();
  const recorder = startRecorder({ getTracks: () => [] }, task, OldRecorder);
  const [selected] = Encoder.instances;
  if (!selected) throw new Error('The default encoder never started');
  selected.ondataavailable?.({ data: new Blob(['format']) });
  const video = await recorder.finish();
  assert.equal(video.type, 'video/webm');
  recorder.dispose();
  task.dispose();
});

void test('capture requires an enabled mix, reports an ended track immediately and stops both sources', async () => {
  const ended: string[] = [];
  const track = (kind: string) =>
    Object.assign(new EventTarget(), {
      kind,
      enabled: true,
      readyState: 'live' as const,
      stop: () => ended.push(kind),
    });
  const video = track('video');
  const sound = track('audio');
  const tracks = [video];
  let rate = 0;
  const canvas = {
    captureStream(fps: number) {
      rate = fps;
      return {
        getTracks: () => tracks,
        getVideoTracks: () => [video],
        getAudioTracks: () => tracks.filter((t) => t.kind === 'audio'),
        addTrack: (t: ReturnType<typeof track>) => tracks.push(t),
      };
    },
  };
  const mix = { getAudioTracks: () => [sound] };
  const task = new ExportTask();
  assert.throws(() => captureStream(canvas, null, task), /sound/i);
  sound.enabled = false;
  assert.throws(() => captureStream(canvas, mix, task), /sound/i);
  assert.equal(rate, 0);
  sound.enabled = true;
  const stream = captureStream(canvas, mix, task);
  assert.equal(rate, 30);
  const rendering = task.wait(() => new Promise(() => {}), 1000, 'stalled');
  sound.dispatchEvent(new Event('ended'));
  await assert.rejects(rendering, /recording/i);
  task.dispose();
  stopTracks(stream);
  assert.deepEqual(ended, ['video', 'audio']);
});
