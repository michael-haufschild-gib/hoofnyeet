import assert from 'node:assert/strict';
import test from 'node:test';
import { Texture } from 'pixi.js';
import { BoundSkin } from '../lib/game/art/spine/skin';
import { SkeletonPose } from '../lib/game/art/spine/skeleton';
import { WORLDS } from '../lib/game/content';
import { Puppet } from '../lib/game/special/puppet';
import {
  bookSpecial,
  scoreFor,
  type Score,
} from '../lib/game/special/repertory';
import quiet from '../lib/game/special/quiet.json';
import retakes from '../lib/game/special/retakes.json';

const alternates = new Set(quiet);
const texture = (label: string) =>
  new Texture({ label, source: Texture.WHITE.source });

void test('the 78 stunts seek across costume changes on their original weighted joints in either direction', async () => {
  await Promise.all(WORLDS.map(({ id }) => bookSpecial(id)));
  const pages = [...WORLDS.map(({ id }) => id), 'air', 'ground'] as const;
  const swapped = new Set<string>(),
    takes = new Set<string>();
  let moves = 0;
  for (const page of pages) {
    const sheet = scoreFor(page);
    const layers = sheet?.skins[0]?.attachments;
    if (!sheet || !layers) assert.fail('No cast for ' + page);
    const puppet = new Puppet(sheet),
      rig = new SkeletonPose(sheet);
    const art: Record<string, Texture> = {};
    for (const layer of Object.values(layers)) {
      for (const { path } of Object.values(layer)) {
        if (!path) assert.fail('No atlas cell for ' + page);
        art[path] ??= texture(path);
        const key = path.slice(8);
        if (alternates.has(key)) {
          const slot = 'quiet-' + key;
          art[slot] ??= texture(slot);
        }
      }
    }
    try {
      for (const [track, cue] of Object.entries(sheet.marks)) {
        moves++;
        const row = { track, cue, page, rig };
        const slots: Score['animations'][string]['slots'] =
          sheet.animations[track]?.slots;
        if (!slots) assert.fail(track);
        const times = new Set<number>([0]);
        for (const cut of Object.values(slots)) {
          for (const frame of cut.attachment) {
            times.add(frame.time);
            if (frame.time > 0) times.add(frame.time - 0.0001);
          }
        }
        const ordered = Array.from(times).sort((a, b) => a - b);
        const poses = new Map<string, Float32Array>();
        for (const gentle of [false, true]) {
          if (gentle) ordered.reverse();
          for (const t of ordered) {
            puppet.draw(
              art,
              {
                row,
                t,
                ms: t * 1000 + cue.from,
                side: undefined,
                body: undefined,
              },
              gentle,
            );
            for (const { name } of sheet.slots) {
              const mesh =
                puppet.back.getChildByLabel('special-' + name) ??
                puppet.front.getChildByLabel('special-' + name);
              if (!(mesh instanceof BoundSkin)) assert.fail(name);
              const change: string | null | undefined = slots[
                name
              ]?.attachment.findLast((k) => k.time <= t)?.name;
              assert.equal(
                mesh.visible,
                !!change,
                track + ' ' + name + ' ' + t,
              );
              if (!change) continue;
              const path: string | undefined = layers[name]?.[change]?.path;
              if (!path) assert.fail(change);
              const alt: string = path.slice(8);
              const expected: string =
                gentle && alternates.has(alt) ? 'quiet-' + alt : path;
              assert.equal(
                mesh.texture.label,
                expected,
                track + ' ' + name + ' ' + t,
              );
              if (gentle && alternates.has(alt)) swapped.add(alt);
              if (Number(alt.split('-').pop()) >= 9) takes.add(path);
              const key: string = name + '-' + t;
              if (!gentle) poses.set(key, mesh.geometry.positions.slice());
              else
                assert.deepEqual(
                  mesh.geometry.positions,
                  poses.get(key),
                  track + ' ' + key,
                );
            }
          }
        }
      }
    } finally {
      puppet.destroy();
      for (const t of Object.values(art)) t.destroy(false);
    }
  }
  assert.equal(moves, 78);
  assert.deepEqual(swapped, alternates);
  assert.equal(takes.size, Object.keys(retakes).length * 3);
});
