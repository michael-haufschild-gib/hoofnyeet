import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Cuts in seconds, measured after the original encoder padding. Keep the
// lower-level room decay behind the last transient. The four hoof attacks
// remain on their exact source offsets. Whole songs retain their beat grid.
const end = {
  win: 2.83,
  lose: 2.63,
  upgrade: 2.68,
  gallop: 1.5,
  jump: 0.46,
  boing: 0.65,
  flap: 0.93,
  flip: 0.32,
  ghost: 1.27,
  woodbreak: 0.8,
  metalcrash: 1.09,
  boneclatter: 0.56,
  teethchomp: 0.33,
  ufo: 2.2,
  water: 0.96,
  sheep: 1.25,
  goose: 1.15,
  insurance: 1.53,
  'ui-click': 0.5,
  warning: 1.2,
  fanfare: 2,
  wind: 2.24,
  crowd: 2.5,
  'tissue-stretch': 0.54,
  'wet-baler': 1.89,
  'vacuum-pack': 0.57,
  'blood-bag': 0.36,
  'receipt-rip': 1.64,
  'rib-xylophone': 0.83,
  'tooth-plink': 0.6,
  wringer: 1.55,
  'monster-belch': 0.64,
  'bouquet-chomp': 0.45,
  'soul-reject': 0.92,
  'giblet-pop': 0.283,
  'giblet-burp': 0.358,
  'giblet-squeak': 0.257,
};

// Start each take partway into the inhale. The loudest flutter or cork
// arrives 140 ms later, as the surprise clears the sole of the boot.
const inhale = {
  'giblet-pop': 'atrim=start=0.18,asetrate=68355',
  'giblet-burp': 'atrim=start=0.23,asetrate=48510',
  'giblet-squeak': 'atrim=start=0.38,asetrate=51156',
};

const root = resolve(import.meta.dirname, '../..');
const sourceDir = 'assets/audio/mobile/';
const recordings = JSON.parse(
  readFileSync(resolve(root, sourceDir + 'recordings.json'), 'utf8'),
);

export function bookEffects(artifacts) {
  for (const track of recordings) {
    if (!inhale[track.id]) {
      const key = { sproing: 'boing', 'trap-jaw': 'teethchomp' }[track.id];
      if (!key) throw Error('Unknown overdub ' + track.id);
      artifacts.find((a) => a.id === key).overdub = track;
      continue;
    }
    const prior = artifacts.find((a) => a.id === track.id);
    if (prior) Object.assign(prior, track);
    else
      artifacts.push({
        ...track,
        kind: 'sfx',
        generationSuccess: true,
        loopCandidate: false,
        filename: track.id + '.mp3',
      });
  }
}

function roll(a, channels, decode) {
  const path = resolve(root, sourceDir + a.filename);
  if (inhale[a.id]) {
    const take = decode(path, inhale[a.id] + ',highpass=f=78,lowpass=f=5900');
    for (let i = 0; i < take.length; i++) take[i] = Math.tanh(2.9 * take[i]);
    return take;
  }
  const pcm = decode(path, 'anull', channels);
  if (!a.overdub) return pcm;
  // A resonant board under the twang, or a hinged jaw under the bite.
  // Each is a single take on the phone even when hands overlap.
  const layer = decode(resolve(root, a.overdub.originalPath), 'highpass=f=67');
  const spring = a.id === 'boing';
  for (let i = 0; i < pcm.length; i++)
    pcm[i] = spring
      ? pcm[i] + (layer[i] ?? 0) * 0.58
      : pcm[i] * 0.75 + (layer[i] ?? 0) * 0.53;
  return pcm;
}

export function mobileTake(a, decode, meter, rate) {
  const duration = end[a.id];
  if (!duration) return;
  const stereo = a.kind === 'sting';
  const channels = stereo ? 2 : 1;
  const track = roll(a, channels, decode);
  const frames = Math.round(rate * duration);
  const pcm = track.subarray(0, frames * channels);
  const length = pcm.length / channels;
  // Keep the stereo sting's reverb. Give the tiny pop a clean attack.
  const fade = rate * (stereo ? 0.14 : 0.044);
  const gain = Math.min(1, 0.56 / meter(pcm).peak);
  for (let i = 0; i < length; i++) {
    const level = gain * Math.min(1, i / 25, (length - i - 1) / fade);
    for (let j = 0; j < channels; j++) pcm[channels * i + j] *= level;
  }
  return {
    pcm,
    channels,
    bitrate: stereo ? '80k' : '48k',
    duration,
    source: sourceDir + a.filename,
    normalization:
      'Sample-aligned trim, gain ceiling and release. See scripts/audio/mobile.mjs.',
  };
}
