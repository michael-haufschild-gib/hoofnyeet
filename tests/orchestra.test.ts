import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics } from '../lib/game/crash';
import { Act, point } from '../lib/game/crash/comedy/act';
import { PROGRAMME } from '../lib/game/crash/comedy/director';
import type { Bit } from '../lib/game/crash/comedy/playbill';
import { COMPANY } from '../lib/game/catalogue/encores/company';
import { companySheets, guestSheets, sheets } from '../lib/game/renderer/atlas';
import { matinee } from './support/act';

void test('the programme names one hundred different acts rather than alternate outfits or names', () => {
  const names = new Set(PROGRAMME.map((b) => b.name));
  const pieces = new Set(PROGRAMME.map((b) => b.play));
  assert.equal(names.size, PROGRAMME.length);
  assert.equal(pieces.size, PROGRAMME.length);
  assert.ok(PROGRAMME.length >= 100);
  for (const moment of ['sprint', 'air', 'roll', 'skid', 'stop']) {
    const n = PROGRAMME.filter((b) =>
      b.moments.some((m) => m === moment),
    ).length;
    assert.ok(n >= 8, moment + ' only has ' + n);
  }
});

void test('no optional atlas can overwrite a dancer or replace a local guest', () => {
  const owners = new Map<string, string>();
  for (const [sheet, frames] of Object.entries({ ...sheets, ...guestSheets }))
    for (const key of Object.keys(frames)) {
      assert.equal(
        owners.get(key),
        undefined,
        key + ' occurs on multiple sheets, including ' + sheet,
      );
      owners.set(key, sheet);
    }
  for (const [name, spec] of Object.entries(COMPANY)) {
    assert.deepEqual(Object.keys(companySheets[name] ?? {}), spec.cells);
    assert.equal(new Set(spec.cells).size, 6);
    for (const key of spec.cells)
      assert.equal(owners.get(key), 'understudies', key);
  }
});

function run(number: Bit, index: number, crowded: boolean) {
  const scene = matinee(613942 + index * 73);
  const { a, stage, actors, until, log } = scene;
  const lead = stage.focus;
  try {
    const v = number.moments.includes('sprint') ? 61 : 16;
    if (crowded) {
      for (let i = 0; i < 79; i++)
        a.toss(
          i % 2 ? 'cheese' : 'donut',
          { x: (((i * 73) % 19) - 9) * 83, y: -164 - Math.floor(i / 19) * 92 },
          48,
          [2, -3],
        );
      lead.setLinvel({ x: v, y: -2 }, true);
    }
    const act = new Act({ stage, log, calls: a.calls, roll: a.roll });
    const seen = new Set<string>();
    for (const p of actors()) seen.add(p.part);
    const before = seen.size;
    number.play(act);
    let beats = 0;
    for (let i = 0; i < 27; i++) {
      until((i + 1) / 10);
      for (const p of actors()) {
        const { x, y } = point(p);
        assert.ok(
          Number.isFinite(x) && Number.isFinite(y),
          number.name + ' lost ' + p.part,
        );
        seen.add(p.part);
      }
      assert.ok(stage.pieces.size <= 80, number.name + ' body leak');
      assert.equal(
        stage.pieces.get(lead.handle)?.body,
        lead,
        number.name + ' retired a rider',
      );
      beats += log.sketches?.length ?? 0;
    }
    return seen.size > before || beats > 0;
  } finally {
    scene.dispose();
  }
}

void test('every routine acts on its own, and survives a full stage which retires its props mid-performance', async () => {
  await initPhysics();
  const at = Object.getOwnPropertyDescriptor(Array.prototype, 'at');
  try {
    Reflect.deleteProperty(Array.prototype, 'at');
    for (const [i, b] of PROGRAMME.entries()) {
      assert.equal(run(b, i, false), true, b.name + ' missed every cue');
      assert.equal(run(b, i, true), true, b.name + ' missed a packed stage');
    }
  } finally {
    if (at) Object.defineProperty(Array.prototype, 'at', at);
  }
});
