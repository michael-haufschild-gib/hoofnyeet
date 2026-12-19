import assert from 'node:assert/strict';
import test from 'node:test';
import { boardingOrder, passGate } from '../lib/game/catalogue/crew';
import { Cinema } from '../lib/game/effects/projection/cinema';
import { stage } from './support/marker';
import { withMediumPrecision } from './support/medium-precision';

void test('the stuck reel follows foreground scale and clears on a catch, replay or reduced motion', (t) => {
  const cinema = withMediumPrecision(() => new Cinema({}));
  const { r, s } = stage();
  t.after(() => {
    cinema.filter.destroy();
    cinema.view.destroy({ children: true });
    r.app.stage.destroy({ children: true });
  });
  r.w = 667;
  r.h = 310;
  r.world.scale.set(0.33);
  const crew = boardingOrder('moon', 1712724861);
  s.phase = 'flight';
  s.wreck = null;
  s.phaseTime = 1.82;
  s.crew = passGate(crew, 176 / 120, false, 0);
  s.contentVersion = 10;
  const u = cinema.filter.resources.nitrate.uniforms;
  cinema.draw(r, s, 6);
  const wide = u.uLamp[3];
  const slip = u.uPicture[3];
  assert.ok(wide > 0 && slip > 0);
  r.framing = {
    x: 0,
    y: 0,
    zoom: 0.33,
    ground: 260,
    safeTop: 72,
    subjectTop: 83,
    subjectZoom: 0.66,
  };
  cinema.draw(r, s, 6);
  assert.equal(u.uLamp[3], wide * 2);
  for (const version of [7, 8, 9]) {
    s.contentVersion = version;
    cinema.draw(r, s, 6);
    assert.equal(u.uLamp[3], 0);
    assert.equal(u.uPicture[3], slip);
  }
  s.contentVersion = 10;
  r.reduced = true;
  cinema.draw(r, s, 6);
  assert.equal(u.uLamp[3], 0);
  assert.equal(u.uPicture[3], 0);
  assert.equal(u.uStock[0], 0);
  r.reduced = false;
  s.phaseTime = 1.44;
  s.crew = passGate(crew, 1.25, true, 0.5);
  cinema.draw(r, s, 6);
  assert.equal(u.uLamp[3], 0);
  assert.ok(u.uPicture[2] > 0);
  assert.ok(cinema.view.getChildByLabel('tomato')?.visible);
});
