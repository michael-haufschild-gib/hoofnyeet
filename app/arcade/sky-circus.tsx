import { useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';
import { FriendArt, Sticker, type Friend } from './sticker';
import { titleDrawings, posterSources } from '../poster';
import {
  DressedHead,
  EditionStamp,
  LooseGear,
  SantaHat,
} from '../festive/title';
import './marquee/flight.css';
import './marquee/lettering.css';

// Let <picture> pick one atlas at native density. Its load event also
// handles an orientation change that promotes the image to a larger size.
function hangSheet({ currentTarget }: SyntheticEvent<HTMLImageElement>) {
  const frame = currentTarget.closest<HTMLElement>('.boop,.wordmark');
  frame?.style.setProperty('--paint', `url("${currentTarget.currentSrc}")`);
  frame?.setAttribute('data-painted', '');
}

/** Keep both formats on source elements. In a client-rendered picture,
 * WebKit can fetch an img's fallback before React attaches its sources. */
function TitleDrawing({ name }: { name: keyof typeof titleDrawings }) {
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
        onLoad={hangSheet}
        width={width}
        height={height}
        alt={alt}
        draggable={false}
        fetchPriority="high"
      />
    </picture>
  );
}

const Wordmark = () => (
  <span className="m-typePress" aria-hidden="true">
    <i className="m-typeFlash" />
    <i className="m-typeSpark" />
    <i className="m-typeDash" />
    <i className="m-typeH" />
    <i className="m-typeF" />
    <span className="m-typeFar">
      <i className="m-typeOh" />
      <span className="m-typeIrisPeek">
        <i className="m-typeIris" />
      </span>
    </span>
    <span className="m-typeNear">
      <i className="m-typeO" />
      <span className="m-typeEyePeek">
        <i className="m-typeEye" />
      </span>
    </span>
    <i className="m-typeAmp" />
    <i className="m-typeEe" />
    <i className="m-typeE" />
    <i className="m-typeT" />
    <i className="m-typeY" />
  </span>
);

/** One responsive sheet supplies the full lettering performance. The two
 * O's can look down at the pony without changing the accessible heading. */
export function TitleLogo() {
  return (
    <h1 className="arcade-logo">
      <span className="wordmark">
        <TitleDrawing name="wordmark" />
        <Wordmark />
      </span>
    </h1>
  );
}

// Spine groups carry the entire pose. Leaves occupy the trimmed ink only.
// The button stays planted under the player's finger through the recoil.
function Buttercup() {
  return (
    <>
      <TitleDrawing name="buttercup" />
      <span className="m-boing" aria-hidden="true">
        <span className="m-sail">
          <i className="m-tail" />
          <i className="m-farHind" />
          <i className="m-farFore" />
          <i className="m-barrel" />
          <i className="m-hind" />
          <i className="m-fore" />
          <span className="m-jerk">
            <span className="m-look">
              <span className="m-dent">
                <i className="m-mane" />
                <i className="m-face" />
                <DressedHead />
                <i className="m-eye" />
                <i className="m-farEye" />
                <i className="m-lids" />
                <i className="m-tongue" />
                <i className="m-spit" />
              </span>
              <SantaHat />
            </span>
          </span>
        </span>
      </span>
    </>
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
      fill="url(#pony-trail)"
    >
      <defs>
        <linearGradient id="pony-trail">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".26" stopColor="white" />
          <stop offset="1" stopColor="white" />
        </linearGradient>
      </defs>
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
    <span className="sky-surprise" aria-hidden="true" data-cast={visitor.id}>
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
  const name = 'animationName' in motion ? String(motion.animationName) : '';
  if (name.startsWith('pony-booped-')) {
    motion.currentTime = 0;
    return;
  }
  if (motion.playState !== 'finished') return;
  const timing = motion.effect?.getTiming();
  if (!timing || (timing.iterations ?? 1) <= 1) return;
  // Scatter starts mid-swing. Pick it up at the matching full turn.
  // Stars already start at rest and keep their staggered delays.
  motion.currentTime =
    name === 'scatter' ? Number(timing.duration) + (timing.delay ?? 0) : 0;
}

/** A poster with independent wind, loose gear and a button disguised as a pony. */
export function SkyCircus({ onCall }: { onCall: (friend: Friend) => void }) {
  const scene = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(0);
  function tap() {
    const next = CAST[count % CAST.length];
    if (next) onCall(next.id);
    scene.current?.parentElement
      ?.getAnimations?.({ subtree: true })
      .forEach(stir);
    setCount(count + 1);
  }
  return (
    <div className="sky-scene" ref={scene}>
      {count > 0 && <Visitor key={count} count={count} />}
      <Wind />
      <div className="loose-carrot">
        <LooseGear name="carrot" />
      </div>
      <div className="loose-shoe">
        <LooseGear name="shoe" />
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
      <EditionStamp />
      <button
        type="button"
        className="boop"
        aria-label="Boop Buttercup"
        onClick={tap}
      >
        <Buttercup />
      </button>
    </div>
  );
}
