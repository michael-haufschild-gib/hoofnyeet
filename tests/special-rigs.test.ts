import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { clock } from '../scripts/art/special/act-pipes.mjs';
import { radio } from '../scripts/art/special/act-racket.mjs';
import { glue } from '../scripts/art/special/act-wedlock.mjs';
import { writeRig } from '../scripts/art/special/skeleton.mjs';

const shows = { clock, radio, glue };

void test('an act that borrows a drawing from an earlier act still prints the rig the game ships', () => {
  for (const [id, acts] of Object.entries(shows)) {
    const saved = readFileSync(
      'assets/source-art/special/rigs/' + id + '.json',
      'utf8',
    );
    assert.equal(JSON.stringify(writeRig(id, acts)) + '\n', saved, id);
  }
});
