import type { SaveData } from '../storage';
import { isBinding, type Binding } from './bindings';

/** Saved settings a player may change from the interface. */
export type PreferenceKey =
  | 'music'
  | 'effects'
  | 'reduced'
  | 'hat'
  | 'pony'
  | 'challenge'
  | 'assisted'
  | 'gentle'
  | 'guide'
  | Binding;

type Option = PreferenceKey | 'campaign';

/**
 * Keep controls and audio stable for the current player. When the tab next
 * writes progress, copy another tab's choices through the save unchanged.
 * A deliberate edit here wins for its setting, even after a blocked write.
 */
export class TabSettings {
  private external?: Partial<Pick<SaveData, Option>>;
  private readonly edits = new Set<Option>();

  edit<K extends Option>(save: SaveData, key: K, value: SaveData[K]) {
    this.edits.add(key);
    // A key map is one setting. Mixing two maps can assign one key twice.
    if (isBinding(key)) {
      this.edits.add('primaryKey');
      this.edits.add('secondaryKey');
      this.edits.add('specialKey');
    }
    return { ...save, [key]: value };
  }

  receive(save: SaveData) {
    this.external = {
      assisted: save.assisted,
      campaign: save.campaign,
      challenge: save.challenge,
      effects: save.effects,
      gentle: save.gentle,
      guide: save.guide,
      hat: save.hat,
      music: save.music,
      pony: save.pony,
      primaryKey: save.primaryKey,
      reduced: save.reduced,
      secondaryKey: save.secondaryKey,
      specialKey: save.specialKey,
    };
  }

  forStorage(save: SaveData) {
    if (!this.external) return save;
    for (const key of this.edits) delete this.external[key];
    return { ...save, ...this.external };
  }

  committed() {
    this.edits.clear();
  }
}
