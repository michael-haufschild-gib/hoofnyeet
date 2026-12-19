import test from 'node:test';
import assert from 'node:assert/strict';
import { theatre, stageNodes } from './sideshow-stage';

void test('the vat slurps up the brush or spits Tacky out, still held by a thread of glue', () => {
  const { play, part, r } = theatre('glue');
  play('miss');
  assert.equal(part('brush').visible, true);
  assert.ok(part('gecko').height < 40);
  play('catch');
  assert.ok(part('gecko').y < part('vat').y - 50);
  assert.ok(part('bond').height > 27);
  assert.equal(part('squeezer').visible, false);
  play('duet');
  assert.equal(part('squeezer').visible, true);
  play('stampede');
  assert.equal(part('flytrap').visible, true);
  r.budget.density = 0.55;
  play('stampede');
  assert.equal(part('flytrap').visible, false);
});

void test('the groom can jump from his coffin, catch the bouquet and get buried again in cake', () => {
  const { play, part } = theatre('chapel');
  play('catch');
  assert.ok(part('bear').y < part('coffin').y - 24);
  assert.equal(part('wilt').visible, false);
  play('duet');
  assert.equal(part('wilt').visible, true);
  play('stampede');
  assert.equal(part('band').visible, true);
  play('miss');
  assert.equal(part('tiers').visible, true);
  assert.ok(part('bear').height < 30);
});

void test('blood pays better than gold and on a duet the safe sends a vein inspector', () => {
  const { play, part } = theatre('vault');
  play('miss');
  assert.equal(part('bullion').visible, true);
  assert.equal(part('aorta').visible, false);
  play('catch');
  assert.equal(part('aorta').visible, true);
  assert.ok(part('aorta').x > part('safe').x + 36);
  assert.equal(part('leech').visible, false);
  play('duet');
  assert.equal(part('leech').visible, true);
  play('stampede');
  assert.equal(part('bloodbag').visible, true);
});

void test('Dead Air pops a skull or gives the pirate a hot mic', () => {
  const { play, part } = theatre('radio');
  play('miss');
  assert.equal(part('skull').visible, true);
  play('catch');
  assert.ok(part('macaw').visible && !part('skull').visible);
  assert.equal(part('mic').visible, false);
  play('duet');
  assert.ok(part('mic').visible && part('mic').x < part('macaw').x);
  play('stampede');
  assert.equal(part('record').visible, true);
});

void test('a duetting sock gets its first spur, a missed hatch gets fried', () => {
  const { play, part } = theatre('hatchery');
  play('miss');
  assert.equal(part('yolk').visible, true);
  assert.equal(part('sock').visible, false);
  play('catch');
  assert.ok(part('sock').visible && !part('spur').visible);
  play('duet');
  assert.ok(part('spur').visible && part('spur').x > part('sock').x);
  play('stampede');
  const eggs = stageNodes(part('hatchery')).filter(
    (n) => n.label === 'bootegg' && n.visible,
  );
  assert.equal(eggs.length, 2);
  assert.ok(eggs.every((n) => Math.abs(n.x) > 52));
});

void test('Uranus shits out a meteor, Major Wipe or a suspiciously intact cob', () => {
  const { play, part } = theatre('uranus');
  play('miss');
  assert.ok(part('meteor').visible && !part('tissue').visible);
  play('catch');
  assert.ok(part('tissue').visible && !part('corn').visible);
  play('duet');
  assert.ok(part('corn').visible && part('corn').x < part('tissue').x);
  play('stampede');
  assert.equal(part('turd').visible, true);
});
