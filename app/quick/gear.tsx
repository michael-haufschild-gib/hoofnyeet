import { relicArt, relicById, synergies, worldById } from '@/lib/game/content';
import { items, type RunState } from '@/lib/game/run';

// Two seconds between the draw and the gun. Save the full descriptions for Pause.
const labels: Record<string, string> = {
  beans: 'Beans',
  wings: 'Wings',
  rocket: 'Jetpack',
  feather: 'Feather',
  acrobat: 'Flips',
  tailwind: 'Wind',
  rubber: 'Rubber',
  heavy: 'Lead',
  confetti: 'Confetti',
  spikes: 'Spikes',
  aftershock: 'Blast',
  pinball: 'Pinball',
  magnet: 'Magnet',
  honey: 'Honey',
  sheepish: 'Sheep',
  piano: 'Piano',
  loose: 'Loose bits',
  ghostly: 'Soul',
  helmet: 'Helmets',
  eyes: 'Eyes',
  long: 'Neck',
  eject: 'Eject',
  honk: 'Honk',
  ghost: 'Possess',
  blackhole: 'Vortex',
  spring: 'Spring',
  dynamite: 'Nuke',
  dentures: 'Teeth',
  carbon: 'Xerox',
  flush: 'Flush',
  disco: 'Disco',
  frog: 'Lick',
  cod: 'Cod',
  sneeze: 'Snot',
  beater: 'Whisk',
  balloon: 'Kidney',
  bees: 'Bees',
  cupid: 'Cupid',
  pepper: 'Chilli',
  trifle: 'Jelly',
  auditor: 'Tax',
  hatch: 'Egg',
  defib: 'Zap',
  lifering: 'Duck',
  teapot: 'Tea',
  fridge: 'Fridge',
  tram: 'Bus',
  jury: 'Judge',
  vows: 'Bride',
  pinata: 'Piñata',
  rat: 'Rat',
  molar: 'Tooth',
  valve: 'Pump',
  udder: 'Milk',
  wig: 'Wig',
  coil: 'Coil',
  giblets: 'Guts',
};

/** Only one-shot games with a dealt or shared set use this reveal. */
export function hasDeal(run: RunState | null): run is RunState {
  return (
    run?.mode === 'quick' &&
    (run.passives.length > 0 || run.ability !== 'spring')
  );
}

/** A one-beat title for the act, with a little card for each perk and the power. */
export function QuickReveal({ run, beat }: { run: RunState; beat: number }) {
  const gear = items(run);
  const [bonus] = synergies(gear);
  return (
    <div className="countdown quick-reveal">
      <b key={beat}>{beat || 'GO!'}</b>
      <div className="draw-ticket">
        <strong>{worldById(run.world).name}</strong>
        <div className="draw-stickers">
          {gear.map((id) => (
            <span key={id} className={id === run.ability ? 'draw-power' : ''}>
              <img src={relicArt(id)} width={64} height={64} alt="" />
              {labels[id]}
            </span>
          ))}
        </div>
        {bonus && (
          <span className="draw-bonus">
            {bonus.name}
            <small>{bonus.effect}</small>
          </span>
        )}
      </div>
    </div>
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
