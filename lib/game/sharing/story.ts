import { INCIDENT_WINDOW } from '../catalogue/escalation';
import { CATASTROPHES } from '../catalogue/catastrophes';
import { worldById } from '../content';
import { finiteValue } from '../data/records';
import { ENCORE_PAYOFF } from '../effects/motion/encore-motion';
import { SIDESHOW_PUNCHLINE } from '../effects/motion/spectator-motion';
import { attemptScore } from '../run';
import { outfitBefore } from '../playback/source';
import type { Recording } from '../session/model';
import type { GameState } from '../game-state';
import type { SaveData } from '../storage';
import type { Incident } from './archive';

/** A vintage film may keep its final distance or havoc only on the shelf.
 * Supply those figures at settlement, never on an earlier pose. */
export function archiveRecording(incident: Incident): Recording {
  const { recording } = incident;
  const end = recording.frames.length - 1;
  const result = recording.frames[end];
  if (!result) return recording;
  const distance = finiteValue(result.distance)
    ? result.distance
    : incident.distance;
  const havoc = finiteValue(result.havoc) ? result.havoc : incident.havoc;
  if (distance === result.distance && havoc === result.havoc) return recording;
  const frames = recording.frames.slice();
  frames[end] = { ...result, distance, havoc };
  return { ...recording, frames };
}

/** Carry the stricter viewing settings into both the preview and the still.
 * Never replace the original wardrobe or rewrite an archived recording. */
export function exportRecording(
  recording: Recording,
  current?: Pick<SaveData, 'gentle' | 'reduced'>,
): Recording {
  if (!current) return recording;
  const { appearance } = recording;
  const gentle = current.gentle || !!appearance?.gentle;
  const reduced = current.reduced || !!appearance?.reduced;
  if (gentle === !!appearance?.gentle && reduced === !!appearance?.reduced)
    return recording;
  return {
    ...recording,
    appearance: {
      ...appearance,
      hat: appearance?.hat ?? 'helmet',
      gentle,
      reduced,
    },
  };
}

/**
 * Seconds actually available for a clip. Older archives sometimes report a
 * duration longer than their frame range. Never promise a frozen tail.
 */
export function retainedDuration(recording: Recording) {
  const { frames } = recording;
  const first = frames[0],
    last = frames[frames.length - 1];
  if (!first || !last) return 0;
  const span = last.time - first.time;
  if (!Number.isFinite(span) || span <= 0) return 0;
  return recording.duration > 0 ? Math.min(span, recording.duration) : span;
}

/** Tail of the retained recording, in seconds on the original event clock. */
export function clipWindow(recording: Recording, requested?: number) {
  const available = retainedDuration(recording);
  const { frames } = recording;
  const opening = frames[0],
    finish = frames[frames.length - 1];
  if (!available || !opening || !finish)
    throw new Error(
      'This incident is too short for video. Save an image instead.',
    );
  const start = opening.time,
    end = finish.time;
  const duration = Math.min(
    INCIDENT_WINDOW,
    available,
    Math.max(8, requested || available),
  );
  // Subtracting two floats can move the cut past an event at exactly start.
  const first = duration >= end - start ? start : end - duration;
  return { first, end, duration };
}

/**
 * Prefer the recorded punchline once the prop has arrived and the impact
 * flash has cleared. Late rebounds may leave that set far behind the player.
 */
function photoPriority(frame: GameState) {
  const wreck = frame.wreck;
  if (!wreck) return frame.flipActive ? 1 : 0;
  const scene = wreck.carnage?.cues.find(
    (cue) => cue.kind === 'landing' && cue.stage === 0,
  );
  if (scene && Math.abs(scene.x - wreck.focusX) < 600) {
    const beat = scene.encore ? ENCORE_PAYOFF + 0.3 : SIDESHOW_PUNCHLINE + 0.65;
    const gap = Math.abs(wreck.time - scene.at - beat);
    if (gap < 0.5) return 100 - gap - wreck.flash;
  }
  // Vintage footage may have no recorded stage cues. Catch the first gag.
  return 10 - Math.abs(wreck.time - 5.3) - wreck.flash;
}

/** Keep an actual sample so its original outfit, caption and effects agree. */
function featuredFrame(recording: Recording, result: GameState) {
  const { frames } = recording;
  let best = -Infinity;
  let photo = result;
  for (const frame of frames) {
    const priority = photoPriority(frame);
    if (priority >= best) {
      best = priority;
      photo = frame;
    }
  }
  if (photo.outfit) return photo;
  const outfit = outfitBefore(
    frames,
    frames.lastIndexOf(photo),
    recording.appearance,
  );
  return outfit ? { ...photo, outfit } : photo;
}

/** A miss never reveals an undiscovered disaster on the shelf or the still. */
export function incidentDetails(result: GameState) {
  const world = worldById(result.world) ?? worldById('farm');
  const index = Math.max(0, result.disaster | 0) % world.disasters.length;
  return {
    location: world.name,
    headline: result.failed
      ? 'Premature yeet'
      : (world.disasters[index] ?? world.name),
    punchline: result.failed
      ? 'THE TAKEOFF COMMITTEE HAS REQUESTED A TAKEOFF.'
      : (CATASTROPHES[world.id][index]?.punchline ?? 'THE JUDGES HAVE FLED.'),
  };
}

/** Use the actual attempt formula even on recordings that predate style. */
export function incidentStats(frame: GameState) {
  const stats = {
    distance: finiteValue(frame.distance) ? frame.distance : 0,
    style: finiteValue(frame.style) ? frame.style : 0,
    havoc: finiteValue(frame.havoc) ? frame.havoc : 0,
  };
  return { ...stats, points: attemptScore(stats) };
}

/** The best picture can come earlier. Print the settled figures and headline. */
export function incidentSummary(recording: Recording) {
  const { frames } = recording;
  const result = frames[frames.length - 1];
  if (!result) throw new Error('Complete an attempt first.');
  return {
    ...incidentDetails(result),
    photo: featuredFrame(recording, result),
    stats: incidentStats(result),
  };
}

/** The caption data and exact recorded pose used for one shareable still. */
export type IncidentSummary = ReturnType<typeof incidentSummary>;
