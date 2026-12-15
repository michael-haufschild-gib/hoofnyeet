import type { CSSProperties } from 'react';
import { Star } from 'lucide-react';
import type { Stripe } from './approach';

function marks(
  stripe: Stripe,
): CSSProperties & { '--mark-width': string; '--mark-left': string } {
  return {
    '--mark-width': stripe.width * 100 + '%',
    '--mark-left': (stripe.left + stripe.width / 2) * 100 + '%',
  };
}

function needle(
  eye?: number,
): (CSSProperties & { '--needle': string }) | undefined {
  if (eye === undefined) return;
  return { '--needle': moveEye(eye) };
}

/** The right edge carries the pointer. Travel left from the end so the\n * transparent part of the layer cannot widen the phone viewport. */
export function moveEye(eye: number) {
  return 'translate3d(' + ((eye - 1) * 100).toFixed(2) + '%,0,0)';
}

/** The same rail and eye for the jumping and bouncing windows. */
export function Dial({
  green,
  gold,
  eye,
}: {
  green: Stripe;
  gold: Stripe | null;
  eye?: number;
}) {
  return (
    <span className="bank-rail">
      <span className="bank-green" style={marks(green)} />
      {gold && (
        <span className="bank-gold" style={marks(gold)}>
          <Star fill="currentColor" strokeWidth={2} />
        </span>
      )}
      <span className="bank-cursor" style={needle(eye)}>
        <svg viewBox="-11 -2 22 32" aria-hidden="true">
          <path
            d="M-3 7V22L0 27L3 22V7Z"
            fill="#fff8d4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle
            cy="6"
            r="7"
            fill="white"
            stroke="currentColor"
            strokeWidth="2.6"
          />
          <circle cy="7" r="4" fill="#27c9ff" stroke="currentColor" />
          <circle cy="8" r="2.7" fill="currentColor" />
          <circle cx="-1.8" cy="5.6" r="1.4" fill="white" />
        </svg>
      </span>
    </span>
  );
}
