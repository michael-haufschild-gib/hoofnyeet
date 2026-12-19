import { useLayoutEffect, useRef, useState } from 'react';
import { FriendArt, Sticker, type Friend } from './sticker';
import { titleDrawings, posterSources } from '../poster';

/** Keep both formats on source elements. In a client-rendered picture,
 * WebKit can fetch an img's fallback before React attaches its sources. */
export function TitleDrawing({ name }: { name: keyof typeof titleDrawings }) {
  const { width, height, alt, sizes } = titleDrawings[name];
  return (
    <picture>
      <source
        type="image/avif"
        srcSet={posterSources(name, 'avif')}
        sizes={sizes}
      />
      <source
        type="image/webp"
        srcSet={posterSources(name, 'webp')}
        sizes={sizes}
      />
      <img
        width={width}
        height={height}
        alt={alt}
        draggable={false}
        fetchPriority="high"
      />
    </picture>
  );
}

const CAST: { id: Friend; shout: string }[] = [
  { id: 'eggatha', shout: 'B’GAWK!' },
  { id: 'porkchop', shout: 'OINK!' },
  { id: 'flaps', shout: 'ARF!' },
  { id: 'honcho', shout: 'FIRED!' },
  { id: 'moonique', shout: 'MOO!' },
  { id: 'quack', shout: 'SQUEAK!' },
];

/** Drawn in the arc of the flight, behind the pony's silhouette. */
function Wind() {
  return (
    <svg
      className="sky-wind"
      viewBox="0 0 660 512"
      aria-hidden="true"
      fill="white"
    >
      <path d="M-58 417 Q150 271 344 211 Q174 258 -58 417M-18 452Q155 328 362 267Q188 311 -18 452" />
      <path
        opacity=".67"
        d="M-76 451Q115 300 306 244Q120 285 -76 451M-30 395Q39 339 143 296Q57 325 -30 395M214 418Q328 351 482 312Q334 342 214 418"
      />
      <path d="M70 356Q127 320 223 278Q125 312 70 356M228 448Q319 395 421 369Q326 386 228 448M69 274L183 216L105 250Z" />
      <path
        opacity=".55"
        d="M83 377Q119 350 185 323Q126 340 83 377M-11 393Q22 366 85 334Q16 362 -11 393"
      />
    </svg>
  );
}

/** A small secret. Each boop flings the next recruit along a gravity arc. */
function Visitor({ count }: { count: number }) {
  const visitor = CAST[(count - 1) % CAST.length];
  const flight = useRef<HTMLSpanElement>(null);
  const [landed, setLanded] = useState(false);
  useLayoutEffect(() => {
    // A motion setting can cancel the throw or suppress it entirely.
    // Retire it in either case so it cannot fly on the next settings change.
    if (!flight.current?.getAnimations) return;
    const lob = flight.current.getAnimations()[0];
    let here = true;
    const land = () => {
      if (here) setLanded(true);
    };
    void (lob?.finished ?? Promise.resolve()).then(land, land);
    return () => {
      here = false;
    };
  }, []);
  if (!visitor || landed) return null;
  return (
    <span className="sky-surprise" aria-hidden="true">
      <b>{visitor.shout}</b>
      <span className="sky-throw" ref={flight}>
        <span className="sky-hop">
          {visitor.id === 'eggatha' ? (
            <Sticker name="hen" />
          ) : (
            <FriendArt id={visitor.id} />
          )}
        </span>
      </span>
    </span>
  );
}

// Let the sky settle after its opening loops. A tap can restart a resting
// layer without interrupting a moving one or replaying a previous throw.
function stir(motion: Animation) {
  if (motion.playState !== 'finished') return;
  const timing = motion.effect?.getTiming();
  if (!timing || (timing.iterations ?? 1) <= 1) return;
  // Scatter starts mid-swing. Pick it up at the matching full turn.
  // Stars already start at rest and keep their staggered delays.
  motion.currentTime =
    'animationName' in motion && motion.animationName === 'scatter'
      ? Number(timing.duration) + (timing.delay ?? 0)
      : 0;
}

/** A poster with independent wind, loose gear and a button disguised as a pony. */
export function SkyCircus({ onCall }: { onCall: (friend: Friend) => void }) {
  const scene = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(0);
  function tap() {
    const next = CAST[count % CAST.length];
    if (next) onCall(next.id);
    scene.current?.getAnimations?.({ subtree: true }).forEach(stir);
    setCount(count + 1);
  }
  return (
    <div className="sky-scene" ref={scene}>
      <Wind />
      <div className="loose-carrot">
        <Sticker name="carrot" />
      </div>
      <div className="loose-shoe">
        <Sticker name="shoe" />
      </div>
      <div className="loose-hen">
        <Sticker name="hen" />
      </div>
      <div className="sky-stars" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
      <button
        type="button"
        className="boop"
        aria-label="Boop Buttercup"
        onClick={tap}
      >
        <TitleDrawing name="buttercup" />
      </button>
      {count > 0 && <Visitor key={count} count={count} />}
    </div>
  );
}
