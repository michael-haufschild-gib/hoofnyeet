import { useState } from 'react';
import { publicityStill, eyewitnessQuote } from './interviews';
import { Mic } from 'lucide-react';
import { CREW } from '@/lib/game/catalogue/crew';
import { PONIES, type PonyId } from '@/lib/game/catalogue/cosmetics';
import type { WorldId } from '@/lib/game/content';
import type { GameState } from '@/lib/game/simulation';

const reports: Record<WorldId, readonly string[]> = {
  farm: [
    'The barn was there when I arrived.',
    'The stewards have my other half.',
    'We train separately.',
  ],
  candy: [
    'My dentist just bought a yacht.',
    'There’s a sprinkle in my ear.',
    'It’s been in there since Tuesday.',
  ],
  carnival: [
    'My legs are still on the ride.',
    'They’ve waved twice.',
    'Once to me. Once to the press.',
  ],
  office: [
    'Payroll counted me twice.',
    'My hindquarters are on salary.',
    'I’m on a rolling contract.',
  ],
  moon: [
    'One small step. Several large dents.',
    'Houston, I’ve eaten the samples.',
    'All of them. Even the bag.',
  ],
  afterlife: [
    'I was met by a bright light.',
    'It was the lost property office.',
    'I signed for three bags of myself.',
  ],
  reef: [
    'His Majesty said I looked flushed.',
    'He offered me a seat.',
    'I should’ve asked what the chain did.',
  ],
  feast: [
    'I asked what was in the gravy.',
    'The waiter went for a mirror.',
    'He’s gone back for a bigger one.',
  ],
  jurassic: [
    'I found a perfectly preserved tail.',
    'About ten seconds old.',
    'The museum won’t give it back.',
  ],
  opera: [
    'She hit the high C.',
    'I hit the entire brass section.',
    'They’ve got me in the programme as a rest.',
  ],
  gut: [
    'I went in as a pilgrim.',
    'I came out in instalments.',
    'Part two is still in the gift shop.',
  ],
  clock: [
    'The cuckoo came out at six.',
    'I came out at a quarter past.',
    'The rest of me goes off at seven.',
  ],
};

function finishQuote(game: GameState) {
  const stomp = game.wreck?.show?.stomp;
  if (!stomp?.strike) return;
  return stomp.charge.apex
    ? 'Nailed it. Who wears a size 600?'
    : 'I distinctly remember ordering a pair.';
}

function quote(game: GameState) {
  const show = game.wreck?.show;
  if (game.failed) return 'Was that the practice one?';
  const finish = eyewitnessQuote(game) ?? finishQuote(game);
  if (finish) return finish;
  if ((show?.perfect ?? 0) >= 4) return 'I’m on very good terms with the turf.';
  if (game.bossHits) return 'The boss has asked for my insurance.';
  if (game.crew?.team.length === 6) return 'I’ve been declared a team event.';
  if (show?.lastCall)
    return CREW[show.lastCall.friend].name + ' has custody of my tail.';
  if (game.flips >= 6) return 'Would you hold the horizon still?';
  return 'A photo finish. In six envelopes.';
}

/** Tap for a second opinion. Each world has a short interview of its own. */
export function CurtainCall({
  pony,
  game,
  champion,
  onMic,
}: {
  pony: PonyId;
  game: GameState;
  champion: boolean;
  onMic: () => void;
}) {
  const [index, ask] = useState(0);
  const name = PONIES.find((p) => p.id === pony)?.name ?? 'pony';
  const portrait = publicityStill(game, champion, pony);
  const lines = [...reports[game.world], ...portrait.comments];
  const answer = index ? lines[index - 1] : quote(game);
  return (
    <button
      className="curtain-call"
      aria-label={'Interview ' + name}
      aria-describedby="interview-answer"
      onClick={() => {
        ask((current) => (current + 1) % (lines.length + 1));
        onMic();
      }}
    >
      <span className="interview">
        <Mic size={22} aria-hidden="true" />
        <span>
          <b className="interview-name" data-pony={pony} aria-hidden="true">
            {name}
          </b>
          <span aria-live="polite">
            <span
              id="interview-answer"
              className="interview-reply"
              key={answer}
            >
              {answer}
            </span>
          </span>
        </span>
      </span>
      <span className="curtain-art">
        <img
          width={512}
          height={512}
          src={portrait.src}
          alt=""
          draggable={false}
        />
      </span>
    </button>
  );
}
