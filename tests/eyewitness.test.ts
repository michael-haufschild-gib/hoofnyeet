import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../lib/game/game-state';
import { boardingOrder, passGate, untilGate } from '../lib/game/catalogue/crew';
import { formation, wingPose, type ArcadeShot } from '../lib/game/crew/staging';
import {
  eyePose,
  freeEye,
  crashCord,
} from '../lib/game/effects/eyewitness/projection';
import { theatre } from './renderer-theatre';

const shots: ArcadeShot[] = [
  {
    w: 320,
    h: 472,
    top: 124,
    bottom: 464,
    x: 145,
    y: 254,
    zoom: 0.427,
    subjectZoom: 0.65,
  },
  {
    w: 390,
    h: 727,
    top: 133,
    bottom: 719,
    x: 181,
    y: 417,
    zoom: 0.629,
    subjectZoom: 0.804,
  },
  {
    w: 667,
    h: 310,
    top: 80,
    bottom: 302,
    x: 297,
    y: 149,
    zoom: 0.393,
    subjectZoom: 0.715,
  },
  {
    w: 1280,
    h: 615,
    top: 116,
    bottom: 607,
    x: 571,
    y: 274,
    zoom: 0.911,
    subjectZoom: 1.7,
  },
  {
    w: 1024,
    h: 1122,
    top: 130,
    bottom: 1108,
    x: 465,
    y: 536,
    zoom: 1.15,
    subjectZoom: 1.55,
  },
];

function pose(time: number, won = true) {
  const s = createGame();
  s.phase = 'flight';
  s.phaseTime = time;
  s.time = 35;
  const since = 3.15;
  let crew = boardingOrder('office', 388);
  const count = time < 4.35 ? 2 : 3;
  for (let i = 0; i < count; i++)
    crew = passGate(crew, untilGate(i, 0), true, 0.5);
  const verdict = count < 3 ? undefined : { at: 4.35, won };
  s.crew = { ...crew, witness: { since, verdict } };
  return s;
}

void test('the eye opens above a phone rider or to the left of a landscape cast. Guests miss the pupil', () => {
  for (const shot of shots)
    for (const time of [3.74, 3.91, 4.14, 4.32]) {
      const s = pose(time);
      const eye = eyePose(shot, s, false);
      if (!eye) assert.fail('The witness missed a roll');
      const label = shot.w + ' at ' + time;
      assert.ok(
        eye.width >= Math.min(0.41 * shot.w, 123),
        label + ' width ' + eye.width,
      );
      assert.ok(eye.y - eye.height / 2 >= shot.top - 1, label + ' badge');
      assert.ok(eye.x - eye.width / 2 > 0, label + ' crop');
      const pupil = eye.pupil;
      const d = Math.hypot(pupil.x - shot.x, pupil.y - shot.y);
      assert.ok(
        d > eye.width * 0.143 + (shot.subjectZoom ?? shot.zoom) * 83,
        label + ' horse',
      );
      const group = formation(shot, false, s);
      if (!s.crew) assert.fail('No passengers');
      s.crew.team.forEach((seat, i) => {
        const p = wingPose(shot, i, seat.at, time, false, group);
        const gap = Math.hypot(pupil.x - p.x, pupil.y - p.y);
        assert.ok(
          gap > eye.width * 0.113 + p.width * 0.47,
          label + ' passenger ' + i,
        );
      });
    }
});

void test('one painted eye flies out of its socket. A miss only gets a tear and rewinding restores the gaze', () => {
  for (const shot of shots) {
    const before = pose(4.12);
    const live = eyePose(shot, before, false);
    if (!live) assert.fail('Missing pupil');
    assert.equal(freeEye(shot, before, false), undefined);
    const hit = pose(4.35);
    const out = freeEye(shot, hit, false);
    const socket = eyePose(shot, hit, false);
    if (!out || !socket) assert.fail('Missing crossing');
    assert.equal(out.x, socket.pupil.x);
    assert.equal(out.y, socket.pupil.y);
    assert.equal(freeEye(shot, pose(4.74, false), false), undefined);
    assert.equal(eyePose(shot, pose(6.2), false), undefined);
    const carried = freeEye(shot, pose(7.71), false);
    if (!carried) assert.fail('Long flights should keep their prize');
    assert.ok(carried.x > carried.size / 2);
    assert.ok(carried.y > shot.top + carried.size / 2);
    assert.deepEqual(eyePose(shot, before, false), live);
    const old = pose(4.12);
    delete old.crew?.witness;
    assert.equal(eyePose(shot, old, false), undefined);
    assert.equal(freeEye(shot, old, false), undefined);
  }
});

void test('the reduced movement pose holds still while the full eye tracks changing distance', () => {
  for (const shot of shots) {
    const a = eyePose(shot, pose(4.04), true);
    const b = eyePose(shot, pose(4.21), true);
    if (!a || !b) assert.fail('Missing gaze');
    assert.deepEqual(a.pupil, b.pupil);
    const near = eyePose(shot, pose(4.03), false);
    const far = eyePose({ ...shot, x: shot.x + 90 }, pose(4.03), false);
    assert.notDeepEqual(near?.pupil, far?.pupil);
  }
});

void test('the nerve joins two real projected poses, disappears when cut and ignores missing bodies', () => {
  const shot = shots[2];
  if (!shot) assert.fail('No stage');
  const subject = { x: 400, y: -51, id: 7 };
  const guest = { x: 310, y: -100, id: 21 };
  const eye = { leadId: 7, bodyId: 21, winds: 1 };
  const wreck = {
    time: 0.9,
    focusX: subject.x,
    focusY: subject.y,
    eye,
    bodies: [guest, subject],
  };
  const cord = crashCord(shot, wreck);
  if (!cord) assert.fail('Missing elastic');
  assert.equal(cord.x, shot.x - 90 * shot.zoom);
  assert.equal(cord.y, shot.y - 49 * shot.zoom);
  assert.equal(cord.root.x, shot.x);
  assert.equal(cord.root.y, shot.y);
  assert.equal(crashCord(shot, { ...wreck, bodies: [subject] }), undefined);
  assert.equal(
    crashCord(shot, { ...wreck, eye: { ...eye, snapped: 0 } }),
    undefined,
  );
});

void test('the eye borrows the trampoline atlas, survives rewinds and releases every mesh', async (t) => {
  const { r } = theatre(t);
  await r.load();
  const act = r.cast.witness;
  if (!act) assert.fail('Missing witness');
  const shot = shots[1];
  if (!shot) assert.fail('No shot');
  const surface = act.iris;
  const ink = surface.shader;
  assert.equal(ink?.resources.uPaper, r.textures.tongueBed?.source);
  act.draw(shot, pose(4.1), r);
  assert.equal(surface.visible, true);
  act.draw(shot, pose(4.77), r);
  assert.equal(act.globe.visible, true);
  assert.equal(act.globe.texture, r.textures['eyeball-right']);
  r.gentle = true;
  act.draw(shot, pose(4.77), r);
  assert.equal(act.globe.texture, r.textures.beachBall);
  act.draw(shot, pose(4.1), r);
  assert.equal(act.globe.visible, false);
  r.cast.reset();
  assert.equal(act.sky.visible, false);
  const positions = surface.geometry.getBuffer('aPosition');
  r.dispose();
  assert.equal(positions.destroyed, true);
});
