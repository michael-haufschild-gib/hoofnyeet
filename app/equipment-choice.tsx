import { relicArt, relicById } from '@/lib/game/content';
import { pitOffer, type RunState } from '@/lib/game/run';

/**
 * Snapshot the build and its challenge rule when opening the swap dialog.
 * Only the four passive slots can trade places with the incoming perk.
 */
export interface ReplacementChoice extends Pick<
  RunState,
  'passives' | 'ability' | 'rules'
> {
  incoming: string;
}

/**
 * Asks which carried passive perk gives up its slot, listing the synergy pairs
 * each swap would gain or lose. `onChoose` receives the incoming and outgoing
 * relic ids; it is called once per click and never on render.
 */
export function EquipmentChoice({
  choice,
  onChoose,
}: {
  choice: ReplacementChoice;
  onChoose: (incoming: string, outgoing: string) => void;
}) {
  const incoming = relicById(choice.incoming);
  return (
    <div className="replacement">
      <div className="incoming-perk">
        <img src={relicArt(incoming.id)} alt="" width={72} height={64} />
        <div>
          <span>Make room for</span>
          <h3>{incoming.name}</h3>
        </div>
      </div>
      <div
        className="replacement-options"
        aria-label="Choose a perk to replace"
      >
        {choice.passives.map((id) => {
          const outgoing = relicById(id);
          const changes = pitOffer(choice, incoming.id, id);
          return (
            <button
              key={id}
              title={pitOffer(choice, id).description}
              onClick={() => onChoose(incoming.id, id)}
            >
              <span className="outgoing-perk">
                <img src={relicArt(id)} alt="" width={48} height={42} />
                <span>
                  <small>Replace</small>
                  <b>{outgoing.name}</b>
                </span>
              </span>
              {changes.gained.map((pair) => (
                <span key={pair.id} className="pair-change gained">
                  <b>Gain</b> {pair.effect}
                </span>
              ))}
              {changes.lost.map((pair) => (
                <span key={pair.id} className="pair-change lost">
                  <b>Lose</b> {pair.effect}
                </span>
              ))}
              {changes.warning && (
                <span className="pair-change lost">{changes.warning}</span>
              )}
              {!changes.warning &&
                !changes.gained.length &&
                !changes.lost.length && (
                  <span className="pair-change kept">
                    Existing pairs stay active
                  </span>
                )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
