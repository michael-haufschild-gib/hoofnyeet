import type { Demolition } from '../crash/demolition';
import { SCALE } from '../crash/stage';
import { announceGear, reward, type Rig } from './rig';

/** Wind-up plates chase and chew through the rig in three distinct bites. */
export function bite(rig: Rig, number: number) {
  const { stage, log } = rig;
  const at = stage.focus.translation();
  stage.propel(8, number === 2 ? 7 : 14, 25 + number * 2);
  stage.focus.setAngvel(number === 2 ? -9 : 9, true);
  reward(rig, 'dentures', 0, number);
  log.gore(
    'impact',
    at.x * SCALE,
    at.y * SCALE,
    1 + number * 0.3,
    stage.focus.handle,
  );
  log.emit('teethchomp', undefined, undefined, 0.8, 0.018);
  announceGear(rig, 'dentures');
}

/** Two physical duplicates leave the copier at different speeds. The receipt
 * is issued once per batch, even if one copy goes straight into the baler. */
export function photocopy(rig: Rig, copies: number) {
  const { stage, log } = rig;
  const at = stage.focus.translation();
  for (let i = 0; i < copies; i++) {
    const piece = stage.spawn(
      'surprisedHead',
      at.x * SCALE - 132 + i * 112,
      at.y * SCALE - 120,
      104,
      95,
    );
    piece.tint = i % 2 ? 0xff99ce : 0x72fbff;
    piece.activated = true;
    piece.body.setLinvel({ x: 17 + i * 7, y: -16 + i * 4 }, true);
    piece.body.setAngvel(i % 2 ? -6 : 6, true);
  }
  reward(rig, 'carbon', 250 * copies, copies);
  log.emit('stamp', undefined, undefined, 0.69);
  announceGear(rig, 'carbon');
}

/** Flush the opening vortex or pay the rescue duck a second visit. */
export function spout(rig: Rig, second: boolean) {
  const { stage, log } = rig;
  stage.propel(14, 16, 29);
  stage.focus.setAngvel(-10, true);
  if (second) reward(rig, 'flush', 0, 2);
  log.emit('water', undefined, undefined, 0.81);
  if (second || (rig.s.contentVersion ?? 0) < 10) announceGear(rig, 'flush');
}

/** The mirrored skull spins each loose object away from the floor. */
export function boogie(rig: Rig, beat: number) {
  const { stage, log } = rig;
  for (const { body, boss, horse } of stage.pieces.values()) {
    if (boss || horse || !body.isDynamic()) continue;
    const v = body.linvel();
    body.setLinvel({ x: v.x + 4, y: Math.min(v.y, -5) }, true);
    body.setAngvel((beat % 2 ? 1 : -1) * 7, true);
  }
  stage.focus.setAngvel(beat % 2 ? -9 : 9, true);
  const royalty = stage.has('beater') ? 600 : 300;
  reward(rig, 'disco', beat ? royalty : 0, beat + 1);
  log.emit(beat ? 'coin' : 'crowd', undefined, undefined, 0.66);
}

/** A longer lick guarantees forward motion even when the horse is pinned. */
export function kiss(rig: Rig) {
  const { stage, log } = rig;
  const signed = stage.has('cupid');
  stage.propel(signed ? 18 : 11, 13, signed ? 32 : 25);
  reward(rig, 'frog', 0, signed ? 2 : 1);
  log.emit('squish', undefined, undefined, 0.84);
  announceGear(rig, 'frog');
}

/** The fish hooks the first wreck, then jabs on individual boosts. */
export function clout(rig: Rig, opening: boolean) {
  const { stage, log } = rig;
  const at = stage.focus.translation();
  const strength = opening ? 3 : stage.has('fridge') ? 2 : 1;
  if (opening) stage.propel(11, 16, 29);
  stage.focus.setAngvel(-9, true);
  reward(rig, 'cod', 0, strength);
  log.gore('impact', at.x * SCALE, at.y * SCALE, 1.5, stage.focus.handle);
  log.emit(
    'kick',
    undefined,
    undefined,
    0.92,
    0.025,
    opening ? undefined : 'move',
  );
  return 17 * strength;
}

/** Opening punchline, once per valid launch. Delayed parts live on the same clock. */
export function opening(rig: Rig, demolition: Demolition) {
  const { stage, s, log } = rig;
  switch (s.ability) {
    case 'dentures':
      demolition.disassemble();
      bite(rig, 1);
      break;
    case 'carbon':
      photocopy(rig, 2);
      stage.propel(10, 11, 26);
      break;
    case 'flush':
      reward(rig, 'flush');
      // The warning belongs to the drain. The spout can land mid-score.
      if ((s.contentVersion ?? 0) >= 10) announceGear(rig, 'flush');
      stage.propel(4, 6, 19);
      log.emit('water', undefined, undefined, 0.5);
      break;
    case 'disco':
      boogie(rig, 0);
      stage.propel(7, 13, 24);
      log.announce('THE DANCE FLOOR IS NOW A CRIME SCENE.');
      break;
    case 'frog':
      kiss(rig);
      break;
    case 'cod':
      clout(rig, true);
      log.announce('A BATTERED HORSE AND SIX CHIPS.');
      break;
  }
}
