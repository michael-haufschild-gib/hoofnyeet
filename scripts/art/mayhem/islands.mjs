import { stretch } from './key.mjs';

/** Pixels between a drawing and the loose bits that still belong to it. */
const STRAY = 12;

function neighbours(i, width) {
  const x = i % width;
  return [x ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width];
}

/** Label every connected drawing and measure it. */
export function islands({ data, info }) {
  const { width, height } = info;
  const label = new Int32Array(width * height).fill(-1);
  const queue = new Int32Array(width * height);
  const found = [];
  const loose = (i) => label[i] === -1 && data[i * 4 + 3] >= 24;
  const flood = (start) => {
    const box = { area: 0, x0: width, y0: height, x1: 0, y1: 0 };
    const claim = (i) => {
      label[i] = found.length;
      queue[box.area++] = i;
    };
    claim(start);
    for (let head = 0; head < box.area; head++) {
      stretch(box, queue[head], width);
      neighbours(queue[head], width).filter(loose).forEach(claim);
    }
    return box;
  };
  for (let start = 0; start < label.length; start++)
    if (loose(start)) found.push(flood(start));
  return { label, found };
}

function gap(a, b) {
  return Math.hypot(
    Math.max(0, a.x0 - b.x1, b.x0 - a.x1),
    Math.max(0, a.y0 - b.y1, b.y0 - a.y1),
  );
}

/** Which of these drawings a loose bit belongs to. A lone drop far away only
 * makes the frame bigger. */
export function nearest(box, leads, stray = STRAY) {
  const distance = leads.map((lead) => (lead.area ? gap(box, lead) : 1e9));
  const near = Math.min(...distance);
  const id = distance.indexOf(near);
  return near > stray && box.area < leads[id].area * 0.015 ? -1 : id;
}

/** The drawing with the most ink. */
export function largest(boxes) {
  return boxes.reduce((a, b) => (b.area > a.area ? b : a), { area: 0 });
}
