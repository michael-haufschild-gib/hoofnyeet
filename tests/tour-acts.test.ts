import assert from 'node:assert/strict';
import test from 'node:test';
import { road, sole, theatre, venues } from './tour-stage';

void test('glue stretches a lizard, the groom dives into cake, and the leech fills the transfusion bag', (t) => {
  const glue = theatre(t, 'glue');
  glue.draw('guest', 0.85);
  const height = glue.actor('gecko').height;
  glue.draw('guest', 2.3);
  const taut = glue.actor('gecko');
  assert.ok(taut.height > height * 1.45);
  assert.ok(glue.actor('squeezer').y < taut.y - 65);
  glue.draw('guest', 4.65);
  assert.ok(glue.actor('gecko').height < height * 0.8);
  assert.ok(glue.actor('flytrap').y < glue.actor('gecko').y);

  const chapel = theatre(t, 'chapel');
  chapel.draw('guest', 2.5);
  const groom = chapel.actor('bear');
  assert.ok(Math.cos(groom.rotation) < -0.9 && sole(groom) < -24);
  const cake = chapel.actor('tiers');
  assert.ok(cake.height < cake.width / 2 && Math.abs(sole(cake)) < 2);
  chapel.draw('guest', 4.8);
  assert.ok(Math.cos(chapel.actor('bear').rotation) > 0.9);
  assert.ok(chapel.actor('band').y < chapel.actor('bear').y);

  const vault = theatre(t, 'vault');
  vault.draw('guest', 2.6);
  const peak = vault.actor('leech').height;
  assert.ok(peak > 125 && vault.actor('aorta').width < 50);
  vault.draw('guest', 4.8);
  assert.ok(
    vault.actor('bloodbag').height > 72 &&
      vault.actor('leech').height < peak / 2,
  );
});

void test('a parrot spits vinyl, a spur kicks a boot into existence and the roll flushes its lunch', (t) => {
  const radio = theatre(t, 'radio');
  radio.draw('guest', 2.7);
  const mic = radio.actor('mic').width;
  radio.draw('guest', 4.7);
  assert.ok(radio.actor('mic').width > mic * 1.6);
  assert.ok(Math.abs(radio.actor('record').x - radio.actor('macaw').x) > 49);

  const nest = theatre(t, 'hatchery');
  nest.draw('guest', 2.7);
  assert.ok(Math.abs(nest.actor('sock').rotation) > 0.7);
  nest.draw('guest', 4.2);
  assert.ok(nest.actor('bootegg').y < nest.actor('sock').y - 35);

  const loo = theatre(t, 'uranus');
  loo.draw('guest', 2.4);
  const paper = loo.actor('tissue');
  assert.ok(paper.height > paper.width * 2);
  loo.draw('guest', 4.7);
  assert.ok(loo.actor('turd').width > loo.actor('corn').width * 2);
});

void test('a glue vat grows hooves, a bouquet grows ribs, and the safe spits out a heart', (t) => {
  const glue = theatre(t, 'glue');
  glue.draw('encore', 2.7);
  const dip = glue.actor('brush').y;
  glue.draw('encore', 3.9);
  assert.ok(sole(glue.actor('vat')) < -30 && glue.actor('brush').y < dip - 36);
  const hooves = glue.actors().filter((s) => s.texture.label === 'straightLeg');
  assert.equal(hooves.length, 2);
  assert.ok(hooves.every((s) => Math.abs(sole(s)) < 2));

  const chapel = theatre(t, 'chapel');
  chapel.draw('encore', 3.9);
  const suit = chapel.actor('skeletal-torso').y;
  assert.ok(chapel.actor('wilt').y < suit && suit < chapel.actor('coffin').y);

  const vault = theatre(t, 'vault');
  vault.draw('encore', 1.2);
  const deposit = vault.actor('bullion').width;
  vault.draw('encore', 3.9);
  assert.ok(vault.actor('bullion').width < deposit / 2);
  assert.ok(
    vault
      .actors()
      .some(
        (s) =>
          s.texture.label === 'heart' &&
          s.width > 55 &&
          s.y < vault.actor('safe').y,
      ),
  );
});

void test('the bass shakes eyes loose, the yolk draws two femurs, and corn outruns the black hole', (t) => {
  const radio = theatre(t, 'radio');
  radio.draw('encore', 2.7);
  const small = radio.actor('skull').width;
  radio.draw('encore', 4.4);
  assert.ok(radio.actor('skull').width > small * 2);
  assert.equal(
    radio.actors().filter((s) => s.texture.label === 'eye').length,
    2,
  );

  const nest = theatre(t, 'hatchery');
  nest.draw('encore', 4.4);
  const guns = nest.actors().filter((s) => s.texture.label === 'bone');
  const egg = nest.actor('yolk');
  assert.equal(guns.length, 2);
  assert.ok(guns.some((s) => s.x < egg.x) && guns.some((s) => s.x > egg.x));

  const loo = theatre(t, 'uranus');
  loo.draw('encore', 2.7);
  const gulp = loo.actor('meteor').width;
  loo.draw('encore', 4.4);
  assert.equal(
    loo.actors().filter((s) => s.texture.label === 'corn').length,
    2,
  );
  loo.draw('encore', 5.2);
  assert.ok(loo.actor('meteor').width > gulp * 2);
});

void test('both new acts stay out of the centre at 15 Hz, including their air arcs and recoil', (t) => {
  for (const id of venues.slice(6)) {
    const { actors, draw, kit, arrival, options, ink } = theatre(t, id);
    const local = new Set<string>(Object.values(kit));
    for (const seed of [4, 31, 91]) {
      arrival.seed = seed;
      for (const quiet of [false, true]) {
        options.reduced = quiet;
        options.gentle = !quiet;
        options.density = quiet ? 0.35 : 1;
        for (let i = 0; i < 93; i++) {
          const age = i / 15;
          for (const show of ['guest', 'encore'] as const) {
            draw(show, age);
            const cast = actors();
            assert.ok(
              cast.length <= (quiet ? 8 : show === 'guest' ? 11 : 20),
              id + ' crowded the stage',
            );
            const strokes = ink.reduce(
              (n, g) => n + g.context.instructions.length,
              0,
            );
            assert.ok(
              strokes <= 34,
              id + ' overpainted ' + strokes + ' strokes',
            );
            for (const actor of cast) {
              if (!local.has(actor.texture.label ?? '')) continue;
              const at = id + ' ' + actor.label + ' at ' + age;
              assert.ok(sole(actor) < 0.01, at + ' sunk');
              const b = actor.getBounds();
              assert.ok(
                b.maxX < road - 64 || b.minX > road + 64,
                at + ' crossed centre',
              );
              assert.ok(
                b.minY > -250,
                at + ' taller than the reserved camera span',
              );
              if (age >= 1.1 && age < 5.35)
                assert.ok(
                  b.maxX <= road + 335 && b.minX >= road - 335,
                  at + ' left the reserved camera span',
                );
            }
          }
        }
      }
    }
  }
});
