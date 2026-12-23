import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Mesh, Texture, TextureSource } from 'pixi.js';
import { leadMix } from '../lib/game/audio/mix/leads';
import { lastTake } from '../lib/game/audio/mix/strike';
import { eventAudio, gentleSound } from '../lib/game/catalogue/audio-assets';
import { TABLE } from '../lib/game/catalogue/encores/pinball';
import { createGame, type GameEvent } from '../lib/game/game-state';
import {
  CUE,
  havoc,
  lips,
  remark,
  victimAudio,
  type Speech,
} from '../lib/game/mayhem/lines';
import { Troupe } from '../lib/game/mayhem/puppet';
import { VENUES, type Stop } from '../lib/game/mayhem/route';
import { reap, strafe } from '../lib/game/mayhem/toll';
import { rooftops } from './support/rooftops';
import { studio } from './support/studio';

interface Print {
  id: string;
  prompt: string;
  duration: number;
}
const prints: Print[] = JSON.parse(
  readFileSync('public/audio/manifest.json', 'utf8'),
).artifacts;

/** Bare words, without stage directions or punctuation. */
function words(text: string) {
  return text
    .replace(/\[[^\]]*\]/g, ' ')
    .toLowerCase()
    .replace('666', 'six six six')
    .replace(/[^a-z ]/g, '')
    .split(' ')
    .filter(Boolean)
    .join(' ');
}

void test('every victim says exactly what stands in the balloon before it closes', () => {
  const heard = new Set<string>();
  for (const venue of VENUES)
    for (let slot = 0; slot < 40; slot++) {
      const { text, take } = remark({ venue, slot }, 719);
      const print = prints.find((p) => p.id === take);
      if (!print) assert.fail('No recording of ' + take);
      assert.equal(words(print.prompt), words(text), take);
      assert.ok(print.duration > 0.4 && print.duration < 2.8, take);
      heard.add(take);
    }
  assert.deepEqual(heard, new Set(victimAudio));
});

/** In the air, or as a wreck on the crash clock. */
function trip(hz: number, wreck?: (time: number) => object) {
  const { s, events } = rooftops(hz, (now) => {
    if (!wreck) return strafe(now);
    const { time, x: focusX, y: focusY, vx: velocityX } = now;
    reap(now, { time, focusX, focusY, velocityX, ...wreck(time) });
  });
  const lines = events.filter((e) => e.sound?.startsWith('line-'));
  const hits = (s.toll?.stops ?? []).flatMap(({ slot, venue, hit }) =>
    hit && hit.at + CUE < 5.9 ? [{ slot, venue, at: hit.at }] : [],
  );
  return { lines, hits };
}

void test('each victim speaks once, just after the crash, in the air and in the wreck alike', () => {
  for (const wreck of [undefined, () => ({})])
    for (const hz of [60, 240]) {
      const { lines, hits } = trip(hz, wreck);
      assert.ok(hits.length >= 2);
      assert.equal(lines.length, hits.length);
      for (const [i, hit] of hits.entries()) {
        const line = lines[i];
        assert.equal(line?.sound, remark(hit, 719).take);
        const late = (line?.at ?? 0) - hit.at - CUE;
        assert.ok(late > -0.001 && late < 0.02, String(late));
      }
      assert.equal(new Set(lines.map((e) => e.id)).size, lines.length);
    }
});

void test('a victim stays quiet behind the pinball machine and never catches up on it later', () => {
  const free = trip(120, () => ({}));
  const first = free.lines[0]?.at ?? 0;
  const table = { pinball: { shots: [] } };
  const busy = trip(120, (time) => ({
    time: TABLE.enter + 0.2,
    show: time < first + 0.3 ? table : undefined,
  }));
  assert.deepEqual(
    busy.lines.map((e) => e.sound),
    free.lines.slice(1).map((e) => e.sound),
  );
});

void test('a remark is a lead over the debris, stays out of Gentle and has no substitute', async (t) => {
  const { audio, context } = await studio();
  t.after(() => audio.dispose());
  await audio.prepareLevel('farm', false);
  const say = (sound: string): GameEvent => ({
    kind: 'crunch',
    sound,
    x: 0,
    y: 0,
    value: 0.95,
    foley: true,
  });
  const before = context.starts.length;
  audio.event(say('line-lemonade-1'));
  assert.equal(context.starts.length, before, 'a cold line stays silent');
  assert.deepEqual(eventAudio(say('line-lemonade-1')), ['line-lemonade-1']);
  assert.equal(gentleSound('line-lemonade-1'), undefined);
  assert.ok((lastTake('line-lemonade-1')?.priority ?? 0) > 3);

  const dips: number[] = [];
  const track = (id: 'woodbreak' | 'solo-cow-1', priority: number) => ({
    id,
    priority,
    at: 0,
    until: 2,
    end: 2,
    gain: {
      gain: { value: 1, setTargetAtTime: (v: number) => dips.push(v) },
    } as unknown as GainNode,
  });
  const stage = [track('woodbreak', 0), track('solo-cow-1', 4)];
  leadMix(
    { version: 11, values: () => stage.values() },
    { ...track('woodbreak', 3.4), id: 'line-tree-1', at: 1 },
    false,
  );
  assert.deepEqual(dips, [0.4]);
});

const at = (venue: Stop['venue']): Stop => ({
  slot: 2,
  x: 0,
  venue,
  sky: false,
});

void test('the mouth moves with the words, from the cue until the recording ends', () => {
  for (const venue of VENUES) {
    const stop = at(venue);
    const print = prints.find((p) => p.id === remark(stop, 719).take);
    const shape = (t: number) => lips(stop, 719, CUE + t)?.open;
    assert.equal(shape(-0.02), undefined, venue);
    assert.equal(shape((print?.duration ?? 0) + 0.1), undefined, venue);
    const open = Array.from({ length: 10 }, (_, i) => shape(0.02 + i * 0.04));
    assert.ok(
      open.every((n) => n !== undefined && n >= 0 && n <= 1),
      venue,
    );
    assert.ok(new Set(open).size > 4, venue);
  }
});

void test('only the speaker mouths the words, unless the wreck is a choir', () => {
  const source = new TextureSource({ width: 400, height: 400 });
  const texture = new Texture({ source });
  const moved = (drawing: string, choir: boolean) => {
    const troupe = new Troupe({ [drawing]: texture }, 'test');
    const pose = { x: 0, y: 0, size: 100, lean: 0, squash: 1, t: 1, mood: 1 };
    const shape = (speech: Speech) => {
      troupe.begin();
      troupe.print(drawing, { ...pose, speech });
      troupe.end();
      const [doll] = troupe.view.children;
      if (!(doll instanceof Mesh)) assert.fail('Nobody on stage');
      return Float32Array.from(doll.geometry.getBuffer('aPosition').data);
    };
    const head = [0.5, 0.19] as const;
    const shut = shape({ head, open: 0, choir });
    const wide = shape({ head, open: 1, choir });
    troupe.dispose();
    const xs = Array.from(shut.keys())
      .filter((i) => i % 2 && Math.abs((wide[i] ?? 0) - (shut[i] ?? 0)) > 1e-4)
      .map((i) => (shut[i - 1] ?? 0) + 0.5);
    return [Math.min(...xs), Math.max(...xs)] as const;
  };
  const [left, right] = moved('mayhem-church-ruin', false);
  assert.ok(left > 0.4 && right < 0.75, [left, right].join());
  const [first, last] = moved('mayhem-church-ruin', true);
  assert.ok(first < 0.35 && last > 0.8, [first, last].join());
});

void test('only the sounds of the next building are fetched, one time, and never in Gentle', async () => {
  for (const gentle of [false, true]) {
    const { audio, tracks } = await studio();
    try {
      audio.gentle = gentle;
      await audio.prepareLevel('farm', false, undefined, undefined, undefined, {
        mode: 'quick',
        equipment: ['spring'],
      });
      const s = createGame();
      Object.assign(s, { phase: 'flight', contentVersion: 11, seed: 719 });
      const stops = [
        { slot: 0, x: 2500, venue: 'tree', sky: false },
        { slot: 1, x: 5600, venue: 'geese', sky: true },
      ] as const;
      const toll = { from: 0, x: 0, at: 0, blast: -1, dead: [] };
      for (const booked of [[], stops.slice(0, 1), stops, stops]) {
        s.toll = { ...toll, stops: booked };
        audio.tick(s);
      }
      const fetched = tracks.filter((id) => /^(?:line|havoc)-/.test(id));
      assert.deepEqual(
        fetched,
        gentle
          ? []
          : stops.flatMap((stop) => [havoc(stop), remark(stop, 719).take]),
      );
    } finally {
      audio.dispose();
    }
  }
});
