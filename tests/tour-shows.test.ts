import assert from 'node:assert/strict';
import test from 'node:test';
import { anatomy, road, sole, theatre, venues } from './tour-stage';

void test('eighteen guests lose control of their own luggage and reveal the local prop on the punchline', (t) => {
  assert.equal(venues.length, 18);
  for (const id of venues) {
    const { draw, actor, actors, kit, front } = theatre(t, id);
    draw('guest', 0.75);
    const beginning = actor(kit.guest);
    assert.ok(Math.abs(sole(beginning)) <= 2, id + ' guest walks off the road');
    const start = actor(kit.cargo).y;
    assert.equal(
      actors().some((n) => n.texture.label === kit.prop),
      false,
      id + ' early prize',
    );
    draw('guest', 2.7);
    assert.ok(
      Math.abs(actor(kit.cargo).y - start) > 12,
      id + ' cargo stayed still',
    );
    assert.ok(
      front.context.instructions.length > 0,
      id + ' no contact line work',
    );
    draw('guest', 4.7);
    assert.ok(actor(kit.prop).height > 32, id + ' unreadable prize');
    const final = actor(kit.guest);
    assert.ok(sole(final) < 0.01, id + ' final pose below ground');
    assert.ok(
      actors().some((n) => anatomy.test(n.texture.label ?? '')),
      id + ' missing slapstick',
    );
    assert.ok(actors().every((n) => n.label.startsWith('sideshow-')));
  }
});

void test('the cork inflates the fish, butter flattens the waiter and the truffle outgrows the piglet', (t) => {
  const reef = theatre(t, 'reef');
  reef.draw('guest', 0.75);
  const start = reef.actor('siren').width;
  reef.draw('guest', 2.5);
  assert.ok(reef.actor('siren').width > start * 1.26);
  reef.draw('guest', 4.8);
  assert.ok(reef.actor('siren').width < start * 0.8);
  const feast = theatre(t, 'feast');
  feast.draw('guest', 2.5);
  const tray = feast.actor('gravy');
  assert.ok(tray.height < tray.width / 2 && Math.abs(sole(tray)) < 2);
  assert.ok(feast.actor('butter').y < tray.y);
  const age = theatre(t, 'jurassic');
  age.draw('guest', 0.75);
  assert.ok(age.actor('truffle').height < age.actor('hamlet').height);
  age.draw('guest', 2.6);
  assert.ok(age.actor('truffle').height > age.actor('hamlet').height * 1.5);
});

void test('the roses abduct the conductor, the friar fizzes up and the clock inverts its owner', (t) => {
  const opera = theatre(t, 'opera');
  opera.draw('guest', 2.6);
  assert.ok(sole(opera.actor('vibrato')) < -27);
  assert.ok(opera.actor('rose').y < opera.actor('vibrato').y);
  const gut = theatre(t, 'gut');
  gut.draw('guest', 2.6);
  assert.ok(gut.actor('friar').height > 120);
  gut.draw('guest', 4.7);
  assert.ok(gut.actors().filter((n) => n.texture.label === 'germ').length >= 2);
  const clock = theatre(t, 'clock');
  clock.draw('guest', 2.6);
  const owl = clock.actor('snooze');
  assert.ok(Math.cos(owl.rotation) < -0.8 && sole(owl) < -10);
  clock.draw('guest', 4.7);
  assert.ok(Math.cos(clock.actor('snooze').rotation) > 0.8);
});

void test('spectators keep both flanks clear, survive backward seeks and freeze after the quiet punchline', (t) => {
  for (const id of venues) {
    const { draw, arrival, actors, picture, pool, options, front } = theatre(
      t,
      id,
    );
    for (const seed of [31, 91, 125]) {
      arrival.seed = seed;
      for (const gentle of [false, true]) {
        options.gentle = options.reduced = gentle;
        const receipt = structuredClone(arrival);
        if (gentle) {
          draw('guest', 1.42);
          const held = picture();
          draw('guest', 2.7);
          assert.deepEqual(
            picture(),
            held,
            id + ' still frame drift during contact',
          );
        }
        draw('guest', 4.7);
        const result = picture();
        if (gentle) {
          draw('guest', 4.85);
          assert.deepEqual(picture(), result, id + ' quiet drift');
        }
        for (const age of [0.75, 1.65, 2.7, 4.7, 5.5]) {
          draw('guest', age);
          const row = actors();
          assert.ok(
            row.length >= 2 && row.length <= 14,
            id + ' actor count ' + row.length,
          );
          assert.ok(
            row.every(
              (n) =>
                Math.abs(n.x - road) < 330 &&
                n.y > -256 &&
                n.y < 0 &&
                n.alpha >= 0 &&
                n.alpha <= 1 &&
                n.width > 0,
            ),
            id + ' actor bounds',
          );
          if (gentle)
            assert.ok(
              row.every((n) => !anatomy.test(n.texture.label ?? '')),
              id + ' exposed anatomy',
            );
          const b = front.getLocalBounds();
          assert.ok(
            !b.width ||
              (b.minX > road - 400 &&
                b.maxX < road + 400 &&
                b.minY > -280 &&
                b.maxY < 40),
            id + ' spilled ink',
          );
        }
        draw('guest', 4.7);
        assert.deepEqual(picture(), result, id + ' guest seek ' + seed);
        assert.deepEqual(arrival, receipt);
        draw('guest', 6.21);
        assert.equal(pool.visible, 0);
      }
    }
    options.left = road + 980;
    options.right = road + 1650;
    draw('guest', 2.7);
    assert.equal(pool.visible, 0);
    assert.equal(front.context.instructions.length, 0, id + ' offscreen ink');
  }
});

void test('the supporting cast uses measured local art on the opposite side, then clears on legacy footage', (t) => {
  for (const id of venues) {
    const { arrival, kit, draw, actors, actor, picture, pool, back, options } =
      theatre(t, id);
    const variations = new Set<string>();
    for (const seed of [4, 31, 91]) {
      arrival.seed = seed;
      for (const gentle of [false, true]) {
        options.gentle = options.reduced = gentle;
        draw('guest', 1.2);
        const host = actor(kit.guest).x;
        draw('encore', 1.2);
        const stage = actor(kit.stage);
        assert.ok(
          (stage.x - road) * (host - road) < 0,
          id + ' crowded the same flank',
        );
        assert.ok(
          stage.width >= 90 && actor(kit.bonus).width > 40,
          id + ' no second act',
        );
        if (id !== 'opera')
          assert.ok(Math.abs(sole(stage)) < 4, id + ' ungrounded machine');
        const before = structuredClone(arrival);
        draw('encore', 3.9);
        const expected = picture();
        if (gentle) {
          draw('encore', 4.3);
          assert.deepEqual(picture(), expected, id + ' rest moved');
        }
        for (const age of [1.2, 2.52, 3.9, 5.18]) {
          draw('encore', age);
          const row = actors();
          assert.ok(
            row.length >= 2 && row.length <= 25,
            id + ' wrong cast size ' + row.length,
          );
          assert.ok(
            row.every(
              (p) =>
                p.label.startsWith('encore-') &&
                Number.isFinite(p.x + p.y) &&
                p.width > 0,
            ),
          );
          if (gentle)
            assert.ok(
              row.every((n) => !anatomy.test(n.texture.label ?? '')),
              id + ' anatomy leaked',
            );
          const bounds = back.getLocalBounds();
          assert.ok(
            bounds.width > 0 &&
              bounds.width < 445 &&
              bounds.maxY < 32 &&
              bounds.minY > -310,
          );
        }
        if (!gentle)
          variations.add(
            actors()
              .map((n) => n.label)
              .join(','),
          );
        draw('encore', 3.9);
        assert.deepEqual(picture(), expected, id + ' rewind lost actor');
        assert.deepEqual(arrival, before);
      }
    }
    assert.equal(variations.size, 3, id + ' missing seeded ending');
    draw('encore', 6.01);
    assert.equal(pool.visible, 0);
    arrival.encore = undefined;
    draw('encore', 3.9);
    assert.equal(pool.visible, 0);
    assert.equal(back.context.instructions.length, 0);
  }
});

void test('a successful flush extracts a head, a dinner sprouts wings and the volcano hatches a brood', (t) => {
  const throne = theatre(t, 'reef');
  throne.draw('encore', 2.7);
  const low = throne.actor('plunger').y;
  throne.draw('encore', 3.9);
  assert.ok(throne.actor('plunger').y < low - 60);
  assert.ok(throne.actor('offended-head').y < throne.actor('drain').y - 20);
  const platter = theatre(t, 'feast');
  platter.draw('encore', 3.9);
  const lid = platter.actor('cloche');
  assert.ok(
    platter.actor('wing-left').x < lid.x &&
      platter.actor('wing-right').x > lid.x,
  );
  const size = lid.width;
  platter.draw('encore', 5.18);
  assert.ok(platter.actor('cloche').width < size * 0.5);
  assert.ok(platter.actor('cranberry').width > 100);
  const brood = theatre(t, 'jurassic');
  const count = () =>
    brood.actors().filter((s) => s.texture.label === 'eggling').length;
  brood.draw('encore', 1.25);
  assert.equal(count(), 1);
  brood.draw('encore', 5.18);
  assert.equal(count(), 3);
});

void test('the masked soloist takes a bow, the font foams and the pendulum wanders off', (t) => {
  const opera = theatre(t, 'opera');
  opera.draw('encore', 3.9);
  assert.ok(opera.actor('skeletal-torso').y < 0);
  assert.ok(opera.actor('mask').y < opera.actor('skeletal-torso').y);
  opera.draw('encore', 5.2);
  assert.ok(opera.actor('bouquet').width > 39);
  const font = theatre(t, 'gut');
  font.draw('encore', 2.75);
  const soaked = font.actor('onion').y;
  font.draw('encore', 3.9);
  assert.ok(font.actor('onion').y < soaked - 43);
  font.draw('encore', 5.2);
  assert.ok(
    font.actors().filter((n) => n.texture.label === 'germ').length >= 2,
  );
  const timer = theatre(t, 'clock');
  timer.draw('encore', 1.9);
  const start = timer.actor('pendulum').x;
  timer.draw('encore', 5.2);
  assert.ok(Math.abs(timer.actor('pendulum').x - start) > 69);
  assert.equal(
    timer
      .actors()
      .filter((n) => n.texture.label === 'skeletal-front-leg-straight').length,
    2,
  );
});
