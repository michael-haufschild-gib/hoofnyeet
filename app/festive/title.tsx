import type { SyntheticEvent } from 'react';
import { isFestive } from '@/lib/game/festive/season';
import { Sticker, type StickerName } from '../arcade/sticker';
import './title.css';

/** A seasonal drawing in both formats. They stay on the source elements,
 * for the reason given at the title drawings in sky-circus.tsx. */
function FestiveDrawing(props: {
  name: 'festive-head' | 'festive-stamp';
  alt: string;
  onLoad: (event: SyntheticEvent<HTMLImageElement>) => void;
  className?: string;
}) {
  const { name, alt, onLoad, className } = props;
  return (
    <picture className={className}>
      <source srcSet={'/arcade/' + name + '.avif'} type="image/avif" />
      <source srcSet={'/arcade/' + name + '.webp'} type="image/webp" />
      <img alt={alt} onLoad={onLoad} />
    </picture>
  );
}

// The stamp waits for its own drawing, then the whole poster takes the hit.
function ink({ currentTarget }: SyntheticEvent<HTMLImageElement>) {
  currentTarget.closest('.cover-art')?.setAttribute('data-stamped', '');
}

/** Snow and blinking lights behind the poster. */
export function WinterSky() {
  if (!isFestive()) return null;
  return (
    <div className="winter" aria-hidden="true">
      <div className="winter-farm">
        <i className="winter-bulbs" />
        <i className="winter-bulbs" />
        <i className="winter-bulbs" />
      </div>
      <i className="winter-snow" />
      <i className="winter-snow" />
    </div>
  );
}

/** A sleigh with a return ticket, and a few fat flakes close to the player. */
export function WinterShow() {
  if (!isFestive()) return null;
  return (
    <>
      <div className="winter-farm winter-show" aria-hidden="true">
        <div className="winter-air">
          <i className="yule yule-sleigh" />
          <i className="yule yule-return" />
        </div>
        <i className="yule yule-puff" />
        <i className="yule yule-loot" />
        <i className="yule yule-eye" />
      </div>
      <i className="winter-snow near" aria-hidden="true" />
    </>
  );
}

/** Slammed over the logo by a hoof in a red sleeve. */
export function EditionStamp() {
  if (!isFestive()) return null;
  return (
    <div className="edition">
      <FestiveDrawing
        name="festive-stamp"
        alt="Christmas Edition"
        onLoad={ink}
      />
      <i className="edition-print" />
      <i className="edition-stamper" />
    </div>
  );
}

// The hat falls once the head that will wear it is there.
function dress({ currentTarget }: SyntheticEvent<HTMLImageElement>) {
  currentTarget.closest('.boop')?.setAttribute('data-dressed', '');
}

/** Her head in the hat, drawn as one piece. It stands in for the bare one. */
export function DressedHead() {
  if (!isFestive()) return null;
  return (
    <FestiveDrawing
      className="m-dressed"
      name="festive-head"
      alt=""
      onLoad={dress}
    />
  );
}

/** What the hat looks like on its way down, and the helmet it replaces. */
export function SantaHat() {
  if (!isFestive()) return null;
  return (
    <>
      <i className="m-helmet" />
      <i className="m-santa" />
    </>
  );
}

const SWAPS: Partial<Record<StickerName, string>> = {
  carrot: 'yule-bauble',
  shoe: 'yule-ginger',
};

/** Loose gear in the sky, or whatever fell off the tree. */
export function LooseGear({ name }: { name: StickerName }) {
  const swap = isFestive() && SWAPS[name];
  if (!swap) return <Sticker name={name} />;
  return <i className={'yule ' + swap} aria-hidden="true" />;
}
