import { useId } from 'react';

export type GiftPhase = 'idle' | 'shake' | 'open';

/** The red gift with the gold ribbon. The motion for each phase lives in index.css. */
export function GiftBox({ phase = 'idle', className = '' }: { phase?: GiftPhase; className?: string }) {
  const id = useId().replace(/:/g, '');
  const red = `red-${id}`;
  const lid = `lid-${id}`;
  const gold = `gold-${id}`;
  const stripes = `stripes-${id}`;
  const glow = `glow-${id}`;

  return (
    <svg viewBox="0 0 240 250" className={`gift gift--${phase} ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={red} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#e63a50" />
          <stop offset="0.45" stopColor="#c8102e" />
          <stop offset="1" stopColor="#8a0a20" />
        </linearGradient>
        <linearGradient id={lid} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#f04a5f" />
          <stop offset="0.45" stopColor="#d51835" />
          <stop offset="1" stopColor="#9a0c24" />
        </linearGradient>
        <linearGradient id={gold} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#fdf0c4" />
          <stop offset="0.3" stopColor="#f3d27a" />
          <stop offset="0.6" stopColor="#d9a733" />
          <stop offset="1" stopColor="#f3d27a" />
        </linearGradient>
        <pattern id={stripes} width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
          <rect width="7" height="18" fill="#ffffff" opacity="0.075" />
        </pattern>
        <radialGradient id={glow}>
          <stop offset="0" stopColor="#fff3c4" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#f3d27a" stopOpacity="0.45" />
          <stop offset="1" stopColor="#f3d27a" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse className="gift__shadow" cx="120" cy="237" rx="86" ry="9" fill="#02110c" opacity="0.35" />

      <g className="gift__all">
        <ellipse className="gift__glow" cx="120" cy="96" rx="125" ry="92" fill={`url(#${glow})`} opacity="0" />

        {/* box */}
        <rect x="42" y="112" width="156" height="118" rx="9" fill={`url(#${red})`} />
        <rect x="42" y="112" width="156" height="118" rx="9" fill={`url(#${stripes})`} />
        <rect x="106" y="112" width="28" height="118" fill={`url(#${gold})`} />
        <rect x="42" y="112" width="156" height="15" fill="#3d0410" opacity="0.32" />
        <rect className="gift__inside" x="47" y="110" width="146" height="11" rx="4" fill="#3d0410" />

        {/* lid and bow lift off together */}
        <g className="gift__lid">
          <rect x="30" y="86" width="180" height="36" rx="8" fill={`url(#${lid})`} />
          <rect x="30" y="86" width="180" height="36" rx="8" fill={`url(#${stripes})`} />
          <rect x="103" y="86" width="34" height="36" fill={`url(#${gold})`} />
          <rect x="36" y="90" width="168" height="3" rx="1.5" fill="#ffffff" opacity="0.3" />

          <path d="M120 88 C 108 54, 62 40, 56 68 C 52 90, 96 94, 120 88 Z" fill={`url(#${gold})`} />
          <path d="M120 88 C 132 54, 178 40, 184 68 C 188 90, 144 94, 120 88 Z" fill={`url(#${gold})`} />
          <path d="M111 83 C 101 66, 77 57, 72 70 C 69 81, 94 86, 111 83 Z" fill="#8f6410" opacity="0.5" />
          <path d="M129 83 C 139 66, 163 57, 168 70 C 171 81, 146 86, 129 83 Z" fill="#8f6410" opacity="0.5" />
          <path d="M112 92 L 96 116 L 108 112 L 114 122 L 122 94 Z" fill="#d9a733" />
          <path d="M128 92 L 144 116 L 132 112 L 126 122 L 118 94 Z" fill="#e9b949" />
          <rect x="107" y="70" width="26" height="24" rx="8" fill="#f8e3a8" stroke="#b8861f" strokeWidth="1.5" />
        </g>
      </g>

      {/* twinkles */}
      <path className="gift__spark" d="M30 60 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4z" fill="#fdf0c4" />
      <path className="gift__spark" d="M212 44 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" fill="#fdf0c4" />
      <path className="gift__spark" d="M218 150 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5z" fill="#fdf0c4" />
    </svg>
  );
}
