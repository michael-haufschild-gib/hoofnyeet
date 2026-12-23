import { useState, type CSSProperties } from 'react';
import { publicityStill, eyewitnessQuote } from './interviews';
import { Mic } from 'lucide-react';
import { FriendArt, Sticker } from '../arcade/sticker';
import type { RunState } from '@/lib/game/run';
import { relicArt } from '@/lib/game/catalogue/relics';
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
  glue: [
    'I went to see Dad at work.',
    'He’s on the shelves now.',
    'Top tube. Next to Uncle Frank.',
  ],
  chapel: [
    'I caught the bouquet.',
    'It was still holding his hand.',
    'He’s got a lovely grip.',
  ],
  vault: [
    'We made off with eight pints.',
    'Nine if you count my saddle.',
    'For fuck’s sake, don’t wring it out.',
  ],
  radio: [
    'They put a mic up my arse.',
    'Thought it was a wind instrument.',
    'I’m number two in Belgium.',
  ],
  hatchery: [
    'I felt it kick.',
    'The midwife said that was normal.',
    'The midwife is now two midwives.',
  ],
  uranus: [
    'We found life on Uranus.',
    'It asked us for some privacy.',
    'And a copy of yesterday’s paper.',
  ],
  morgue: [
    'Doctor Frostbite checked for a pulse.',
    'He found three under the bed.',
    'We’re keeping the bouncy one.',
  ],
  flume: [
    'They fished the toaster out.',
    'It coughed up a wedding ring.',
    'She said yes.',
  ],
  aviary: [
    'The dove left a little something.',
    'On the bronze horse.',
    'They’ve had to close the square.',
  ],
  crypt: [
    'The family came to the reading.',
    'The worm left it all to himself.',
    'Both halves are suing.',
  ],
  noon: [
    'They met at high noon.',
    'Only one of them drew.',
    'The other one coloured it in.',
  ],
  nebula: [
    'They found a planet full of life.',
    'They whisked it for a bit.',
    'Now there’s enough for everyone.',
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
  run,
  game,
  champion,
  gentle,
  onMic,
}: {
  pony: PonyId;
  run: RunState;
  game: GameState;
  champion: boolean;
  gentle?: boolean;
  onMic: () => void;
}) {
  const [index, ask] = useState(0);
  const name = PONIES.find((p) => p.id === pony)?.name ?? 'pony';
  const portrait = publicityStill(game, champion, pony, run);
  const lines = [...reports[game.world], ...portrait.comments];
  const answer = index
    ? lines[index - 1]
    : (portrait.opening?.answer ?? quote(game));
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
      <Portrait game={game} portrait={portrait} gentle={gentle} index={index} />
    </button>
  );
}

interface Still {
  game: GameState;
  portrait: ReturnType<typeof publicityStill>;
  gentle?: boolean;
}

function Prop({ game, portrait, gentle }: Still) {
  const { act, friend } = portrait.opening ?? {};
  if (friend) return <FriendArt id={friend} />;
  if (act === 'flags') return <Sticker name="flags" />;
  if (act === 'boot' || act === 'power') {
    const art =
      act === 'boot'
        ? '/arcade/stomp-' + game.world + '.webp'
        : relicArt(game.ability);
    return <img width={128} height={128} src={art} alt="" draggable={false} />;
  }
  const angel = gentle && (act === 'brain' || act === 'fart');
  return <i className={'ring-prop ' + (angel ? 'angel' : act)} />;
}

function Portrait({ portrait, index, ...props }: Still & { index: number }) {
  const act = index ? undefined : portrait.opening?.act;
  const pose = index ? (index % 2 ? 'lean' : 'snap') : (act ?? 'pose');
  const sheet: CSSProperties & { '--costume': string } = {
    '--costume': 'url("' + portrait.src + '")',
  };
  return (
    <span className="curtain-art" data-pose={pose} aria-hidden="true">
      <span className="interview-portrait">
        <span
          className="interview-sprite"
          data-skin={portrait.skin}
          data-mood={portrait.mood}
          style={sheet}
        >
          <img
            width={512}
            height={512}
            src={portrait.src}
            alt=""
            draggable={false}
          />
          <span className="m-bow" key={index}>
            <i className="m-belly" />
            <span className="m-nod">
              <i className="m-smile" />
              <span className="m-prize">
                <i className="m-prop" />
              </span>
            </span>
          </span>
        </span>
      </span>
      {act && (
        <span className="interview-prop">
          <Prop {...props} portrait={portrait} />
        </span>
      )}
    </span>
  );
}
