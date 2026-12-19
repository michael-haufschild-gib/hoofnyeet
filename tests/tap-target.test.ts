import assert from 'node:assert/strict';
import test from 'node:test';
import { guestAction } from '../lib/game/session/guest-action';

const drawing = {
  front: { visible: true },
  bubble: { visible: true, x: 73, y: 280, scale: { x: 0.63 } },
  cue: { visible: true, text: 'ROLL!', x: 87, y: 221, width: 85, height: 45 },
};
const box = { left: 44, top: 98, width: 420, height: 260 };
const view = { w: 840, h: 520 };

void test('visible guest picture and its caption activate the advertised move on both input halves', () => {
  for (const [x, y] of [
    [73, 280],
    [87, 221],
    [119, 223],
  ] as const) {
    const tap = {
      button: 0,
      clientX: box.left + x * 0.5,
      clientY: box.top + y * 0.5,
    };
    assert.equal(guestAction(tap, box, view, drawing), 'secondary');
    const horn = { ...drawing, cue: { ...drawing.cue, text: 'HONK!' } };
    assert.equal(guestAction(tap, box, view, horn), 'primary');
    assert.equal(
      guestAction({ ...tap, button: 2 }, box, view, horn),
      undefined,
    );
  }
});

void test('swept-away or waiting pictures do not change the meaning of the rest of the canvas', () => {
  const point = { button: 0, clientX: 82, clientY: 238 };
  assert.equal(
    guestAction(point, box, view, { ...drawing, front: { visible: false } }),
    undefined,
  );
  assert.equal(
    guestAction(point, box, view, {
      ...drawing,
      cue: { ...drawing.cue, visible: false },
    }),
    undefined,
  );
  assert.equal(
    guestAction(point, box, view, {
      ...drawing,
      cue: { ...drawing.cue, text: 'GOT IT!' },
    }),
    undefined,
  );
  assert.equal(
    guestAction({ ...point, clientX: 159 }, box, view, drawing),
    undefined,
  );
});

void test('the outer eye of an armed rolling clock is part of the guest, including during its red run-in', () => {
  const dial = { visible: true };
  const incoming = {
    ...drawing,
    dial,
    cue: { ...drawing.cue, visible: false, text: 'GET READY' },
  };
  const near = box.left + (drawing.bubble.x + 0.63 * 68) * 0.5;
  const tap = {
    button: 0,
    clientX: near,
    clientY: box.top + drawing.bubble.y * 0.5,
  };
  assert.equal(guestAction(tap, box, view, incoming), 'secondary');
  assert.equal(
    guestAction({ ...tap, button: 2 }, box, view, incoming),
    undefined,
  );
  assert.equal(
    guestAction(tap, box, view, { ...incoming, dial: { visible: false } }),
    undefined,
  );
  assert.equal(
    guestAction({ ...tap, clientX: near + 18 }, box, view, incoming),
    undefined,
  );
});

void test('a live guest accepts the same touch with every borrowed trick and no visible caption or dial', () => {
  const tap = { button: 0, clientX: 82, clientY: 238 };
  const posed = {
    ...drawing,
    dial: { visible: false },
    cue: { ...drawing.cue, visible: false, text: 'COIL!' },
    action: 'secondary' as const,
  };
  assert.equal(guestAction(tap, box, view, posed), 'secondary');
  assert.equal(
    guestAction(tap, box, view, { ...posed, action: 'primary' }),
    'primary',
  );
  assert.equal(
    guestAction({ ...tap, clientX: 159 }, box, view, posed),
    undefined,
  );
});
