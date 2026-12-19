import { useEffect, useRef, useState, type RefObject } from 'react';
import { downloadBlob, shareChallenge, shareFile } from '@/lib/game/sharing';
import type {
  exportClip,
  incidentCard,
} from '@/lib/game/session/incident-output';
import { exportRecording, retainedDuration } from '@/lib/game/sharing/story';
import type { Recording } from '@/lib/game/controller';
import { challengeUrl, type RunState } from '@/lib/game/run';
import type { ControllerRef } from './types';

/** A recording queued for export, with the challenge link it can advertise. */
interface SelectedRecording {
  recording: Recording;
  challenge?: { url: string; score: number };
  photo?: AbortController;
  sheet?: AbortController;
  download?: Blob;
}

/** The player's preferences persist between incidents. Zero means full length. */
interface ClipOptions {
  portrait: boolean;
  captions: boolean;
  clipLength: number;
}

/** The writers an export action needs to report progress and failures. */
interface ExportIo {
  controller: ControllerRef;
  abort: RefObject<AbortController | null>;
  selected: RefObject<SelectedRecording | null>;
  setNotice: (notice: string) => void;
  setClip: (clip: Blob | null) => void;
  setProgress: (progress: number | null) => void;
}

/** A system sheet cannot be closed from script. Retire its pending fallbacks. */
function retireShare(source: SelectedRecording | null) {
  if (!source?.sheet) return;
  source.sheet.abort();
  source.sheet = undefined;
}

/** Drop the prepared image and retire any work tied to this incident. */
function releaseSource(selected: ExportIo['selected']) {
  retireShare(selected.current);
  selected.current?.photo?.abort();
  selected.current = null;
}

/** Some native promises reject with no error object or no useful message. */
function reportProblem(io: ExportIo, cause: unknown, fallback: string) {
  if (cause instanceof Error && cause.name === 'AbortError') return;
  io.setNotice(
    cause instanceof Error && cause.message ? cause.message : fallback,
  );
}

/** Ignore late recorder events and hand the frame loop back immediately. */
function cancelEncoder(io: ExportIo) {
  const encoder = io.abort.current;
  if (!encoder) return;
  io.abort.current = null;
  encoder.abort();
  io.controller.current?.setExporting(false);
}

/** Pause live rendering and bind progress to this encoder's lifetime. */
function beginEncoding(io: ExportIo) {
  const encoder = new AbortController();
  io.abort.current = encoder;
  const active = () => io.abort.current === encoder && !encoder.signal.aborted;
  io.setNotice('');
  io.setClip(null);
  io.setProgress(0);
  io.controller.current?.setExporting(true);
  return {
    active,
    signal: encoder.signal,
    progress: (value: number) => {
      if (active()) io.setProgress(value);
    },
  };
}

/** Only the active encoder may publish a preview or resume the frame loop. */
async function runExport(
  io: ExportIo,
  options: ClipOptions,
  encode: typeof exportClip,
) {
  const source = io.selected.current;
  if (!source || io.abort.current) return;
  source.photo?.abort();
  const { active, signal, progress } = beginEncoding(io);
  try {
    const clip = await encode(source.recording, {
      portrait: options.portrait,
      captions: options.captions,
      duration: options.clipLength || undefined,
      signal,
      progress,
    });
    if (active()) io.setClip(clip);
  } catch (e) {
    if (active())
      reportProblem(io, e, 'Video unavailable. Try saving an image.');
  } finally {
    if (active()) {
      io.abort.current = null;
      io.controller.current?.setExporting(false);
      io.setProgress(null);
    }
  }
}

/**
 * A slow render can outlive mobile user activation. Keep the finished PNG for
 * the next tap so it can be downloaded synchronously without a second render.
 */
function deliverImage(io: ExportIo, source: SelectedRecording, card: Blob) {
  if (
    !source.download &&
    navigator.maxTouchPoints > 0 &&
    navigator.userActivation?.isActive !== true
  ) {
    source.download = card;
    io.setNotice('Image ready. Tap Save image again to download.');
    return;
  }
  downloadBlob(card, 'hoof-and-yeet-incident.png');
  source.download = undefined;
  io.setNotice('');
}

/** One card render per selection at a time, including on rapid double taps. */
async function saveIncidentCard(io: ExportIo, develop: typeof incidentCard) {
  const source = io.selected.current;
  if (!source || source.photo || io.abort.current) return;
  const photo = new AbortController();
  source.photo = photo;
  if (!source.download) io.setNotice('Developing the evidence…');
  try {
    const card =
      source.download ?? (await develop(source.recording, photo.signal));
    if (!photo.signal.aborted) deliverImage(io, source, card);
  } catch (e) {
    if (!photo.signal.aborted)
      reportProblem(io, e, 'Could not save the image. Try again.');
  } finally {
    source.photo = undefined;
  }
}

/** Bind one native share sheet to the current incident and preview. */
async function shareSelection(
  io: ExportIo,
  video?: { clip: Blob; name: string },
) {
  const source = io.selected.current;
  if (!source || source.sheet || io.abort.current) return;
  const sheet = new AbortController();
  source.sheet = sheet;
  try {
    if (video) return await shareFile(video.clip, video.name, sheet.signal);
    if (!source.challenge) return;
    const notice = await shareChallenge(source.challenge, sheet.signal);
    if (notice && !sheet.signal.aborted) io.setNotice(notice);
  } catch (e) {
    if (!sheet.signal.aborted)
      reportProblem(io, e, 'Could not share. Try Download.');
  } finally {
    if (source.sheet === sheet) source.sheet = undefined;
  }
}

/** Wraps the latest attempt for the share dialog, with its challenge link. */
function currentSelection(
  controller: ControllerRef,
  run: RunState | null,
): SelectedRecording | null {
  const recording = controller.current?.shareRecording();
  if (!recording) return null;
  if (!run || run.previousPoints) return { recording };
  return {
    recording,
    challenge: {
      url: challengeUrl(run, window.location.href),
      score: run.score,
    },
  };
}

/**
 * Keeps the large recording out of React's render snapshots. Dismissing the
 * popup detaches the source immediately. Its preview and labels stay visible
 * until Base UI completes the exit animation and releases the selection.
 */
export function useClipExport(
  controller: ControllerRef,
  abort: RefObject<AbortController | null>,
) {
  const selected = useRef<SelectedRecording | null>(null);
  const [options, setOptions] = useState<ClipOptions>({
    portrait: true,
    captions: true,
    clipLength: 0,
  });
  const [details, setDetails] = useState({ duration: 0, canChallenge: false });
  const [progress, setProgress] = useState<number | null>(null);
  const [clip, setClip] = useState<Blob | null>(null);
  const [notice, setNotice] = useState('');
  const io: ExportIo = {
    controller,
    abort,
    selected,
    setNotice,
    setClip,
    setProgress,
  };

  useEffect(
    () => () => {
      releaseSource(selected);
    },
    [],
  );

  function resetVideo() {
    retireShare(selected.current);
    cancelEncoder(io);
    setProgress(null);
    setClip(null);
    setNotice('');
  }

  function select(source: SelectedRecording | null) {
    releaseSource(selected);
    resetVideo();
    selected.current = source && {
      ...source,
      recording: exportRecording(source.recording, controller.current?.save),
    };
    setDetails({
      duration: source ? retainedDuration(source.recording) : 0,
      canChallenge: !!source?.challenge,
    });
  }

  function change<K extends keyof ClipOptions>(key: K, value: ClipOptions[K]) {
    if (options[key] === value) return;
    resetVideo();
    setOptions((current) => ({ ...current, [key]: value }));
  }

  return {
    ...details,
    ...options,
    setPortrait: (value: boolean) => change('portrait', value),
    setCaptions: (value: boolean) => change('captions', value),
    setClipLength: (value: number) => change('clipLength', value),
    progress,
    clip,
    notice,
    setNotice,
    selectCurrent: (run: RunState | null) =>
      select(currentSelection(controller, run)),
    selectIncident: (recording: Recording) => select({ recording }),
    cancel: resetVideo,
    dismiss: () => {
      releaseSource(selected);
      cancelEncoder(io);
    },
    clear: () => select(null),
    makeClip: (encode: typeof exportClip) =>
      void runExport(io, options, encode),
    saveImage: (develop: typeof incidentCard) =>
      void saveIncidentCard(io, develop),
    challenge: () => void shareSelection(io),
    shareVideo: (name: string) => {
      if (clip) void shareSelection(io, { clip, name });
    },
  };
}
