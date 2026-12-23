import {
  bindingIssue,
  isBinding,
  validBindings,
  type Bindings,
} from './bindings';
import { ponyUnlocked, type PonyId } from '../catalogue/cosmetics';
import {
  challengeUnlocked,
  type ChallengeRule,
} from '../catalogue/challenge-rules';
import type { SaveData } from '../storage';
import type { Hat } from '../simulation';
import type { GameSession } from './session-view';

import type { PreferenceKey } from './tab-settings';
import { wakeSound } from './sound/title-sound';

/** Leaves the wardrobe on the failed hat, with the old outfit still worn. */
function showHatError(c: GameSession, hat: Hat, request: number) {
  if (c.disposed || request !== c.hatRequest) return;
  c.wardrobe = {
    hat,
    loading: false,
    error: 'That hat could not load. Your current outfit is still equipped.',
  };
  c.publish();
}

/**
 * Shows the wardrobe as loading, then re-applies the choice once the artwork
 * and its shader are resident.
 *
 * `request` is the ticket that identifies this attempt; a newer choice
 * abandons this one rather than overwriting it.
 */
function loadHatThen(c: GameSession, hat: Hat, request: number) {
  c.wardrobe = { hat, loading: true, error: '' };
  c.publish();
  void c
    .prepareRenderer()
    .then((renderer) => renderer.prepareHat(hat))
    .then(() => {
      if (!c.disposed && request === c.hatRequest)
        applyPreference(c, 'hat', hat);
    })
    .catch(() => showHatError(c, hat, request));
}

/**
 * True when the hat can be worn right now.
 *
 * A hat that is owned but not yet resident starts loading and returns false,
 * so the save is written only once the outfit can actually be drawn.
 */
function equipHat(c: GameSession, hat: Hat): boolean {
  if (!c.save.hats.includes(hat)) return false;
  const request = ++c.hatRequest;
  if (!c.graphics?.ready || !c.graphics.hatReady(hat)) {
    loadHatThen(c, hat, request);
    return false;
  }
  c.wardrobe = null;
  return true;
}

/** True when the choice is unlocked, available and not already in use. */
function allowPreference<K extends PreferenceKey>(
  c: GameSession,
  key: K,
  value: SaveData[K],
): boolean {
  if (key === 'hat' && !equipHat(c, value as Hat)) return false;
  if (key === 'pony' && !ponyUnlocked(value as PonyId, c.save)) return false;
  if (
    key === 'challenge' &&
    !challengeUnlocked(value as ChallengeRule, c.save.wins)
  )
    return false;
  if (isBinding(key)) return bindingIssue(c.save, key, value) === null;
  return true;
}

/** Swap, preset and reset each publish exactly once. An old held key
 * must never acquire a new job before it has been released. */
export function applyBindings(c: GameSession, keys: Bindings) {
  if (!validBindings(keys)) return;
  c.clearInputs();
  c.keyPair = undefined;
  const left = c.settings.edit(c.save, 'primaryKey', keys.primaryKey);
  const right = c.settings.edit(left, 'secondaryKey', keys.secondaryKey);
  c.save = c.settings.edit(right, 'specialKey', keys.specialKey);
  commit(c);
}

/** One menu gesture edits both switches before either reaches the mixer. */
export function toggleSound(c: GameSession) {
  const enabled = !(c.save.music || c.save.effects);
  const music = c.settings.edit(c.save, 'music', enabled);
  c.save = c.settings.edit(music, 'effects', enabled);
  commit(c, enabled);
}

/** A rejected choice leaves the save untouched. */
export function applyPreference<K extends PreferenceKey>(
  c: GameSession,
  key: K,
  value: SaveData[K],
) {
  if (!allowPreference(c, key, value)) return;
  if (isBinding(key)) {
    applyBindings(c, { ...c.save, [key]: value });
    return;
  }
  c.save = c.settings.edit(c.save, key, value);
  commit(c, key === 'music' || key === 'effects' ? value === true : undefined);
}

function commit(c: GameSession, enabled?: boolean) {
  c.persist();
  c.syncPreferences();
  c.publish();
  if (enabled === undefined) return;
  if (c.audio.muted) {
    // A suspended device may still have a pending native wake. Its
    // completion checks the switches again before playing anything.
    if (c.audio.context && c.audio.context.state !== 'suspended')
      c.audio.pause();
    return;
  }
  if (
    !enabled ||
    c.state.paused ||
    document.hidden ||
    c.exporting ||
    c.graphicsLost
  )
    return;
  void wakeSound(c);
}
