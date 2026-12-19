// The decoder can splice two unrelated chunks after reporting "playing".
// Only inspect block boundaries. A real attack inside a chunk is untouched.
function splice(ring, head, block) {
  const n = ring.length;
  const last = ring[(head + n - 1) % n];
  const next = block?.[0] ?? 0;
  const step = Math.abs(last - next);
  if (step < 0.0005) return false;
  // Require a jump well outside both neighbouring wave slopes.
  let slope = 0;
  for (let i = 1; i <= 8; i++) {
    const pos = head + n - i;
    slope = Math.max(
      slope,
      Math.abs(ring[pos % n] - ring[(pos - 1) % n]),
      block ? Math.abs(block[i] - block[i - 1]) : 0,
    );
  }
  return step > 2.5 * slope;
}

class MediaSeam extends globalThis.AudioWorkletProcessor {
  constructor({ processorOptions: { delay, fade } }) {
    super();
    this.left = new Float32Array(delay);
    this.right = new Float32Array(delay);
    this.gain = new Float32Array(delay);
    this.ramp = Float32Array.from(
      { length: fade },
      (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * i) / (fade - 1)),
    );
    this.head = this.attack = 0;
  }

  // The last live samples are still in our delay. Bring both channels to
  // silence at the splice, then admit the new signal from zero.
  close() {
    let p = this.head;
    for (let i = 0; i < this.ramp.length; i++) {
      if (!p) p = this.gain.length;
      this.gain[--p] *= this.ramp[i];
    }
    this.attack = 0;
  }

  process(inputs, outputs) {
    const a = inputs[0][0];
    const b = inputs[0][1] ?? a;
    const l = outputs[0][0];
    const r = outputs[0][1];
    const { left, right, gain, ramp } = this;
    let p = this.head;
    if (splice(left, p, a) || splice(right, p, b)) this.close();
    let attack = this.attack;
    for (let i = 0; i < l.length; i++) {
      l[i] = left[p] * gain[p];
      r[i] = right[p] * gain[p];
      left[p] = a?.[i] ?? 0;
      right[p] = b?.[i] ?? 0;
      gain[p] = attack < ramp.length ? ramp[attack++] : 1;
      if (++p === gain.length) p = 0;
    }
    this.head = p;
    this.attack = attack;
    return true;
  }
}

globalThis.registerProcessor('media-seam', MediaSeam);
