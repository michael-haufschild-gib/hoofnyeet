import type { GameEvent, GameState } from '../../game-state';

// The two crossings answer one another. Save the broad splash for
// the spring. The first bite gets a low double chomp and the second
// jet answers it with a shorter burst of liquid on the glass.
// All five recordings are already warm before even the shortest run.
// Each line sets the take, volume, pitch, duration in seconds and gain.
const beats = {
  crossing: ['blood-bag', 0.94, 1.04, 0.17, 1.37],
  skid: ['giblet-pop', 0.69, 1.18, 0.23, 1],
  bed: ['water', 0.98, 1.13, 0.365, 0.95],
  rise: ['teethchomp', 0.96, 0.83, 0.272, 1.38],
  fall: ['splat', 0.96, 1.17, 0.168, 1.55],
} as const;

/** One receipt on the frame the hoof lands or a new jet opens. */
export function spraySound(
  s: GameState,
  beat: keyof typeof beats,
  x = s.x,
  y = s.y,
) {
  if ((s.contentVersion ?? 0) < 11) return;
  const [sound, value] = beats[beat];
  s.events.push({
    kind: 'crew',
    foley: true,
    id: `${s.round}-spray-${beat}`,
    sound,
    value,
    x,
    y,
  });
}

// One trimmed voice per event. Drop the silent half of each print
// before the next pickup and give the controls the better slots.
const takes = Object.values(beats).map(([sound, , pitch, seconds, level]) => ({
  sound,
  pitch,
  seconds,
  level,
  // Reclaim a spent tail only. Yield even to a ring pickup (0).
  priority: -0.5,
  gap: 0,
  solo: true,
}));

/** Keep the original pitch and Gentle rules on every other use. */
export function sprayTake(e?: GameEvent) {
  if (e?.kind !== 'crew' || !e.foley || !e.id?.includes('-spray-')) return;
  return takes.find(({ sound }) => sound === e.sound);
}
