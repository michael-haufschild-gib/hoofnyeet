import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as later } from 'node:timers/promises';
import { HorseAudio } from '../lib/game/audio';
import { createGame } from '../lib/game/game-state';
import { studio } from './support/studio';

void test('a silent game requests no device, music, effects or generated buffers', async (t) => {
  const unopened = new HorseAudio();
  t.after(() => unopened.dispose());
  unopened.music = false;
  unopened.effects = false;
  const probe = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  await unopened.unlock();
  await unopened.prepareLevel('farm', false);
  assert.equal(unopened.context,null);
  assert.equal(probe.mock.callCount(),0);

  const { audio, context, tracks } = await studio();
  t.after(() => audio.dispose());
  audio.music = false;
  audio.effects = false;
  const progress: number[] = [];
  await audio.prepareLevel('farm', false, v=>progress.push(v));
  await audio.prepareComedy(9);
  assert.deepEqual(progress,[1]);
  assert.deepEqual(tracks,[]);
  assert.deepEqual(context.frames,[]);
  assert.deepEqual(context.starts,[]);
});

void test('music only and effects only do not prepare the muted bus',async (t)=>{
  const { audio, context, tracks } = await studio();
  t.after(() => audio.dispose());
  audio.effects = false;
  await audio.prepareLevel('farm', false);
  await audio.prepareComedy(9);
  assert.deepEqual(tracks,['farm']);
  assert.equal(context.frames.length,5); // launch pluck and four score buffers
  const other = await studio();
  t.after(() => other.audio.dispose());
  other.audio.music = false;
  await other.audio.prepareLevel('moon',false);
  assert.ok(other.tracks.includes('splat'));
  assert.ok(!other.tracks.includes('moon'));
  assert.equal(other.context.starts.length,0);
  other.audio.music = true;
  const s = createGame();
  s.world = 'moon';
  s.phase = 'flight';
  other.audio.tick(s);
  for (let i=0;i<120&&other.context.starts.length<3;i++){
    await later(5);
    other.audio.tick(s);
  }
  assert.equal(other.context.starts.filter(source=>source.loop).length,3);
  assert.ok(other.tracks.includes('moon'));
});

void test('turning sound back on catches up on the current cast once and leaves clips independent', async (t) => {
  const {audio,context,tracks} = await studio();
  t.after(()=>audio.dispose());
  audio.music = false;
  audio.effects = false;
  await audio.prepareLevel('farm',false);
  await audio.prepareLevel('reef',false);
  assert.deepEqual(tracks,[]);
  const s = createGame();
  s.world='reef';
  s.phase='flight';
  audio.music = true;
  for (let i=0;i<120&&context.starts.length<3;i++){
    audio.tick(s);
    await later(5);
  }
  assert.equal(context.starts.filter(source=>source.loop).length,3);
  assert.deepEqual(tracks,[]);
  audio.effects = true;
  audio.tick(s);
  for(let i=0;i<120&&!tracks.includes('tissue-stretch');i++){
    await later(5);
    audio.tick(s);
  }
  assert.equal(tracks.filter(id=>id==='tissue-stretch').length,1);
  assert.ok(!tracks.includes('farm'));
  audio.effects=false;
  audio.music=false;
  tracks.length=0;
  await audio.prepare([{kind:'crunch',sound:'splat',x:0,y:0}],createGame());
  assert.ok(tracks.includes('farm')&&tracks.includes('splat'));
});
