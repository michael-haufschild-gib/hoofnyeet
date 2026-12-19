import assert from 'node:assert/strict';
import test from 'node:test';
import { applyChallenge } from '../lib/game/catalogue/challenge-rules';
import { modifiers, relicById, synergies } from '../lib/game/content';
import * as runs from '../lib/game/run';

void test('buyable pairs become immediate bonuses after the first card is chosen', () => {
  const run = runs.newRun('tour', 152);
  run.status = 'pitstop';
  run.offers = ['ghostly', 'piano', 'confetti'];
  run.salvage = 90;
  const before = structuredClone(run);
  const offer = runs.pitOffer(run, 'piano');
  assert.deepEqual(offer.gained, []);
  assert.deepEqual(offer.lost, []);
  assert.deepEqual(
    offer.partners.map(({ card, pair }) => [card, pair.id]),
    [
      ['confetti', 'recital'],
      ['ghostly', 'haunted-encore'],
    ],
  );
  assert.deepEqual(run, before);
  assert.equal(runs.takeRelic(run, 'confetti'), true);
  const paid = runs.pitOffer(run, 'piano');
  assert.deepEqual(
    paid.gained.map((pair) => pair.id),
    ['recital'],
  );
  assert.deepEqual(
    paid.partners.map((p) => p.card),
    ['ghostly'],
  );
  assert.equal(runs.buyEquipment(run, 'piano'), true);
  assert.deepEqual(paid.gained, synergies(runs.items(run)));
  assert.equal(run.salvage, 0);
});

void test('one flap previews measure real gravity without promising impossible bonuses', () => {
  const run = runs.newRun('tour', 7, false, undefined, 'one-flap');
  run.passives = ['confetti', 'feather', 'eyes', 'beans'];
  run.offers = ['wings', 'acrobat', 'piano'];
  const standard = runs.pitOffer({ ...run, rules: 'standard' }, 'acrobat');
  assert.deepEqual(
    standard.gained.map((pair) => pair.id),
    ['organ-applause'],
  );
  assert.deepEqual(runs.pitOffer(run, 'acrobat').gained, []);
  assert.deepEqual(runs.pitOffer(run, 'piano').lost, []);
  const wings = runs.pitOffer(run, 'wings', 'eyes');
  assert.equal(wings.gained[0]?.effect, '8% less gravity');
  assert.match(wings.description, /8%/);
  assert.doesNotMatch(wings.description, /extra .*flap/i);
  const dropped = runs.pitOffer(run, 'wings', 'feather');
  assert.deepEqual(dropped.gained, []);
  assert.match(dropped.warning ?? '', /Featherweight fraud/);
  const before = modifiers(runs.items(run));
  run.status = 'pitstop';
  assert.equal(runs.takeRelic(run, 'wings', 'eyes'), true);
  const after = applyChallenge(modifiers(runs.items(run)), run.rules);
  assert.equal(after.maxFlaps, 1);
  assert.equal(after.gravity, before.gravity * 0.92);
});

void test('active offer previews account for the outgoing ability without a prompt', () => {
  const run = runs.newRun('tour', 29);
  run.passives = ['beans', 'ghostly'];
  run.offers = ['ghost', 'honk', 'piano'];
  const offer = runs.pitOffer(run, 'ghost');
  assert.equal(offer.description, relicById('ghost').description);
  assert.deepEqual(
    offer.gained.map((pair) => pair.id),
    ['haunted'],
  );
  assert.deepEqual(
    offer.lost.map((pair) => pair.id),
    ['gas-spring'],
  );
  assert.deepEqual(offer.partners, []);
  assert.equal(offer.warning, undefined);
});

void test('a one-flap rack never promotes an unavailable ovation to a buyer', () => {
  const run = runs.newRun('tour', 1, false, undefined, 'one-flap');
  run.offers = ['acrobat', 'confetti', 'piano'];
  assert.deepEqual(runs.pitOffer(run, 'acrobat').partners, []);
  assert.deepEqual(
    runs.pitOffer(run, 'confetti').partners.map((p) => p.card),
    ['piano'],
  );
  run.passives = ['acrobat', 'confetti', 'magnet', 'eyes'];
  assert.deepEqual(runs.pitOffer(run, 'piano', 'confetti').lost, []);
  assert.match(relicById('discount').description, /equipment|shop/i);
  assert.match(relicById('honey').description, /ring/i);
});

void test('one-flap swaps warn only when a choice would strand wings, without advertising an unattainable bonus', () => {
  const run = runs.newRun('tour', 42, false, undefined, 'one-flap');
  run.passives = ['wings', 'feather', 'eyes', 'beans'];
  const loss = runs.pitOffer(run, 'piano', 'feather');
  assert.deepEqual(
    loss.lost.map((p) => p.effect),
    ['8% less gravity'],
  );
  assert.match(loss.warning ?? '', /wings do nothing/);
  const remove = runs.pitOffer(run, 'piano', 'wings');
  assert.equal(remove.warning, undefined);

  run.passives[1] = 'piano';
  const unrelated = runs.pitOffer(run, 'acrobat', 'beans');
  assert.equal(unrelated.warning, undefined);
  const equipped = runs.pitOffer(run, 'wings');
  assert.doesNotMatch(equipped.description, /8%|extra panic flaps/);
  assert.match(equipped.description, /wings do nothing/);
  const rescue = runs.pitOffer(run, 'feather', 'piano');
  assert.deepEqual(
    rescue.gained.map((p) => p.effect),
    ['8% less gravity'],
  );
  assert.equal(rescue.warning, undefined);
});

void test('a free slot always keeps the equipped partner, even if a stale swap names it', () => {
  const run = runs.newRun('tour', 9, false, undefined, 'one-flap');
  run.status = 'pitstop';
  run.passives = ['feather'];
  run.offers = ['wings'];
  const preview = runs.pitOffer(run, 'wings', 'feather');
  assert.equal(runs.takeRelic(run, 'wings', 'feather'), true);
  assert.deepEqual(run.passives, ['feather', 'wings']);
  assert.deepEqual(
    preview.gained.map((p) => p.effect),
    ['8% less gravity'],
  );
  assert.equal(preview.warning, undefined);
});

void test('the rack and its click handler offer swaps only for a new passive on a full loadout', () => {
  const run = runs.newRun('tour', 17);
  run.passives = ['feather', 'confetti', 'eyes'];
  assert.deepEqual(runs.pitOffer(run, 'wings').replacements, []);
  run.passives.push('beans');
  assert.deepEqual(runs.pitOffer(run, 'wings').replacements, run.passives);
  assert.deepEqual(runs.pitOffer(run, 'beans').replacements, []);
  assert.deepEqual(runs.pitOffer(run, 'ghost').replacements, []);
});
