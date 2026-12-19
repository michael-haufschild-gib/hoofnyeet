import type { BootClue } from '@/lib/game/acts/casting';
import { loudest, type Verdict } from '@/lib/game/acts/jury';
import type { GameState } from '@/lib/game/game-state';
import type { RunState } from '@/lib/game/run';

function cluck(jury?: Verdict) {
  if (jury) {
    const star = loudest(jury.marks);
    if (star === 1 && jury.farts) return 'My fart made it cluck!';
    if (star === 2 && jury.punches) return 'I punched out a cluck!';
    if (star === 0 && jury.rolls) return 'Flip. Cluck. SPLAT!';
  }
  return 'The boot clucked!';
}

function title(clue: BootClue, game: GameState) {
  switch (clue) {
    case 'quill':
      return 'Feather in the tread.';
    case 'cluck':
      return cluck(game.routine?.jury);
    case 'trigger':
      return 'A claw hit STOMP!';
    case 'egg':
      return 'It laid a bloody egg!';
    case 'peek':
      return 'I know those eyes.';
    case 'pilot':
      return 'Eggatha’s in the boot!';
  }
}

/** A crew hit alone can defeat a boss. Reveal the clue only once the whole
 * event clears, including when it takes another attempt to do it. */
export function bootHeadline(game: GameState, run: RunState, gentle = false) {
  const clue = game.bill?.boot?.clue;
  if (!clue || !game.boss || game.failed) return;
  if (run.status !== (clue === 'pilot' ? 'won' : 'pitstop')) return;
  return (
    <h2 className="boot-headline" data-clue={clue}>
      <i
        aria-hidden="true"
        data-wings={
          gentle && (clue === 'cluck' || clue === 'quill') ? true : undefined
        }
      />
      {title(clue, game)}
    </h2>
  );
}
