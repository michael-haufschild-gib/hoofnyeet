import { relicArt, relicById, synergies } from '@/lib/game/content';
import { items, type RunState } from '@/lib/game/run';

/** Only one-shot games with a dealt or shared set use this reveal. */
export function hasDeal(run: RunState | null): run is RunState {
  return (
    run?.mode === 'quick' &&
    (run.passives.length > 0 || run.ability !== 'spring')
  );
}

/** Full effects stay available between beats, and before accepting a challenge. */
export function QuickLedger({ run }: { run: RunState | null }) {
  if (!hasDeal(run)) return null;
  const gear = items(run);
  return (
    <section className="draw-ledger" aria-label="Borrowed gear">
      {synergies(gear).map((bonus) => (
        <p key={bonus.id}>
          <strong>{bonus.name}</strong> {bonus.effect}
        </p>
      ))}
      {gear.map((id) => {
        const relic = relicById(id);
        return (
          <div key={id}>
            <img src={relicArt(id)} alt="" width={40} height={40} />
            <span>
              <strong>{relic.name}</strong> {relic.description}
            </span>
          </div>
        );
      })}
    </section>
  );
}
