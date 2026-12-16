import { useEffect, useState } from 'react';
import { isMuted, onMuteChange, setMuted, startMusic } from '../lib/sound';

/** Music on/off, top right. The choice is remembered on this phone. */
export function MusicButton() {
  const [muted, setLocal] = useState(isMuted());

  useEffect(() => onMuteChange(setLocal), []);

  const toggle = () => {
    if (muted) {
      setMuted(false);
      startMusic();
    } else {
      setMuted(true);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={!muted}
      className="fixed right-4 top-4 z-40 inline-flex h-11 items-center gap-2 rounded-full border-[1.5px] border-gold-300/60 bg-pine-950/60 px-3.5 text-sm font-bold text-gold-200 backdrop-blur-sm transition-colors hover:border-gold-300 hover:bg-pine-700/70"
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor" stroke="none" />
        {muted ? (
          <path d="M16 9.5l5 5m0-5l-5 5" />
        ) : (
          <>
            <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
            <path d="M18.2 6.5a8 8 0 0 1 0 11" />
          </>
        )}
      </svg>
      <span>{muted ? 'Music off' : 'Music on'}</span>
    </button>
  );
}
