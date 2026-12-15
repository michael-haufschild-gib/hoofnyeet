import { useEffect, useRef, useState } from 'react';
import {
  listIncidentCards,
  loadIncident,
  type IncidentCardSummary,
} from '@/lib/game/sharing';
import type { Recording } from '@/lib/game/session/model';
import { archiveRecording } from '@/lib/game/sharing/story';

interface Shelf {
  cards: IncidentCardSummary[];
  listing: boolean;
  opening?: IncidentCardSummary['id'];
  error: string;
}

function readProblem(cause: unknown) {
  if (cause instanceof Error && cause.name === 'Error') return cause.message;
  return 'Couldn’t read saved landings. Check site storage and try again.';
}

function matchesRow(a: IncidentCardSummary, b: IncidentCardSummary) {
  return (
    a.id === b.id &&
    a.created === b.created &&
    a.name === b.name &&
    a.distance === b.distance &&
    a.havoc === b.havoc
  );
}

async function refreshShelf(): Promise<Shelf> {
  try {
    return { cards: await listIncidentCards(), listing: false, error: '' };
  } catch (cause) {
    return { cards: [], listing: false, error: readProblem(cause) };
  }
}

async function fetchClip(
  card: IncidentCardSummary,
  current: () => boolean,
  open: (recording: Recording) => void,
  fail: (error: string) => void,
) {
  let incident;
  try {
    incident = await loadIncident(card.id);
  } catch (cause) {
    return fail(readProblem(cause));
  }
  if (!current()) return;
  if (!incident || !matchesRow(incident, card))
    return fail('That landing is no longer saved. Pick another or refresh.');
  open(archiveRecording(incident));
}

/**
 * Keep only index keys in React. Any new read or dismissal retires the pending
 * list or selection, even if the next visit shows the exact same five rows.
 */
export function useIncidents() {
  const ticket = useRef(0);
  const [shelf, publish] = useState<Shelf>({
    cards: [],
    listing: false,
    error: '',
  });
  function cancel() {
    ticket.current++;
  }
  useEffect(() => cancel, []);
  async function refresh() {
    const turn = ++ticket.current;
    publish({ cards: [], listing: true, error: '' });
    const result = await refreshShelf();
    if (turn === ticket.current) publish(result);
  }
  function select(
    card: IncidentCardSummary,
    open: (recording: Recording) => void,
  ) {
    const turn = ++ticket.current;
    publish({ ...shelf, opening: card.id, error: '' });
    function fail(error: string) {
      if (turn === ticket.current)
        publish({ ...shelf, opening: undefined, error });
    }
    return fetchClip(card, () => turn === ticket.current, open, fail);
  }
  return { ...shelf, cancel, refresh, select };
}

/** The current five scores and callbacks for loading one film at a time. */
export type IncidentShelf = ReturnType<typeof useIncidents>;
