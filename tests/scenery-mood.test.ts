import assert from 'node:assert/strict';
import test from 'node:test';
import { theatre } from './support/theatre';

void test('a night round relights the painted print and tints the plain sprite when the effect is off', (t) => {
  const { r, s, paper, stage, vector } = theatre(t);
  s.phase = 'runup';
  s.world = 'office';
  const book = (hour: 'day' | 'midnight') => {
    s.bill = { opening: 'solar', apex: 'rally', finale: 'opera', hour };
    stage.draw(s);
  };
  book('midnight');
  assert.equal(stage.view.visible, true);
  assert.equal(vector('uGlow')[3], 1);
  const [red = 1, , blue = 0] = vector('uHigh');
  assert.ok(red < blue / 2, 'the night sky is blue');
  s.world = 'noon';
  stage.draw(s);
  assert.ok((vector('uHigh')[0] ?? 0) > red * 2, 'the sun never sees midnight');
  book('day');
  assert.equal(stage.view.visible, false);
  assert.equal(vector('uGlow')[3], 0);
  assert.equal(paper.tint, 0xffffff);
  s.world = 'office';
  r.reduced = true;
  book('midnight');
  assert.equal(stage.view.visible, false);
  assert.ok(paper.tint >> 16 < (paper.tint & 255) / 2);
});
