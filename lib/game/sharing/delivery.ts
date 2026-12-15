import { isRecord } from '../data/records';

/**
 * Some browsers need a connected link. Leave the URL alive briefly for
 * downloads that start asynchronously, even after the preview is dismissed.
 */
export function downloadBlob(blob: Blob, name: string) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  try {
    link.href = url;
    if (typeof link.download !== 'string') link.target = '_blank';
    link.download = name;
    link.rel = 'noopener';
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}

/** Web Share expects a file type like video/mp4 without recorder codec hints. */
function shareableFile(blob: Blob, name: string) {
  if (typeof navigator.share !== 'function') return;
  const file = new File([blob], name, { type: blob.type.split(';')[0] });
  return navigator.canShare?.({ files: [file] }) ? file : undefined;
}

function dismissed(error: unknown) {
  return isRecord(error) && error.name === 'AbortError';
}

/**
 * Invoke the system share sheet inside the tap. Fall back to download on an
 * unavailable share path, but only while the exact preview is still selected.
 */
export async function shareFile(
  blob: Blob,
  name: string,
  signal?: AbortSignal,
) {
  if (signal?.aborted) return;
  let file: File | undefined;
  try {
    file = shareableFile(blob, name);
  } catch {
    // A denied capability probe never opened a sheet the player could dismiss.
    return downloadBlob(blob, name);
  }
  if (!file) return downloadBlob(blob, name);
  try {
    await navigator.share({
      files: [file],
      title: 'Hoof & Yeet — an incident occurred',
    });
  } catch (error) {
    if (signal?.aborted || dismissed(error)) return;
    downloadBlob(blob, name);
  }
}

/** A failed native sheet can still offer the exact link via clipboard or text.
 * Dismissing the sheet or leaving the dialog cancels those fallbacks. */
export async function shareChallenge(
  { url, score }: { url: string; score: number },
  signal: AbortSignal,
) {
  if (signal.aborted) return;
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: 'Can your horse do worse?',
        text: `I caused ${score.toLocaleString()} points of trouble. Your turn.`,
        url,
      });
      return;
    } catch (error) {
      if (signal.aborted || dismissed(error)) return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'Challenge link copied. Send it to a questionable friend.';
  } catch {
    return 'Copy this challenge: ' + url;
  }
}
