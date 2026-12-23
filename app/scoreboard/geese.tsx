import { RINGS } from '@/lib/game/catalogue/encores/banking';
import {
  GEESE,
  judgeTip,
  shortOfTen,
  SWAP_LIMIT,
  type Verdict,
} from '@/lib/game/acts/jury';
import { signature } from '@/lib/game/equipment/second';
import type { Action, GameState } from '@/lib/game/simulation';

function cue(game: GameState) {
  return signature(game)?.air ?? 'ROLL';
}

/** Input labels for this attempt, including remapped keys. Touch uses pad positions. */
export type JudgeControls = Partial<Record<Action, string>>;

const STINK = [
  'My beak melted!',
  'I taste colours!',
  'That one had bones!',
  'My eyes farted!',
];

function fartDare(game: GameState, jury: Verdict, secondary: string) {
  if (jury.bounces && !jury.farts)
    return `Filth · ${secondary} again after ${signature(game)?.ground ?? 'BOOST'}. FART on me!`;
  const rolling = (game.contentVersion ?? 0) >= 11;
  const cue = rolling ? 'for gas' : 'on dirt';
  const more = shortOfTen(jury, 'farts');
  if (more)
    return `Filth · ${plural(more, 'fart')} shy of 10! ${secondary} ${cue}.`;
  if (jury.farts >= 3)
    return `Filth · ${jury.farts} farts! ${secondary} ${cue}. I smell God.`;
  return rolling
    ? `Filth · ${secondary} to FART forward. Both cheeks!`
    : `Filth · ${secondary} on dirt to FART. Both cheeks!`;
}

function filthDare(
  game: GameState,
  jury: Verdict,
  primary: string,
  secondary: string,
) {
  if (jury.wings > jury.farts) return fartDare(game, jury, secondary);
  const more = shortOfTen(jury, 'wings');
  if (more)
    return `Filth · ${plural(more, 'tap')} shy of 10! ${primary} midair.`;
  const stink = jury.farts ? plural(jury.farts, 'fart') + '! ' : '';
  const bark =
    jury.marks[1] >= 6 ? STINK[jury.farts % STINK.length] : 'Spit on me!';
  return `Filth · ${stink}${primary} midair. ${bark}`;
}

function spinDare(game: GameState, jury: Verdict, secondary: string) {
  const more = shortOfTen(jury, 'rolls');
  const bark = more
    ? plural(more, 'spin') + ' shy of 10!'
    : jury.rolls
      ? plural(jury.rolls, 'spin') + '!'
      : 'Make me puke!';
  return `Spin · ${bark} ${secondary} midair for ${cue(game)}.`;
}

function wreckDare(
  jury: Verdict,
  primary: string,
  secondary: string,
  rolling: boolean,
) {
  if (!jury.bounces)
    return rolling
      ? `Wreck · She hops solo. ${primary} to BOUNCE higher!`
      : `Wreck · ${primary} on dirt to BOUNCE. Fling a bastard!`;
  if (!jury.punches)
    return `Wreck · ${primary} again after BOUNCE. PUNCH his beak!`;
  if (
    jury.switches < SWAP_LIMIT &&
    (jury.switches < jury.bounces || jury.bounces === RINGS.count)
  )
    return `Wreck · ${jury.switches}/${SWAP_LIMIT} swaps. ${primary}. ${secondary}!`;
  const cue = rolling ? 'mid-bounce' : 'on dirt';
  if (jury.bounces < RINGS.count)
    return `Wreck · ${jury.bounces}/${RINGS.count} bounces. ${primary} ${cue} for more!`;
  const more = shortOfTen(jury, 'punches');
  const tally = more
    ? plural(more, 'punch', 'punches') + ' shy of 10'
    : plural(jury.punches, 'punch', 'punches');
  return `Wreck · ${tally}! ${primary} ${cue}.`;
}

/** Pick a useful, specific dare. Actual unfinished event goals have priority. */
export function juryAdvice(
  game: GameState,
  jury: Verdict,
  { primary = 'Tap left', secondary = 'Tap right' }: JudgeControls = {},
) {
  const [spin, filth, wreck] = jury.marks;
  const lowest = Math.min(...jury.marks);
  const rolling = (game.contentVersion ?? 0) >= 11;
  if (lowest === 10) return 'Three tens. Somebody shagged the entire jury.';
  if (lowest === wreck && !jury.bounces)
    return wreckDare(jury, primary, secondary, rolling);
  if (lowest === spin) return spinDare(game, jury, secondary);
  if (lowest === filth) return filthDare(game, jury, primary, secondary);
  return wreckDare(jury, primary, secondary, rolling);
}

function Goose({ seat, mark }: { seat: number; mark: number }) {
  return (
    <i
      className={'judge-goose goose-' + seat + (mark >= 6 ? ' ecstatic' : '')}
      aria-hidden="true"
    />
  );
}

function plural(count: number, one: string, many = one + 's') {
  return count + ' ' + (count === 1 ? one : many);
}

function reasons(game: GameState, j: Verdict, controls?: JudgeControls) {
  const wings = controls?.primary
    ? j.wings + ' × ' + controls.primary
    : plural(j.wings, 'left tap');
  return [
    plural(j.rolls, 'spin') +
      ' · ' +
      plural(j.riders, 'rider') +
      ' · ' +
      cue(game) +
      ' in the air',
    wings + ' in flight · ' + plural(j.farts, 'fart') + ' after impact',
    plural(j.bounces, 'bounce') +
      ' · ' +
      plural(j.punches, 'punch', 'punches') +
      ' · ' +
      plural(j.switches, 'swap') +
      (j.switches >= SWAP_LIMIT ? ' (' + SWAP_LIMIT + ' paid)' : ''),
  ];
}

/** Both the numbers and the bird's joy come from the actual paddle marks. */
export function JudgeCards({
  grades,
  live,
}: {
  grades: Verdict['marks'];
  live: boolean;
}) {
  const labels = ['Technique', 'Drama', 'Nerve'];
  return (
    <div className="judge-cards">
      {GEESE.map(({ name, taste, seat: i }) => (
        <div className="judge-card" key={name} title={live ? name : undefined}>
          <Goose seat={i} mark={grades[i]} />
          <div className="judge-paddle">
            <b>{grades[i].toFixed(1)}</b>
            <span>{live ? taste : labels[i]}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Each judge pays for the whole performance only once, when the shoe falls. */
export function JuryReceipts({
  game,
  jury,
  controls,
}: {
  game: GameState;
  jury: Verdict;
  controls?: JudgeControls;
}) {
  const lines = reasons(game, jury, controls);
  return (
    <>
      {GEESE.map(({ name, taste, seat: i }) => (
        <li key={name} className="juror-fee">
          <Goose seat={i} mark={jury.marks[i]} />
          <span>
            {name} · {taste} {jury.marks[i].toFixed(1)}
            <small>{lines[i]}</small>
          </span>
          <b>+{judgeTip(jury.marks[i])}</b>
        </li>
      ))}
    </>
  );
}
