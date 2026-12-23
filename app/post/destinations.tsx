import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  WORLDS,
  worldById,
  type WorldId,
  type WorldDefinition,
} from '@/lib/game/content';

interface DestinationsProps {
  label: string;
  current: WorldId;
  turn: (value: WorldId) => void;
  report: (world: WorldDefinition) => string;
}

/** A native picker lists each world's progress. The adjacent arrows wrap at both ends. */
export function Destinations({
  label,
  current,
  turn,
  report,
}: DestinationsProps) {
  const index = WORLDS.findIndex((w) => w.id === current);
  function pick(next: number) {
    const world = WORLDS[(next + WORLDS.length) % WORLDS.length];
    if (world) turn(world.id);
  }
  return (
    <div className="mail-address">
      <button onClick={() => pick(index - 1)} aria-label="Previous world">
        <ChevronLeft />
      </button>
      <label>
        <span>
          {worldById(current).name} <ChevronDown size={18} />
        </span>
        <select
          aria-label={label}
          value={current}
          onChange={(event) => pick(event.currentTarget.selectedIndex)}
        >
          {WORLDS.map((world) => (
            <option key={world.id} value={world.id}>
              {world.name} · {report(world)}
            </option>
          ))}
        </select>
      </label>
      <button onClick={() => pick(index + 1)} aria-label="Next world">
        <ChevronRight />
      </button>
    </div>
  );
}
