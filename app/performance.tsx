import { judged } from '@/lib/game/acts/jury';
import {
  JudgeCards,
  JuryReceipts,
  type JudgeControls,
} from './scoreboard/geese';
import type { SummaryProps } from './scoreboard/summary';
import { LandingLesson } from './scoreboard/landing-lesson';
import type { GameState } from '@/lib/game/simulation';
import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '@/components/ui/collapsible';
import {
  routineChain,
  routineJudges,
  routineRingScore,
  TRICKS,
  type Routine,
  type RoutineElement,
  type Trick,
} from '@/lib/game/routine';

/**
 * The line under the live score: the settled verdict once the routine is in,
 * the name of the trick being held, or the prompt to keep linking.
 */
function styleCaption(r: Routine, trick?: Trick): string {
  if (r.settled && r.jury)
    return r.jury.paid ? '+' + r.jury.paid + ' from judges' : 'Judges watching';
  if (r.settled) return r.cleanFinish ? 'Clean finish' : 'Points saved';
  if (trick) return TRICKS[trick].name;
  return 'Roll · link · mix it up';
}

/**
 * Live scoring panel for a flight: running style points, the current link
 * count and whichever trick is being held. Renders nothing before the launch
 * or when the attempt carries no routine.
 */
export function StyleReadout({ game }: { game: GameState }) {
  const r = game.routine;
  if (!r || !game.launched) return null;
  const chain = routineChain(r, game.sceneTime ?? game.time);
  const last = r.elements[r.elements.length - 1];
  const trick = r.active?.trick ?? last?.trick;
  return (
    <div
      className={`style-readout ${chain > 1 ? 'is-linked' : ''}`}
      aria-label="Style score"
    >
      <span>
        Style {chain > 1 && <b className="style-chain">{chain} LINK</b>}
      </span>
      <strong>{game.style.toLocaleString()}</strong>
      <small>{styleCaption(r, trick)}</small>
      {r.active && (
        <progress
          aria-label="Complete rotation"
          max={1}
          value={game.flipProgress}
        />
      )}
    </div>
  );
}

// Scroll to the start of a whole scorecard row. Moving by the exact
// overlap with the last goose can leave half a title at the top.
function alignReceipt(viewport: HTMLElement, hidden: number) {
  const roof = viewport.getBoundingClientRect().top;
  for (const row of viewport.querySelectorAll(
    '.result-overview > *, .result-distance, .result-measure, .routine-summary',
  )) {
    const jump = row.getBoundingClientRect().top - roof;
    if (jump >= hidden) return jump;
  }
  return hidden;
}

/**
 * Scrolls the freshly opened breakdown into view inside the result panel's own
 * scroll owner. Does nothing when the panel has no owner, or when that owner is
 * `display: contents` and therefore not the element that scrolls.
 */
function revealPanel(panel: HTMLDivElement | null) {
  const viewport = panel?.closest<HTMLElement>('.result-content');
  if (!panel || !viewport || getComputedStyle(viewport).display === 'contents')
    return;
  // Keep the three reasons together, inside this result's scroll owner.
  // scrollIntoView would also scroll the clipped arena on short screens.
  const jury = panel.querySelector('.juror-fee:nth-child(3)');
  const bottom =
    jury?.getBoundingClientRect().bottom ??
    panel.getBoundingClientRect().top + Math.min(48, panel.clientHeight);
  const hidden = bottom - viewport.getBoundingClientRect().bottom + 6;
  if (hidden <= 0) return;
  const reduced =
    !!viewport.closest('.reduced-motion') ||
    matchMedia('(prefers-reduced-motion: reduce)').matches;
  viewport.scrollBy({
    top: jury ? alignReceipt(viewport, hidden) : hidden,
    behavior: reduced ? 'instant' : 'smooth',
  });
}

/** Runs the reveal on the frame after the panel opens, and cancels it if the
 * panel closes again first. */
function useRevealOnExpand(
  expanded: boolean,
  details: RefObject<HTMLDivElement | null>,
) {
  useEffect(() => {
    if (!expanded) return;
    const frame = requestAnimationFrame(() => revealPanel(details.current));
    return () => cancelAnimationFrame(frame);
  }, [expanded, details]);
}

/** The three point pools as they add up on the collapsed summary row. */
function RoutineEquation({ r }: { r: Routine }) {
  return (
    <span className="routine-equation">
      <span>
        <b>{r.technical}</b> technique
      </span>
      <i>+</i>
      <span>
        <b>{r.artistry}</b> flair
      </span>
      <i>+</i>
      <span>
        <b>{r.finish}</b> finish
      </span>
    </span>
  );
}

/** Trick, ring and best-link counts, plus the affordance that opens the list. */
function RoutineTally({ r }: { r: Routine }) {
  return (
    <span className="routine-expand">
      {r.completed} {r.completed === 1 ? 'trick' : 'tricks'}
      {r.ringCount > 0 &&
        ` · ${r.ringCount} ${r.ringCount === 1 ? 'ring' : 'rings'}`}{' '}
      · best {r.bestChain}
      -link <span aria-hidden="true">⌄</span>
    </span>
  );
}

/** Why one scored trick earned what it did, in the order the rules apply. */
function elementNote(e: RoutineElement): string {
  if (!e.clean) return 'Unfinished · no points';
  if (e.low) return 'Low finish · extra flair';
  if (e.repeat > 0) return 'Repeat · smaller bonus';
  return TRICKS[e.trick].instruction;
}

/** One scored trick in the ledger, with its note and the points awarded. */
function LedgerRow({ e }: { e: RoutineElement }) {
  return (
    <li>
      <span>
        {TRICKS[e.trick].name}
        <small>{elementNote(e)}</small>
      </span>
      <b>{e.clean ? `+${e.base + e.bonus}` : '—'}</b>
    </li>
  );
}

/**
 * The expanded breakdown: points carried over from tricks the frame no longer
 * lists, every scored trick, the ring award and the closing variety points.
 */
function RoutineLedger({
  game,
  r,
  rings,
  earlier,
  controls,
}: {
  controls?: JudgeControls;
  game: GameState;
  r: Routine;
  rings: number;
  earlier: number;
}) {
  return (
    <ol className="routine-ledger" aria-label="Scored tricks">
      {r.jury && <JuryReceipts game={game} jury={r.jury} controls={controls} />}
      {earlier > 0 && (
        <li>
          <span>Earlier tricks</span>
          <b>+{earlier}</b>
        </li>
      )}
      {r.elements.map((e) => (
        <LedgerRow key={e.id} e={e} />
      ))}
      {r.ringCount > 0 && (
        <li>
          <span>
            {r.ringCount} {r.ringCount === 1 ? 'ring' : 'rings'}
            <small>Included in technique</small>
          </span>
          <b>+{rings}</b>
        </li>
      )}
      {!!r.crewPoints && (
        <li>
          <span>
            Crash crew<small>Included in flair</small>
          </span>
          <b>+{r.crewPoints}</b>
        </li>
      )}
      <li className="routine-finish">
        <span>
          Variety & finish
          <small>
            {r.cleanFinish
              ? 'Completed before touchdown'
              : 'Variety points kept'}
          </small>
        </span>
        <b>+{r.finish}</b>
      </li>
    </ol>
  );
}

/**
 * The judges' verdict card for a finished routine: three paddle grades, the
 * scoring equation, and a collapsible per-trick ledger that scrolls itself into
 * view when opened. Spins, filthy flight and wrecks can all earn marks.
 */
export function RoutineVerdict({
  game,
  goal,
  controls,
}: {
  controls?: JudgeControls;
  game: GameState;
  goal?: SummaryProps['goal'];
}) {
  const [expanded, setExpanded] = useState(false);
  const details = useRef<HTMLDivElement>(null);
  useRevealOnExpand(expanded, details);
  const r = game.routine;
  if (!judged(r)) return null;
  const grades = routineJudges(r);
  const rings = routineRingScore(r);
  const earlier = Math.max(
    0,
    r.technical +
      r.artistry -
      rings -
      (r.crewPoints ?? 0) -
      r.elements.reduce((sum, e) => sum + (e.clean ? e.base + e.bonus : 0), 0),
  );
  return (
    <Collapsible
      className={r.jury ? 'routine-verdict live-jury' : 'routine-verdict'}
      onOpenChange={setExpanded}
    >
      <LandingLesson game={game} goal={goal} controls={controls} />
      <CollapsibleTrigger
        className="routine-summary"
        aria-label="Judges and routine breakdown"
      >
        <JudgeCards grades={grades} live={!!r.jury} />
        {r.jury ? (
          <span className="routine-expand">
            Judges +{r.jury.paid.toLocaleString('en-US')} style ·{' '}
            {expanded ? 'Close' : 'Why?'} <span aria-hidden="true">⌄</span>
          </span>
        ) : (
          <>
            <RoutineEquation r={r} />
            <RoutineTally r={r} />
          </>
        )}
      </CollapsibleTrigger>
      <CollapsibleContent className="routine-scroll" ref={details}>
        <RoutineLedger
          game={game}
          r={r}
          rings={rings}
          earlier={earlier}
          controls={controls}
        />
      </CollapsibleContent>
    </Collapsible>
  );
}
