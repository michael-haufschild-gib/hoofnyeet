import test from 'node:test';
import assert from 'node:assert/strict';
import { QuickDeck } from '../lib/game/catalogue/quick-play';
import { WORLDS } from '../lib/game/content';

function shelf() {
  const bag = new Map<string, string>();
  return {
    getItem: (key: string) => bag.get(key) ?? null,
    setItem: (key: string, text: string) => {
      bag.set(key, text);
    },
    bag,
  };
}

void test('refreshing and switching tabs still draws fresh worlds, powers and all three perks', () => {
  const memory = shelf();
  const openTab = new QuickDeck();
  openTab.remember(memory);
  let prior: string[] = [];
  let scene = '';
  for (let lap = 0; lap < 4; lap++) {
    const scenes = new Set();
    const powers = new Set();
    for (let i = 0; i < WORLDS.length; i++) {
      const tab = i % 2 ? openTab : new QuickDeck();
      if (tab !== openTab) tab.remember(memory);
      // Even a stuck entropy source shouldn't deal the same hand again.
      const deal = tab.draw(7);
      assert.notEqual(deal.world, scene);
      scene = deal.world;
      const kit = [...deal.passives, deal.ability];
      assert.equal(
        kit.some((id) => prior.includes(id)),
        false,
      );
      prior = kit;
      scenes.add(deal.world);
      powers.add(deal.ability);
      tab.played(deal);
      tab.played(deal);
    }
    assert.equal(scenes.size, WORLDS.length);
    assert.equal(powers.size, 12);
  }
  assert.equal(memory.bag.size, 1);
});

void test('cancelled draws, malformed history and denied persistence leave a usable in-memory bag', () => {
  const d = new QuickDeck();
  const memory = shelf();
  d.remember(memory);
  const expected = d.draw(75);
  assert.equal(memory.bag.size, 0);
  assert.deepEqual(d.draw(75), expected);
  d.remember({
    getItem: () => '[[null,{}],["not an ability"],[true]]',
    setItem: () => {
      throw new Error('Denied');
    },
  });
  assert.deepEqual(d.draw(75), expected);
  d.played(expected);
  const next = d.draw(75);
  assert.notEqual(next.world, expected.world);
  assert.notEqual(next.ability, expected.ability);
  assert.equal(
    next.passives.some((id) => expected.passives.includes(id)),
    false,
  );
});
