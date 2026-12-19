import { sceneRate } from '@/lib/game/data/motion-clock';
import { PHYSICS, type GameState } from '@/lib/game/simulation';

function ArchivedSpeed({ game }: { game: GameState }) {
  const span = PHYSICS.maxSpeed - PHYSICS.minSpeed;
  const speed = Math.round(
    100 * Math.max(0, (game.speed - PHYSICS.minSpeed) / span),
  );
  return (
    <div className="hud-metric gallop-meter">
      <span>
        Speed <b>{speed}%</b>
      </span>
      <meter
        className="speed-track"
        aria-label="Speed"
        value={speed}
        min={0}
        max={100}
      />
    </div>
  );
}

/** A fixed-width counter keeps both hands visible during the leap.
 * Earlier challenge invitations retain their original speed readout. */
export function Takeoff({ game }: { game: GameState }) {
  if ((game.contentVersion ?? 0) < 10) return <ArchivedSpeed game={game} />;
  const v = game.vault;
  if (v)
    return (
      <fieldset
        className="hud-metric gallop-meter launch-hits"
        aria-label="Launch antics"
      >
        <strong>
          <i aria-hidden="true" className="ring-prop buck" />
          <span className="sr-only">Bucks </span>
          {v.bucks}
        </strong>
        <strong>
          <i aria-hidden="true" className="ring-prop bite" />
          <span className="sr-only">Bites </span>
          {v.bites}
        </strong>
      </fieldset>
    );
  const moving = game.phase !== 'countdown' && !game.firstRun;
  const speed = game.phase === 'runup' ? game.speed : game.vx;
  return (
    <div className="hud-metric gallop-meter">
      <span>Speed</span>
      <strong>
        {moving ? Math.round((speed * sceneRate(game)) / 10) : 0}
        <small> m/s</small>
      </strong>
    </div>
  );
}
