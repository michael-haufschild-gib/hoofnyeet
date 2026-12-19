import { memo } from 'react';
import { avoidRepeatedSubmit } from '../screens/shell-actions';

/** One loose eyeball doubles as the front pip. */
export const LoadedDie = memo(function LoadedDie() {
  return (
    <svg
      viewBox="0 0 80 80"
      className="loaded-die"
      aria-hidden="true"
      fill="currentColor"
      stroke="currentColor"
      strokeLinejoin="round"
    >
      <g transform="rotate(-14 40 40)">
        <path
          fill="#fffbe6"
          strokeWidth="5"
          d="M7 22 Q7 15 14 13 L37 5 Q42 3 47 5 L68 14 Q74 16 74 22 L72 53 Q72 59 67 62 L49 73 Q45 76 39 74 L13 66 Q7 64 7 57Z"
        />
        <path
          fill="#ed945e"
          strokeWidth="3.5"
          d="M44 31 72 19 70 53Q70 58 65 61L47 72Q44 74 44 70Z"
        />
        <path
          fill="#ffdda2"
          strokeWidth="3.5"
          d="M9 19 45 31 45 72Q44 74 39 72L14 64Q9 63 9 57Z"
        />
        <path
          fill="#fff9db"
          stroke="none"
          d="M11 22 43 32 40 60Q39 64 34 63L18 58Q13 56 13 51Z"
        />
        <ellipse
          cx="27"
          cy="46"
          rx="14"
          ry="16"
          fill="white"
          strokeWidth="3.5"
        />
        <g className="pip">
          <ellipse
            cx="30"
            cy="46"
            rx="9"
            ry="11"
            fill="#42d9ff"
            strokeWidth="2"
          />
          <ellipse cx="31" cy="45" rx="6" ry="8" />
          <circle cx="28" cy="41" r="3.6" fill="white" stroke="none" />
        </g>
        <g stroke="none">
          <ellipse cx="52" cy="35" rx="3.4" ry="5" />
          <ellipse cx="64" cy="31" rx="3.4" ry="5" />
          <ellipse cx="52" cy="57" rx="3.4" ry="5" />
          <ellipse cx="64" cy="51" rx="3.4" ry="5" />
          <ellipse cx="30" cy="16" rx="5.5" ry="3.7" />
          <ellipse cx="52" cy="17" rx="5.5" ry="3.7" />
        </g>
      </g>
    </svg>
  );
});

/** Draw another course from the level list or the final scorecard. */
export function SurpriseButton({
  onClick,
  disabled = false,
  quick = false,
}: {
  onClick: () => void;
  disabled?: boolean;
  quick?: boolean;
}) {
  return (
    <button
      className="arcade-button shuffle"
      aria-label={quick ? 'Quick play' : 'Surprise me'}
      title="Random world, power and three new perks"
      disabled={disabled}
      onKeyDown={avoidRepeatedSubmit}
      onClick={onClick}
    >
      <LoadedDie />
      <span>
        {quick ? 'QUICK PLAY' : 'SURPRISE ME'}{' '}
        <small>{quick ? 'All new gear + world' : 'New world + gear'}</small>
      </span>
    </button>
  );
}
