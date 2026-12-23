import assert from 'node:assert/strict';
import test from 'node:test';
import { sceneRate } from '../lib/game/data/motion-clock';
import { advanceFrame } from '../lib/game/session/frame-loop';
import {
  jumpTarget,
  STEP,
  TRACK,
  trampolineDip,
  type GameState,
} from '../lib/game/simulation';
import { motionArena } from './support/arena';

for (const [hz, phone] of [
  [60, true],
  [120, true],
  [144, false],
  [165, false],
  [240, true],
  [240, false],
] as const) {
  void test(`a ${hz} Hz ${phone ? 'phone' : 'desktop'} keeps the live jump pin exact and the first airborne stride full length`, async (t) => {
    const { game, draw } = await motionArena(t, phone);
    let run = false,
      jump = false,
      checks = 0,
      gold = false;
    const lift: { at: number; x: number; v: number }[] = [];
    const lane: { at: number; x: number; v: number }[] = [];
    draw.mock.mockImplementation((p: GameState) => {
      const s = game.state;
      const mark = { at: game.last, x: p.x, v: p.vx };
      if (p.phase === 'runup' && !s.firstRun) {
        assert.equal(p.runwayPin ?? p.x, s.x);
        const cue = jumpTarget(p, p.runwayPin);
        assert.deepEqual(cue, jumpTarget(s));
        gold ||= Math.abs(cue.center - s.x) < 11;
        assert.ok(p.x <= s.x && p.x >= s.x - STEP * 320 - 0.01);
        lane.push({ ...mark, v: mark.v * sceneRate(s) });
      }
      if (p.phase === 'compression') {
        assert.ok(Math.abs(p.y - (TRACK.surface + trampolineDip(p))) < 1e-5);
        checks++;
      }
      if (p.phase === 'flight')
        lift.push({ ...mark, v: mark.v * sceneRate(s) });
    });
    for (let f = 0; f < hz * 9 && lift.length < 12; f++) {
      if (game.state.phase === 'runup') {
        if (!run) game.pointerDown('pad-1-primary', 'primary', 'touch');
        run = true;
        if (game.state.x >= jumpTarget(game.state).center) {
          game.action('secondary');
          jump = true;
        }
      }
      advanceFrame(game, game.last + 1000 / hz);
    }
    assert.ok(gold && jump && checks >= 18);
    assert.equal(lift.length, 12);
    for (const frames of [lift, lane.slice(4)]) {
      let tested = 0;
      for (let i = 1; i < frames.length; i++) {
        const a = frames[i - 1]!,
          b = frames[i]!;
        if (Math.abs(a.v - b.v) > 12) continue;
        const stride = ((b.at - a.at) * (a.v + b.v)) / 2000;
        const gain = (b.x - a.x) / stride;
        assert.ok(
          Math.abs(gain - 1) < 0.04,
          `${frames === lift ? 'flight' : 'run'} ${i} ${gain}`,
        );
        tested++;
      }
      assert.ok(tested > 9);
    }
    assert.ok(game.frames.every((f) => f.runwayPin === undefined));
  });
}
