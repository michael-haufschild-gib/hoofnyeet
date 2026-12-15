import { Check } from 'lucide-react';
import {
  HATS,
  PONIES,
  hatAsset,
  ponyUnlocked,
} from '@/lib/game/catalogue/cosmetics';
import type { SaveData } from '@/lib/game/storage';
import type { ViewState } from '@/lib/game/controller';
import type { ControllerRef } from '../screens/types';

/** Recovery for a hat that failed to fit or a portrait that failed to render. */
function WardrobeError({
  wardrobe,
  portraitError,
  onRetryHat,
  onRetryPortrait,
}: {
  wardrobe: ViewState['wardrobe'];
  portraitError: string;
  onRetryHat: () => void;
  onRetryPortrait: () => void;
}) {
  const message = wardrobe?.error || portraitError;
  if (!message) return null;
  return (
    <div className="wardrobe-error" role="alert">
      <span>{message}</span>
      <button onClick={wardrobe?.error ? onRetryHat : onRetryPortrait}>
        {wardrobe?.error ? 'Retry hat' : 'Retry preview'}
      </button>
    </div>
  );
}

/** The caption under a hat: fitting, equipped, equippable, or its unlock rule. */
function hatState(
  save: SaveData,
  wardrobe: ViewState['wardrobe'],
  id: SaveData['hat'],
  requirement: string,
) {
  if (wardrobe?.hat === id && wardrobe.loading) return 'Fitting…';
  if (save.hat === id) return 'Equipped';
  return save.hats.includes(id) ? 'Equip' : requirement;
}

/** Pony and hat selection. Both apply immediately to the live rig. */
export function WardrobeTab({
  save,
  wardrobe,
  portraits,
  portraitError,
  onRetryPortrait,
  controller,
}: {
  save: SaveData;
  wardrobe: ViewState['wardrobe'];
  portraits: Record<string, string>;
  portraitError: string;
  onRetryPortrait: () => void;
  controller: ControllerRef;
}) {
  return (
    <div role="tabpanel" id="stable-wardrobe" aria-labelledby="wardrobe-tab">
      <div className="wardrobe-heading">
        <h3>MEET YOUR LIABILITY</h3>
        <span>Applied immediately.</span>
      </div>
      <WardrobeError
        wardrobe={wardrobe}
        portraitError={portraitError}
        onRetryHat={() =>
          wardrobe && controller.current?.setPreference('hat', wardrobe.hat)
        }
        onRetryPortrait={onRetryPortrait}
      />
      <div className="pony-grid">
        {PONIES.map((pony) => (
          <button
            key={pony.id}
            className={`pony-option ${save.pony === pony.id ? 'selected' : ''}`}
            disabled={!ponyUnlocked(pony.id, save)}
            aria-pressed={save.pony === pony.id}
            onClick={() => controller.current?.setPreference('pony', pony.id)}
          >
            <span className="pony-portrait">
              {portraits[pony.id] && (
                <img src={portraits[pony.id]} alt="" width={112} height={140} />
              )}
              {save.pony === pony.id && <Check size={16} />}
            </span>
            <b>{pony.name}</b>
            <small>
              {ponyUnlocked(pony.id, save)
                ? 'Ready for trouble'
                : pony.requirement}
            </small>
          </button>
        ))}
      </div>
      <p className="pony-tagline">
        {PONIES.find((p) => p.id === save.pony)?.tagline}
      </p>
      <h3>DRESS FOR THE DISASTER</h3>
      <div className="hat-grid">
        {HATS.map((hat) => (
          <button
            key={hat.id}
            disabled={!save.hats.includes(hat.id)}
            className={`hat-option ${save.hat === hat.id ? 'selected' : ''}`}
            aria-pressed={save.hat === hat.id}
            onClick={() => controller.current?.setPreference('hat', hat.id)}
          >
            <img src={hatAsset(hat.id)} alt="" width={72} height={70} />
            <b>{hat.name}</b>
            <small>{hatState(save, wardrobe, hat.id, hat.requirement)}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
