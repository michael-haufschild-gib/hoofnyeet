import { createHash } from 'node:crypto';
import { grooves } from '../../lib/game/audio/phrases';
import type { AudioId } from '../../lib/game/catalogue/audio-assets';

// Only these exact stereo masters use this 44.1 kHz, 96 kbps Layer III
// layout and measured grid. A new take ships uncut until auditioned.
const takes = new Map<string, AudioId>([
  ['10f30dd9be1d', 'main'],
  ['4088f22511cf', 'farm'],
  ['abd4ff6e9798', 'candy'],
  ['b332b760d39a', 'office'],
  ['9d90dab95092', 'moon'],
  ['d63d7d5b5f86', 'afterlife'],
  ['0dad7f59917c', 'boss-act1'],
  ['26748d570cab', 'boss-act2'],
  ['f7e0aa552938', 'boss-act3'],
]);

const id3 = 44;
const info = id3 + 36;
const encoder = info + 120;
const audio = id3 + 313;
const frame = 1152 / 44100;

function next(data: Buffer, pos: number) {
  return pos + 313 + ((data.readUInt8(pos + 2) >>> 1) & 1);
}

function boundary(data: Buffer, count: number) {
  let pos = audio;
  for (let i = 0; i < count; i++) pos = next(data, pos);
  return pos;
}

// The Lavc encoder tag carries separate CRC-16s for the sound and tag.
function checksum(data: Buffer) {
  let crc = 0;
  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) * 0xa001);
  }
  return crc;
}

// Keep both encoder trims. Refresh frame count, byte counts, constant
// bitrate seek table and checksums for a valid standalone recording.
function retime(data: Buffer, count: number) {
  data.writeUInt32BE(count, info + 8);
  data.writeUInt32BE(data.length - id3, info + 12);
  for (let i = 0; i < 100; i++)
    data[info + 16 + i] = Math.floor((i * 256) / 100);
  data.writeUInt32BE(data.length - id3, encoder + 28);
  data.writeUInt16BE(checksum(data.subarray(audio)), encoder + 32);
  data.writeUInt16BE(checksum(data.subarray(id3, encoder + 34)), encoder + 34);
}

// A frame can borrow up to 511 bytes from previous packets. Two silent
// pre-roll frames seed 554 bytes of reservoir. Every audible packet,
// including the borrowed bytes in the reservoir, is copied verbatim.
function prime(data: Buffer) {
  const second = next(data, audio);
  data.fill(0, audio + 4, audio + 36);
  data.fill(0, second + 4, second + 36);
  data.writeUInt16BE((second - audio - 36) << 7, second + 4);
}

/** Production-only delivery of a measured loop. Skip is in seconds. */
export interface SongPrint {
  id: AudioId;
  skip: number;
  source: Buffer;
  fileName: string;
}

/** Copy packets with 200 ms for decoder startup, attack detection and
 * the final crossfade. Removing whole 49-frame groups preserves sample
 * alignment on both 44.1 and 48 kHz playback devices. */
export function songPrint(
  master: Buffer,
  version: string,
): SongPrint | undefined {
  const id = takes.get(version);
  if (!id) return;
  const groove = grooves[id];
  if (!groove) return;
  const [bpm, pickup, beats] = groove;
  const beat = 60 / bpm;
  const first = Math.max(
    0,
    Math.floor((pickup * beat - 0.2) / (49 * frame)) * 49,
  );
  const end = Math.ceil(((pickup + beats) * beat + 0.2) / frame);
  const last = Math.min(end, master.readUInt32BE(info + 8));
  const source = Buffer.concat([
    master.subarray(0, audio),
    master.subarray(boundary(master, first), boundary(master, last)),
  ]);
  if (first) prime(source);
  retime(source, last - first);
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 12);
  return {
    id,
    source,
    skip: first * frame,
    fileName: 'assets/' + id + '-' + hash + '.mp3',
  };
}
