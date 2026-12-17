import { useEffect, useRef, useState } from 'react';
import { Confetti } from './Confetti';

type Phase = 'ready' | 'playing' | 'ended';

/** The team's Christmas video. Shown on every visit, before anything else. */
export function IntroVideo({ onClose }: { onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<Phase>('ready');

  const play = () => {
    const v = video.current;
    if (!v) return;
    v.currentTime = 0;
    v.muted = false;
    setPhase('playing');
    void v.play().catch(() => {
      // Sound blocked: play silently rather than not at all.
      v.muted = true;
      void v.play().catch(() => setPhase('ready'));
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="A Christmas message from the NIEC team"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-pine-950/80 px-4 py-6 backdrop-blur-[3px]"
    >
      <button type="button" onClick={onClose} className="btn-quiet absolute left-4 top-4 z-10">
        {phase === 'ended' ? 'Close' : 'Skip'}
      </button>

      <h2 className="screen foil mb-5 max-w-xl text-center font-display text-[clamp(2.1rem,9vw,3.5rem)] leading-[0.95]">
        {phase === 'ended' ? 'Merry Christmas, team!' : 'Psst. Watch this first.'}
      </h2>

      <div className="intro-frame relative w-full max-w-[860px]">
        <div className="relative overflow-hidden rounded-[14px] bg-black">
          <video
            ref={video}
            src="/intro.mp4"
            poster="/intro-poster.jpg"
            playsInline
            preload="auto"
            className="block aspect-video w-full"
            onEnded={() => {
              if (video.current) video.current.currentTime = 2.0; // rest on a bright frame, not the fade-out
              setPhase('ended');
            }}
            onClick={() => phase === 'playing' && video.current?.paused && void video.current.play()}
          />
          {phase !== 'playing' && (
            <button
              type="button"
              onClick={play}
              aria-label={phase === 'ended' ? 'Watch again' : 'Play the video'}
              className="group absolute inset-0 flex items-center justify-center bg-pine-950/35 transition-colors hover:bg-pine-950/20"
            >
              <span className="play-ring flex h-20 w-20 items-center justify-center rounded-full border-2 border-gold-300 bg-berry-600 shadow-[0_6px_0_#7e0a1e,0_18px_40px_rgba(0,0,0,0.45)] transition-transform group-hover:scale-105 sm:h-24 sm:w-24">
                {phase === 'ended' ? (
                  <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="#fff9ee" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 12a9 9 0 1 0 3-6.7" />
                    <path d="M3 4v5h5" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="38" height="38" aria-hidden="true">
                    <path d="M8 5.5v13l10.5-6.5z" fill="#fff9ee" />
                  </svg>
                )}
              </span>
            </button>
          )}
        </div>
      </div>

      <p className="mt-4 min-h-[1.5rem] text-center text-base font-semibold text-pine-300">
        {phase === 'ready' && 'Sound on. Tap play.'}
      </p>

      {phase === 'ended' && (
        <button type="button" className="btn-candy rise-in mt-1" onClick={onClose}>
          Pick My Secret Santa
        </button>
      )}

      {phase === 'ended' && <Confetti originX={0.5} originY={0.45} />}
    </div>
  );
}
