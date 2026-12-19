import test from 'node:test';
import assert from 'node:assert/strict';
import { GRUDGES } from '../lib/game/data/grudges';
import { ringAt } from '../lib/game/catalogue/encores/banking';
import { initPhysics, type CrashWorld } from '../lib/game/crash';
import { eventObjective } from '../lib/game/catalogue/crowd-goals';
import { WORLDS, type WorldId } from '../lib/game/content';
import { STEP } from '../lib/game/simulation';
import { until, untilGold } from './support/encore';
import { drop } from './support/landing';

function liveBoss(world: WorldId, caught: boolean, version = 10) {
  return drop({ world, boss: true, version, seed: 10, catches: Number(caught) })
    .wreck;
}

function crowdTheBoss(arena: CrashWorld) {
  // Stepping the arena may add new cast members. Send only the original cast.
  const originals = Array.from(arena.pieces.values());
  const host = originals.find((p) => p.boss);
  if (!host) assert.fail('Missing machine');
  for (const piece of originals) {
    if (piece.boss || !piece.body.isValid()) continue;
    const pos = host.body.translation();
    piece.body.setTranslation({ x: pos.x - 1.7, y: pos.y }, true);
    piece.body.setLinvel({ x: 18, y: 0 }, true);
    piece.activated = true;
    for (let i = 0; i < 5; i++) arena.step(STEP);
  }
  return host.body.handle;
}

function checkDefeat(
  arena: CrashWorld,
  id: WorldId,
  host: number,
  aimed: boolean,
) {
  const hit = arena.snapshot();
  const cue = hit.carnage?.cues.find((c) => c.kind === 'boss');
  assert.equal(cue?.bodyId, host, id);
  assert.ok(hit.caption.startsWith(GRUDGES[id].defeat), id + ' ' + hit.caption);
  if (aimed) {
    assert.equal(hit.bossHit?.at, hit.show?.lastCall?.at, id);
    assert.equal(cue?.at, hit.show?.lastCall?.at, id);
  }
}

void test('the first crash hits once, then every required boss bounce fires a guest or volunteer', async () => {
  await initPhysics();
  for (const { id, act } of WORLDS) {
    const goal = eventObjective({
      stage: act * 3 + 2,
      campaign: 'classic',
      mode: 'tour',
      contentVersion: 10,
    });
    assert.equal(goal.bossHits, 1 + act);
    assert.equal(goal.crewSend, act > 0);
    const caught = act === 2;
    const arena = liveBoss(id, caught);
    try {
      const host = crowdTheBoss(arena);
      until(arena, 1.45);
      const waiting = arena.snapshot();
      assert.equal(waiting.bossHits, 1, id);
      assert.equal(
        waiting.carnage?.cues.some((c) => c.kind === 'boss'),
        act === 0,
        id,
      );
      if (act === 0) checkDefeat(arena, id, host, false);
      arena.action('primary');
      const sent = arena.snapshot();
      assert.ok(sent.show?.antics, id);
      assert.equal(sent.show.calls, 1, id);
      assert.equal(sent.show.volunteers, Number(!caught), id);
      assert.equal(
        sent.show.lastCall?.bossId,
        act === 0 ? undefined : host,
        id,
      );
      assert.equal(sent.bossHits, Math.min(2, goal.bossHits), id);
      assert.equal(
        sent.carnage?.cues.some((c) => c.kind === 'boss'),
        act !== 2,
        id,
      );
      if (act === 1) checkDefeat(arena, id, host, true);
      until(arena, sent.time + 0.17);
      arena.action('secondary');
      const machine = arena.pieces.get(host);
      if (!machine) assert.fail('Missing boss after delivery');
      assert.equal(machine.body.isKinematic(), act === 2, id);
      const boosted = arena.snapshot().show?.bank;
      assert.equal(boosted?.state, 'live', id);
      assert.ok((boosted?.paid ?? 0) > 0, id);
      until(arena, ringAt(sent.show.bank?.turn ?? 0));
      assert.equal(arena.snapshot().bossHits, sent.bossHits, id);
      arena.action('primary');
      const next = arena.snapshot();
      assert.equal(next.show?.calls, 2, id);
      assert.equal(
        next.show?.lastCall?.bossId,
        act === 2 ? host : undefined,
        id,
      );
      if (act === 2) checkDefeat(arena, id, host, true);
      until(arena, sent.time + 2);
      const end = arena.snapshot();
      assert.ok(machine.body.isDynamic(), id);
      assert.ok(!machine.body.collider(0).isSensor(), id);
      const wreckage = machine.body.collider(0).collisionGroups();
      const rider = arena.focus.collider(0).collisionGroups();
      assert.equal(wreckage & (rider >>> 16), 0, id);
      assert.equal(end.bossHits, goal.bossHits, id);
      assert.equal(
        end.carnage?.cues.filter((c) => c.kind === 'boss').length,
        1,
        id,
      );
    } finally {
      arena.dispose();
    }
  }
});

void test('saved v8 and v9 finales reserve only the last hit for a rider', async () => {
  await initPhysics();
  for (const version of [8, 9]) {
    const arena = liveBoss('moon', true, version);
    try {
      const host = crowdTheBoss(arena);
      untilGold(arena, 0);
      assert.equal(arena.snapshot().bossHits, 2);
      arena.action('primary');
      const sent = arena.snapshot();
      assert.equal(sent.show?.lastCall?.bossId, host);
      assert.equal(sent.bossHits, 3);
      until(arena, sent.time + 0.5);
      assert.ok(arena.pieces.get(host)?.body.isKinematic());
    } finally {
      arena.dispose();
    }
  }
});
