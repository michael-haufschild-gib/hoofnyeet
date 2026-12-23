import { memo } from 'react';
import type { specialPad } from '@/lib/game/special/pad';
import type { GameState } from '@/lib/game/simulation';
import type { ControllerRef } from '../../screens/types';
import { usePad } from './pad-input';

type Move = NonNullable<ReturnType<typeof specialPad>>;
interface Props extends Move {
  group: GameState['phase'];
  disabled: boolean;
  jumpNow: boolean;
  keyCap: string;
  controller: ControllerRef;
}

/** A single, persistent hit target even as the jump turns into flight. */
export const SpecialPad = memo(function SpecialPad({
  controller,
  group,
  label,
  name,
  move,
  use,
  disabled,
  jumpNow,
  keyCap,
}: Props) {
  const events = usePad(controller, 'special', group);
  return (
    <button
      {...events}
      className={jumpNow ? 'special-pad hot' : 'special-pad'}
      disabled={disabled}
      aria-label={label}
      aria-describedby="special-status"
      data-move={move}
      data-use={use}
    >
      <span className="pad-label">
        <b>{label}</b>
      </span>
      <span className="pad-inputs">
        <kbd>{keyCap}</kbd>
      </span>
      <span className="sr-only" id="special-status">
        {jumpNow && 'Now! '}
        {label === 'YEET' ? 'Jump with a trick. ' : 'Next trick. '}
        {name}. {keyCap} or middle click.
      </span>
    </button>
  );
});
