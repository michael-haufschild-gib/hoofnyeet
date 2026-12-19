import { useLayoutEffect, useRef } from 'react';
import { FriendArt } from '../arcade/sticker';
import { Download, Film, Share2, X } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { downloadBlob } from '@/lib/game/sharing';
import { guardMedia } from '@/lib/game/audio/media';
import { INCIDENT_WINDOW } from '@/lib/game/catalogue/escalation';

/** File extension matching whatever container the recorder actually produced. */
function clipExtension(clip: Blob) {
  return clip.type.includes('mp4') ? 'mp4' : 'webm';
}

/** A short run can be briefer than the player's preferred highlight. */
function lengthSummary(duration: number, preference: number) {
  const seconds = Math.min(
    duration,
    preference || INCIDENT_WINDOW,
    INCIDENT_WINDOW,
  );
  if (seconds <= 0) return 'full incident';
  const label = seconds < 1 ? '<1s' : `${Number(seconds.toFixed(1))}s`;
  return seconds < duration ? `last ${label}` : `full incident · ${label}`;
}

/** Aspect, length and caption choices, locked while an export is running. */
function ExportOptions({
  duration,
  portrait,
  onPortrait,
  clipLength,
  onClipLength,
  captions,
  onCaptions,
  busy,
}: {
  duration: number;
  portrait: boolean;
  onPortrait: (portrait: boolean) => void;
  clipLength: number;
  onClipLength: (seconds: number) => void;
  captions: boolean;
  onCaptions: (captions: boolean) => void;
  busy: boolean;
}) {
  return (
    <details className="export-options">
      <summary>
        Video options · {portrait ? 'vertical' : 'landscape'},{' '}
        {lengthSummary(duration, clipLength)}
      </summary>
      <div className="clip-options">
        <button
          className={portrait ? 'selected' : ''}
          aria-pressed={portrait}
          onClick={() => onPortrait(true)}
          disabled={busy}
        >
          ▯ VERTICAL · 9:16
        </button>
        <button
          className={!portrait ? 'selected' : ''}
          aria-pressed={!portrait}
          onClick={() => onPortrait(false)}
          disabled={busy}
        >
          ▭ LANDSCAPE · 16:9
        </button>
        <label htmlFor="clip-length">
          Highlight length
          <select
            id="clip-length"
            value={clipLength}
            disabled={busy}
            onChange={(e) => onClipLength(Number(e.target.value))}
          >
            <option value={0}>Full incident</option>
            <option value={12}>Last 12s</option>
            <option value={10}>Last 10s</option>
            <option value={8}>Last 8s</option>
          </select>
        </label>
        <label htmlFor="clip-captions">
          Incident captions{' '}
          <Switch
            id="clip-captions"
            checked={captions}
            onCheckedChange={onCaptions}
            disabled={busy}
          />
        </label>
      </div>
    </details>
  );
}

/** Headline over the export stage, which tracks the three export states. */
function stageHeadline(clip: Blob | null, busy: boolean) {
  if (clip) return 'Ready to share';
  return busy ? 'Making your video…' : 'Save your landing.';
}

/** The export status card, including the progress bar while encoding. */
function ClipStage({
  clip,
  progress,
}: {
  clip: Blob | null;
  progress: number | null;
}) {
  const busy = progress !== null;
  return (
    <div className="clip-stage">
      <FriendArt id={busy ? 'eggatha' : 'honcho'} />
      <output>{stageHeadline(clip, busy)}</output>
      <p>
        {busy
          ? 'Keep this tab visible until the video is ready.'
          : 'Preview your clip here before sharing.'}
      </p>
      {busy && (
        <progress
          className="clip-progress"
          aria-label="Video progress"
          aria-valuenow={Math.round(progress * 100)}
          max={100}
          value={Math.round(progress * 100)}
        />
      )}
    </div>
  );
}

/** The primary export button, which becomes Cancel then Share as work proceeds. */
function ClipPrimaryActions({
  clip,
  progress,
  onCancel,
  onMakeClip,
  onShareVideo,
}: {
  clip: Blob | null;
  progress: number | null;
  onCancel: () => void;
  onMakeClip: () => void;
  onShareVideo: (name: string) => void;
}) {
  if (progress !== null) {
    return (
      <button className="start-button arcade-button" onClick={onCancel}>
        CANCEL <X size={18} />
      </button>
    );
  }
  if (!clip) {
    return (
      <button className="start-button arcade-button" onClick={onMakeClip}>
        MAKE VIDEO <Film size={18} />
      </button>
    );
  }
  const name = `hoof-and-yeet.${clipExtension(clip)}`;
  return (
    <>
      <button
        className="start-button arcade-button"
        onClick={() => onShareVideo(name)}
      >
        SHARE VIDEO <Share2 size={18} />
      </button>
      <button onClick={() => downloadBlob(clip, name)}>
        <Download size={17} /> Download
      </button>
    </>
  );
}

/**
 * The video owns its URL for exactly as long as its preview is mounted.
 * Resetting the media element stops even detached playback and frees decoders.
 */
function ClipPreview({ clip }: { clip: Blob }) {
  const ref = useRef<HTMLVideoElement>(null);
  useLayoutEffect(() => {
    const video = ref.current;
    if (!video) return;
    const url = URL.createObjectURL(clip);
    video.src = url;
    const stopSound = guardMedia(video);
    return () => {
      stopSound();
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    };
  }, [clip]);

  return (
    <video
      className="clip-preview"
      ref={ref}
      controls
      playsInline
      aria-label="Your incident highlight"
    >
      <track
        kind="captions"
        src="/audio/incident-captions.vtt"
        srcLang="en"
        label="Sound descriptions"
      />
    </video>
  );
}

/** The share dialog: export options, a preview, and the ways to send it out. */
export function ClipPanel({
  clip,
  duration,
  progress,
  notice,
  portrait,
  onPortrait,
  clipLength,
  onClipLength,
  captions,
  onCaptions,
  canChallenge,
  onChallenge,
  onCancel,
  onMakeClip,
  onShareVideo,
  onSaveImage,
}: {
  clip: Blob | null;
  duration: number;
  progress: number | null;
  notice: string;
  portrait: boolean;
  onPortrait: (portrait: boolean) => void;
  clipLength: number;
  onClipLength: (seconds: number) => void;
  captions: boolean;
  onCaptions: (captions: boolean) => void;
  canChallenge: boolean;
  onChallenge: () => void;
  onCancel: () => void;
  onMakeClip: () => void;
  onShareVideo: (name: string) => void;
  onSaveImage: () => void;
}) {
  const busy = progress !== null;
  return (
    <>
      <ExportOptions
        duration={duration}
        portrait={portrait}
        onPortrait={onPortrait}
        clipLength={clipLength}
        onClipLength={onClipLength}
        captions={captions}
        onCaptions={onCaptions}
        busy={busy}
      />
      {clip && <ClipPreview clip={clip} />}
      <ClipStage clip={clip} progress={progress} />
      {notice && <output className="inline-notice">{notice}</output>}
      <div className="clip-actions">
        {canChallenge && (
          <button disabled={busy} onClick={onChallenge}>
            <Share2 size={16} /> Challenge a friend
          </button>
        )}
        <ClipPrimaryActions
          clip={clip}
          progress={progress}
          onCancel={onCancel}
          onMakeClip={onMakeClip}
          onShareVideo={onShareVideo}
        />
        <button disabled={busy} onClick={onSaveImage}>
          Save image
        </button>
      </div>
    </>
  );
}
