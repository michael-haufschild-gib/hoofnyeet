import test from 'node:test';
import assert from 'node:assert/strict';
import type { Recording } from '../lib/game/controller';
import { createGame, type GameState } from '../lib/game/game-state';
import { restoreIncident } from '../lib/game/sharing/archive';
import {
  archiveRecording,
  clipWindow,
  exportRecording,
  incidentDetails,
  incidentSummary,
} from '../lib/game/sharing/story';

function footage(start: number, end: number): Recording {
  const state = createGame();
  return {
    frames: [
      { ...state, time: start, phase: 'flight', y: -320 },
      { ...state, time: end, phase: 'landing' },
    ],
    events: [],
    duration: end - start,
  };
}

void test('the photo catches the encore but the headline and every score come from the settled result', () => {
  const recording = footage(2, 31);
  const finish = recording.frames[1];
  if (!finish) throw new Error('Missing final score frame');
  Object.assign(finish, {
    world: 'moon',
    disaster: 3,
    distance: 483.66,
    style: 403,
    havoc: 3445,
  });
  const closeup: GameState = {
    ...finish,
    distance: 321.4,
    style: 200,
    havoc: 22,
    time: 16.5,
    wreck: {
      time: 13.2,
      bodies: [],
      kicks: 0,
      abilityReady: false,
      abilityAge: 3,
      focusX: 155,
      focusY: -20,
      havoc: 22,
      bossHits: 0,
      caption: 'A BRIEF INTERRUPTION',
      flash: 0,
      synergy: '',
      carnage: {
        cues: [
          {
            id: 'encore',
            kind: 'landing',
            at: 8,
            x: 155,
            y: 0,
            seed: 15,
            power: 1,
            world: 'moon',
            stage: 0,
            encore: 1,
          },
        ],
        attachments: [],
      },
    },
  };
  recording.frames.splice(1, 0, closeup);
  const frozen = JSON.stringify(recording);
  const result = incidentSummary(recording);
  assert.equal(result.photo, closeup);
  assert.equal(result.headline, 'One giant leak for horsekind');
  assert.equal(result.location, 'Cheese Moon');
  assert.deepEqual(result.stats, {
    distance: 483.66,
    style: 403,
    havoc: 3445,
    points: 8685,
  });
  assert.equal(JSON.stringify(recording), frozen);
});

void test('short vintage footage without cues keeps its final tallies and an image even when video is impossible', () => {
  const recording = footage(7, 7);
  recording.frames.shift();
  const finish = recording.frames[0];
  if (!finish) throw new Error('Missing vintage score frame');
  Object.assign(finish, { distance: 17.3, havoc: 222 });
  Reflect.deleteProperty(finish, 'style');
  assert.deepEqual(incidentSummary(recording).stats, {
    distance: 17.3,
    havoc: 222,
    style: 0,
    points: 395,
  });
  assert.throws(() => clipWindow(recording), /image/i);
  assert.throws(
    () => incidentSummary({ ...recording, frames: [] }),
    /attempt/i,
  );
});

void test('tail cuts reach the exact last frame without exceeding the retained frame range or incident window', () => {
  assert.deepEqual(clipWindow(footage(40, 112)), {
    first: 67,
    end: 112,
    duration: 45,
  });
  assert.deepEqual(clipWindow(footage(12, 33), 10), {
    first: 23,
    end: 33,
    duration: 10,
  });
  assert.deepEqual(clipWindow(footage(12, 33), 2), {
    first: 25,
    end: 33,
    duration: 8,
  });
  const shortened = footage(41, 44);
  shortened.duration = 20;
  assert.deepEqual(clipWindow(shortened, 12), {
    first: 41,
    end: 44,
    duration: 3,
  });
});

void test('a fractional first clock stays exact so a sound on the opening frame is not dropped', () => {
  const recording = footage(0.2, 8.2);
  const opening = clipWindow(recording);
  assert.equal(opening.first, 0.2);
  assert.equal(opening.end, 8.2);
});

void test('a malformed vintage figure cannot become NaN or text in a share card', () => {
  const film = footage(2, 12);
  const finish = film.frames.at(-1);
  if (!finish) assert.fail('Missing final score frame');
  Object.assign(finish, {
    distance: Number.NaN,
    style: 'formerly unknown',
    havoc: 880,
  });
  assert.deepEqual(incidentSummary(film).stats, {
    distance: 0,
    style: 0,
    havoc: 880,
    points: 880,
  });
});

void test('a missed launch names its own incident and keeps the undiscovered stage gag out of the scrapbook', () => {
  const game = createGame();
  game.world = 'moon';
  game.disaster = 3;
  game.failed = true;
  const recording = { frames: [game], events: [], duration: 0 };
  assert.equal(incidentDetails(game).headline, 'Premature yeet');
  assert.equal(incidentSummary(recording).headline, 'Premature yeet');
  game.failed = false;
  assert.equal(incidentDetails(game).headline, 'One giant leak for horsekind');
});

void test('only the last vintage frame inherits missing shelf scores without changing its stored film or a valid zero', () => {
  const incident = restoreIncident({
    id: 'flight-4',
    created: 14,
    distance: 253.12,
    havoc: 976,
    name: 'Foreign objects',
    recording: {
      duration: 1,
      frames: [{ time: 1 }, { time: 2, style: 57, havoc: 0 }],
      events: [{ kind: 'flap', time: 1 }],
    },
  });
  const selected = archiveRecording(incident);
  assert.deepEqual(incidentSummary(selected).stats, {
    distance: 253.12,
    havoc: 0,
    style: 57,
    points: 2588,
  });
  assert.equal(selected.frames[0], incident.recording.frames[0]);
  assert.equal(selected.events, incident.recording.events);
  assert.equal(incident.recording.frames[1]?.distance, undefined);
  assert.equal(
    archiveRecording({ ...incident, recording: selected }),
    selected,
  );
  const last = incident.recording.frames[1];
  if (!last) assert.fail('Missing old score frame');
  Reflect.deleteProperty(last, 'havoc');
  assert.equal(incidentSummary(archiveRecording(incident)).stats.points, 3564);
});

void test('stricter viewing options survive clip selection without replacing the original pony or mutating archival footage', () => {
  const film = footage(1, 8);
  const calm = { gentle: true, reduced: true };
  const unrestricted = { gentle: false, reduced: false };
  assert.equal(exportRecording(film, unrestricted), film);
  assert.deepEqual(exportRecording(film, calm).appearance, {
    hat: 'helmet',
    gentle: true,
    reduced: true,
  });
  const outfit: NonNullable<GameState['outfit']> = {
    hat: 'space',
    ponyId: 'bubblegum',
  };
  film.appearance = { ...outfit, gentle: false, reduced: true };
  const selected = exportRecording(film, { gentle: true, reduced: false });
  assert.deepEqual(selected.appearance, { ...outfit, ...calm });
  assert.equal(selected.frames, film.frames);
  assert.equal(selected.events, film.events);
  assert.equal(film.appearance.gentle, false);
  assert.equal(exportRecording(selected, unrestricted), selected);
  assert.equal(exportRecording(selected, calm), selected);
});

void test('a vintage still wears the latest recorded costume without borrowing a future change or rewriting the film', () => {
  const film = footage(1, 8);
  const [first, last] = film.frames;
  if (!first || !last) assert.fail('Missing opening or ending');
  first.outfit = { hat: 'space', ponyId: 'bubblegum' };
  last.outfit = { hat: 'party', ponyId: 'midnight' };
  film.appearance = { hat: 'brain', gentle: true, reduced: false };
  const photo: GameState = {
    ...createGame(),
    phase: 'flight',
    flipActive: true,
    time: 3,
  };
  film.frames.splice(1, 0, photo);
  const selected = incidentSummary(film).photo;
  assert.equal(selected.time, 3);
  assert.deepEqual(selected.outfit, first.outfit);
  assert.equal(photo.outfit, undefined);
  delete first.outfit;
  assert.deepEqual(incidentSummary(film).photo.outfit, {
    hat: 'brain',
    ponyId: 'buttercup',
  });
});
