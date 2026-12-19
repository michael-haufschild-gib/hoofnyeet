import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { FoleyTape } from '../lib/game/audio/foley/acoustics';
import {
  FOLEY_AUDIO,
  FOLEY_SAMPLE_RATE as rate,
  isFoleyAudio,
  renderFoley,
  printFoley,
  type FoleyId,
} from '../lib/game/audio/foley';

// Keep the new four calls within their own budget alongside the weather bank.
const duet = {
  'foley-aria': [0.7, 0.74],
  'foley-reply': [0.35, 0.39],
  'foley-flub': [0.19, 0.23],
  'foley-gargle': [0.96, 1.02],
} satisfies Partial<Record<FoleyId, [number, number]>>;

// These are timings the visual jokes can count on when scheduling one shot.
const lengths: Record<FoleyId, [number, number]> = {
  ...duet,
  'foley-shutter': [0.22, 0.3],
  'foley-ray': [0.32, 0.38],
  'foley-return': [0.42, 0.48],
  'foley-cork': [0.29, 0.36],
  'foley-twang': [0.43, 0.55],
  'foley-thunder': [1.65, 2.15],
  'foley-crack': [0.12, 0.25],
  'foley-sizzle': [0.96, 1.05],
  'foley-flare': [0.29, 0.48],
  'foley-xray': [0.17, 0.33],
  'foley-tenor': [0.55, 0.87],
  'foley-oh': [0.38, 0.7],
  'foley-snort': [0.15, 0.36],
  'foley-raspberry': [0.55, 0.88],
  'foley-concertina': [0.58, 0.92],
};

function meter(pcm: Float32Array, from = 0, to = pcm.length / rate) {
  const window = pcm.subarray(Math.round(from * rate), Math.round(to * rate));
  let peak = 0,
    mean = 0,
    energy = 0,
    roughness = 0;
  let previous = window[0] ?? 0;
  for (const v of window) {
    mean += v;
    energy += v * v;
    peak = Math.max(peak, Math.abs(v));
    roughness += (v - previous) ** 2;
    previous = v;
  }
  return {
    peak,
    rms: Math.sqrt(energy / window.length),
    dc: Math.abs(mean / window.length),
    edge: Math.sqrt(roughness / energy),
  };
}

void test('the local sound bank rejects inherited keys and unrelated recorded effects', () => {
  assert.deepEqual(new Set(FOLEY_AUDIO), new Set(Object.keys(lengths)));
  assert.equal(FOLEY_AUDIO.length, Object.keys(lengths).length);
  for (const id of FOLEY_AUDIO) assert.equal(isFoleyAudio(id), true, id);
  for (const unknown of [
    undefined,
    '',
    'gallop',
    'stampede',
    'foley',
    'toString',
    '__proto__',
    'foley-constructor',
  ])
    assert.equal(isFoleyAudio(unknown), false, String(unknown));
});

void test('weather and theatrical voices fit a mobile mono cache with clean playable edges', () => {
  assert.equal(rate, 22050);
  const signatures = new Set<string>();
  let bytes = 0,
    duetBytes = 0;
  for (const id of FOLEY_AUDIO) {
    const track = renderFoley(id);
    const { pcm, sampleRate } = printFoley(id);
    if (Object.hasOwn(duet, id)) duetBytes += pcm.byteLength;
    else bytes += pcm.byteLength;
    assert.ok(
      Math.abs(pcm.length / sampleRate - track.length / rate) < 1.5 / rate,
      id + ' duration',
    );
    assert.equal(pcm[0], 0);
    assert.equal(pcm[pcm.length - 1], 0);
    assert.ok(
      Math.abs(meter(pcm).rms - meter(track).rms) < 0.003,
      id + ' voice changed level',
    );
    assert.ok(meter(pcm).peak < 0.61);
    const [min, max] = lengths[id],
      duration = track.length / rate;
    assert.ok(duration >= min && duration <= max, id + ' length ' + duration);
    const { peak, rms, dc } = meter(track);
    assert.ok(rms >= 0.065 && rms <= 0.158, id + ' RMS ' + rms);
    assert.ok(peak > 0.19 && peak <= 0.61, id + ' peak ' + peak);
    assert.ok(dc < 0.0001, id + ' DC ' + dc);
    assert.equal(track[0], 0, id);
    assert.equal(track[track.length - 1], 0, id);
    assert.ok(meter(track, 0, 0.016).peak > 0.009, id + ' late onset');
    assert.ok(meter(track, duration - 0.045).peak > 0.009, id + ' dead tail');
    const again = renderFoley(id);
    assert.notEqual(track.buffer, again.buffer);
    assert.deepEqual(track, again, id + ' changed between plays');
    signatures.add(createHash('sha256').update(track).digest('hex'));
  }
  assert.equal(signatures.size, FOLEY_AUDIO.length);
  assert.ok(bytes < 640 * 1024, bytes + ' cached bytes');
  assert.ok(duetBytes < 200 * 1024, duetBytes + ' extra bytes');
  assert.ok(bytes + duetBytes < 800 * 1024, 'combined foley bank too large');
});

void test('the shutter winds before it clacks and the cork and twang keep the top end soft', () => {
  const open = renderFoley('foley-shutter');
  const pop = renderFoley('foley-cork');
  const twang = renderFoley('foley-twang');
  assert.ok(meter(open, 0.17).peak > 1.12 * meter(open, 0, 0.107).peak);
  assert.ok(meter(pop, 0.06, 0.18).rms > 1.4 * meter(pop, 0, 0.045).rms);
  assert.ok(meter(twang, 0.26, 0.42).rms > 0.027);
  assert.ok(meter(open).edge < 0.46);
  assert.ok(meter(pop).edge < 0.24);
  assert.ok(meter(twang).edge < 0.17);
});

void test('splash and lightning leave room for the voice in a phone speaker', () => {
  assert.ok(meter(renderFoley('foley-crack')).edge < 0.71);
  assert.ok(meter(renderFoley('foley-sizzle')).edge < 0.92);
});

// Normalized autocorrelation over a short stationary section. A second peak at
// twice the period is outside these deliberately narrow register ranges.
function pitch(track: Float32Array, at: number, low: number, high: number) {
  const start = Math.round(at * rate);
  const width = Math.round(0.075 * rate);
  let confidence = 0,
    hz = 0;
  for (let lag = Math.floor(rate / high); lag <= Math.ceil(rate / low); lag++) {
    let a = 0,
      b = 0,
      ab = 0;
    for (let i = start; i < start + width; i++) {
      const left = track[i] ?? 0,
        right = track[i + lag] ?? 0;
      a += left * left;
      b += right * right;
      ab += left * right;
    }
    const correlation = ab / Math.sqrt(a * b);
    if (correlation > confidence) {
      confidence = correlation;
      hz = rate / lag;
    }
  }
  assert.ok(
    confidence > 0.46,
    'no pitched note at ' + at + 's, confidence ' + confidence,
  );
  return hz;
}

void test('the delayed thunderclap rolls into a descending brass note distinct from the sharp strike', () => {
  const thunder = renderFoley('foley-thunder');
  const crack = renderFoley('foley-crack');
  const roll = meter(thunder, 0.36, 0.74);
  assert.ok(meter(thunder, 0.09, 0.19).rms > 2 * meter(thunder, 0, 0.068).rms);
  assert.ok(roll.rms > 0.07, 'no rolling thunder');
  assert.ok(roll.edge < 0.33, 'thunder needs bass');
  assert.ok(
    meter(crack, 0, 0.045).edge > 2 * roll.edge,
    'lightning needs bite',
  );
  const top = pitch(thunder, 1.055, 116, 205);
  const bottom = pitch(thunder, 1.66, 51, 101);
  assert.ok(top > bottom * 1.7, 'brass slide ' + top + ' / ' + bottom);
});

void test('the singer vaults into a high held note while the low reply droops', () => {
  const tenor = renderFoley('foley-tenor');
  const high = pitch(tenor, 0.32, 340, 540);
  const pickup = pitch(tenor, 0.025, 180, 318);
  assert.ok(
    high > 390 && high > pickup * 1.45,
    'tenor ' + pickup + ' to ' + high,
  );
  const reply = renderFoley('foley-oh');
  const highOh = pitch(reply, 0.06, 133, 220);
  const lowOh = pitch(reply, 0.37, 74, 131);
  assert.ok(highOh > lowOh * 1.35, 'baritone ' + highOh + ' to ' + lowOh);
});

void test('a hot dousing keeps fizzing after the fire whoosh and leaves one late plop', () => {
  const rain = renderFoley('foley-sizzle');
  const steam = meter(rain, 0.28, 0.64);
  const flame = meter(renderFoley('foley-flare'), 0.055, 0.18);
  assert.ok(steam.rms > 0.055, 'no sustained steam');
  assert.ok(steam.edge > flame.edge * 1.8, 'the fire and rain sound too alike');
  assert.ok(
    meter(rain, 0.84, 0.9).peak < 0.008,
    'no pause before the final drop',
  );
  assert.ok(meter(rain, 0.89, 0.99).peak > 0.05, 'last drop disappeared');
});

void test('a layer ends at silence without fading the voice underneath it', () => {
  const tape = new FoleyTape(0.1, 'relay');
  tape.mix(0, 0.1, () => 0.25);
  tape.mix(0.02, 0.03, () => 0.5);
  const end = Math.round(rate * 0.02) + Math.round(rate * 0.03);
  assert.equal(tape.pcm[end - 80], 0.75);
  assert.equal(tape.pcm[end - 1], 0.25);
  assert.equal(tape.pcm[end], 0.25);
  for (let i = end - 80; i < end; i++) {
    const step = (tape.pcm[i] ?? 0) - (tape.pcm[i + 1] ?? 0);
    assert.ok(step >= 0 && step < 0.025, 'switch-off edge ' + step);
  }
});

void test('the X-ray current starts smoothly between two sharp relay clacks', () => {
  const ray = renderFoley('foley-xray');
  const on = Math.round(0.009 * rate);
  const step = (ray[on] ?? 0) - (ray[on - 1] ?? 0);
  assert.ok(Math.abs(step) < 0.01, 'mains step ' + step);
  const off = on + Math.round(0.216 * rate);
  const release = (ray[off] ?? 0) - (ray[off - 1] ?? 0);
  assert.ok(Math.abs(release) < 0.02, 'mains cutoff ' + release);
  for (const at of [0, 0.221]) assert.ok(meter(ray, at, at + 0.005).peak > 0.1);
});

void test('the X-ray relay cuts the current and the snort catches between breaths', () => {
  const ray = renderFoley('foley-xray');
  const current = meter(ray, 0.032, 0.197);
  assert.ok(current.rms > 3 * meter(ray, 0.235).rms, 'switch never opens');
  const cough = renderFoley('foley-snort');
  const catchBreath = meter(cough, 0.089, 0.102).rms;
  assert.ok(
    meter(cough, 0.026, 0.064).rms > 3 * catchBreath,
    'missing first snuffle',
  );
  assert.ok(meter(cough, 0.131, 0.18).rms > 3 * catchBreath, 'missing answer');
});

void test('the rubber ripper sputters before the squeal and the bellows gasp between chords', () => {
  const rude = renderFoley('foley-raspberry');
  assert.ok(
    meter(rude, 0.04, 0.4).rms > 5 * meter(rude, 0.504, 0.538).rms,
    'sticking lips never shut',
  );
  const ending = pitch(rude, 0.59, 241, 533);
  assert.ok(ending > 280, 'missing squeaker ' + ending);
  const reeds = renderFoley('foley-concertina');
  const chord = meter(reeds, 0.035, 0.103).rms;
  assert.ok(chord > 2 * meter(reeds, 0.14, 0.163).rms, 'no air between chords');
  assert.ok(meter(reeds, 0.43, 0.61).rms > 0.064, 'missing last squeeze');
});

void test('the soprano inhales, climbs and crests in vibrato on the visible high note', () => {
  const call = renderFoley('foley-aria');
  const breath = meter(call, 0.008, 0.042);
  const ringing = meter(call, 0.51, 0.586);
  assert.ok(breath.rms > 0.012 && breath.rms < ringing.rms * 0.55);
  assert.equal(ringing.peak, meter(call).peak, 'voice peaks off the pose');
  assert.ok(
    ringing.rms > 1.18 * meter(call, 0.23, 0.34).rms,
    'missing crescendo',
  );
  const opening = pitch(call, 0.071, 310, 490);
  const first = pitch(call, 0.34, 540, 780);
  const crest = pitch(call, 0.512, 540, 780);
  const trough = pitch(call, 0.43, 540, 780);
  assert.ok(trough > opening * 1.32 && crest > 632, 'missing soprano register');
  assert.ok(
    Math.min(first, crest) > trough * 1.025,
    'missing wobble ' + trough + ' to ' + crest,
  );
});

void test('the rubber answer leaves teeth chattering after the voice and the failed honk wilts below it', () => {
  const answer = renderFoley('foley-reply');
  const failure = renderFoley('foley-flub');
  const note = pitch(answer, 0.151, 256, 445);
  const start = pitch(failure, 0.014, 139, 248);
  const end = pitch(failure, 0.108, 83, 168);
  assert.ok(note > end * 1.8 && start > end * 1.22, 'the dud must sag');
  const teeth = meter(answer, 0.31, 0.359);
  assert.ok(
    teeth.peak > 0.05 && teeth.edge > meter(answer, 0.145, 0.21).edge * 1.6,
    'the loose teeth need a last hard click',
  );
});

void test('the gargling singer breaks register then stops for a beat before one involuntary hiccup', () => {
  const gulp = renderFoley('foley-gargle');
  const top = pitch(gulp, 0.076, 515, 808);
  const bottom = pitch(gulp, 0.189, 240, 425);
  assert.ok(top > bottom * 1.48, 'missing yodel ' + top + ' to ' + bottom);
  const trill = meter(gulp, 0.29, 0.63);
  const hiccup = meter(gulp, 0.788, 0.9);
  assert.ok(trill.rms > 0.065 && hiccup.rms >= trill.rms * 0.92);
  assert.ok(meter(gulp, 0.727, 0.774).peak < 0.033, 'lost the comic pause');
  assert.ok(hiccup.peak > 0.37, 'the hiccup should startle');
});
