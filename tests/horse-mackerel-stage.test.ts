import assert from 'node:assert/strict';
import test from 'node:test';
import { Sprite, Texture, TextureSource } from 'pixi.js';
import { createGame, type GameState } from '../lib/game/game-state';
import { boardingOrder } from '../lib/game/catalogue/crew';
import { slipstream } from '../lib/game/crew/mackerel';
import { Parade } from '../lib/game/crew/parade';
import type { ArcadeShot } from '../lib/game/crew/staging';
import { controlPair } from '../app/arcade/pads';

const venues: ArcadeShot[] = [
  {
    w: 320,
    h: 470,
    x: 128,
    y: 247,
    top: 134,
    bottom: 453,
    zoom: 0.485,
    subjectZoom: 0.646,
  },
  {
    w: 667,
    h: 310,
    x: 302,
    y: 152,
    top: 86,
    bottom: 302,
    zoom: 0.35,
    subjectZoom: 0.695,
  },
  {
    w: 570,
    h: 217,
    x: 256,
    y: 128,
    top: 83,
    bottom: 190,
    zoom: 0.181,
    subjectZoom: 0.325,
  },
  {
    w: 1280,
    h: 660,
    x: 581,
    y: 259,
    top: 135,
    bottom: 629,
    zoom: 0.93,
    subjectZoom: 1.48,
  },
];

function picture(age: number) {
  const s = createGame();
  const fish = {
    since: 1.63,
    at: 3.025,
    dive: age >= -0.44 ? 2.475 : undefined,
    ride: age >= 0 ? { at: 2.915, push: 112 } : undefined,
  };
  s.phase = 'flight';
  s.phaseTime = 2.915 + age;
  s.crew = { ...boardingOrder('farm', 1), gate: 4, fish };
  s.y = slipstream(s, s.phaseTime);
  return s;
}

function display() {
  const source = new TextureSource({ width: 252, height: 154 });
  const herring = new Texture({ label: 'herring', source });
  // Scene-build creates the cast first. Only the later atlas load
  // populates the shared table, including after a failed graphics start.
  const art: Record<string, Texture> = {};
  const parade = new Parade(art);
  art.herring = herring;
  return {
    parade,
    draw(shot: ArcadeShot, s: GameState, reduced = false, density = 1) {
      parade.draw(shot, s, reduced, density);
      const school = parade.front.getChildByLabel('horse-mackerel');
      const fish = school?.getChildByLabel('sky-herring', true);
      if (!school || !(fish instanceof Sprite))
        assert.fail('No fish on the parade');
      assert.equal(fish.texture, herring);
      return { school, fish };
    },
    close() {
      parade.wake.destroy({ children: true });
      parade.front.destroy({ children: true });
      herring.destroy(false);
      source.destroy();
    },
  };
}

void test('the overtaking fish stays below the rider, under HUD and inside the view up to contact', () => {
  const rig = display();
  try {
    for (const shot of venues) {
      for (const calm of [true, false]) {
        for (const age of [-0.56, -0.42, -0.21, 0, 0.11, 0.24, 0.42, 0.63]) {
          const { school, fish } = rig.draw(
            shot,
            picture(age),
            calm,
            calm ? 0.35 : 1,
          );
          const bounds = fish.getBounds();
          assert.equal(school.visible, true);
          assert.ok(
            bounds.minX >= 0 && bounds.maxX <= shot.w,
            shot.w + ' width ' + age,
          );
          assert.ok(
            bounds.minY >= shot.top && bounds.maxY <= shot.bottom,
            shot.w + ' height ' + age,
          );
          assert.ok(
            (bounds.minY + bounds.maxY) / 2 > shot.y,
            shot.w + ' below at ' + age,
          );
          assert.ok(
            bounds.maxX - bounds.minX >= 31,
            shot.w + ' legibility ' + age,
          );
          if (age < -0.4) assert.ok((bounds.minX + bounds.maxX) / 2 < shot.x);
        }
      }
    }
  } finally {
    rig.close();
  }
});

void test('the pad lights the dive arrow, impact overturns the same fish and a recycled flight leaves no stars', () => {
  const rig = display();
  try {
    const shot = venues[0];
    if (!shot) assert.fail('No portrait view');
    const s = picture(-0.55);
    const { school, fish } = rig.draw(shot, s);
    assert.equal(controlPair(s, false).primary.label, 'DIVE');
    const arrow = school.getChildByLabel('dive-now', true);
    const star = school.getChildByLabel('dazed', true);
    if (!arrow || !star) assert.fail('Missing dive or contact tell');
    assert.equal(arrow.visible, true);
    assert.equal(star.visible, false);
    const ski = rig.draw(shot, picture(0.52)).fish;
    assert.equal(ski, fish);
    assert.equal(arrow.visible, false);
    assert.equal(star.visible, true);
    assert.ok(ski.getGlobalTransform().a < 0);
    const b = ski.getBounds();
    const before = [b.minX, b.minY, b.maxX, b.maxY];
    rig.draw(shot, picture(1.5));
    assert.equal(school.visible, false);
    rig.draw(shot, s);
    assert.equal(star.visible, false);
    rig.draw(shot, picture(0.52));
    const again = fish.getBounds();
    assert.deepEqual([again.minX, again.minY, again.maxX, again.maxY], before);
    const vintage = picture(-0.55);
    vintage.crew = { ...boardingOrder('farm', 1), gate: 4 };
    rig.draw(shot, vintage);
    assert.equal(school.visible, false);
    assert.equal(controlPair(vintage, false).primary.label, 'FLAP');
  } finally {
    rig.close();
  }
});
