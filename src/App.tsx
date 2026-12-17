import { useCallback, useEffect, useRef, useState } from 'react';
import { getState, reveal, type PublicState } from './lib/api';
import { getDeviceId } from './lib/device';
import { playRevealChime, startMusic } from './lib/sound';
import { Snow } from './components/Snow';
import { GiftBox } from './components/GiftBox';
import { Confetti } from './components/Confetti';
import { MusicButton } from './components/MusicButton';
import { IntroVideo } from './components/IntroVideo';

type Screen = 'home' | 'pick' | 'reveal';

interface Match {
  name: string;
  recipient: string;
}

const OFFLINE = "Couldn't reach Santa's list. Check your internet and try again.";

export default function App() {
  const [state, setState] = useState<PublicState | null>(null);
  const [failed, setFailed] = useState(false);
  const [screen, setScreen] = useState<Screen>('home');
  const [match, setMatch] = useState<Match | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setState(await getState(getDeviceId()));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
    // Fresh list whenever someone comes back to the tab (e.g. after Nabin makes the draw).
    const onVisible = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  // The team video plays first; the background music starts once it closes.
  const [intro, setIntro] = useState(true);
  const closeIntro = useCallback(() => {
    setIntro(false);
    startMusic();
  }, []);

  useEffect(() => {
    if (intro) return;
    const start = () => startMusic();
    window.addEventListener('pointerdown', start, { once: true });
    return () => window.removeEventListener('pointerdown', start);
  }, [intro]);

  const goHome = () => {
    setScreen('home');
    setNotice(null);
    void load();
  };

  const openGift = async (participantId: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const result = await reveal(participantId, getDeviceId());
      if (result.ok) {
        setMatch({ name: result.name, recipient: result.recipient });
        setScreen('reveal');
        return;
      }
      if (result.code === 'taken') {
        setNotice(`${result.name}'s gift was already opened on another phone. If you are ${result.name}, ask Nabin to unlock it.`);
      } else if (result.code === 'device_used') {
        setNotice(result.name ? `This phone already opened ${result.name}'s gift. One phone can open one name.` : 'This phone already opened a gift. One phone can open one name.');
        setScreen('home');
      } else if (result.code === 'not_drawn') {
        setNotice("The draw isn't ready yet.");
        setScreen('home');
      } else {
        setNotice('That name is no longer on the list. Pick again.');
      }
      void load();
    } catch {
      setNotice(OFFLINE);
    } finally {
      setBusy(false);
    }
  };

  const showAgain = () => {
    if (!state?.me) return;
    setMatch({ name: state.me.name, recipient: state.me.recipient });
    setScreen('reveal');
  };

  return (
    <>
      <Snow />
      <SnowHills />
      {!intro && <MusicButton />}
      {intro && <IntroVideo onClose={closeIntro} />}
      {screen === 'home' && (
        <Home
          state={state}
          failed={failed}
          notice={notice}
          onPick={() => {
            setNotice(null);
            setScreen('pick');
          }}
          onShowAgain={showAgain}
          onRetry={() => void load()}
        />
      )}
      {screen === 'pick' && state && <Pick state={state} busy={busy} notice={notice} onBack={goHome} onReveal={openGift} />}
      {screen === 'reveal' && match && <Reveal match={match} onDone={goHome} />}
    </>
  );
}

/* ------------------------------------------------------------------ home */

function Home({
  state,
  failed,
  notice,
  onPick,
  onShowAgain,
  onRetry,
}: {
  state: PublicState | null;
  failed: boolean;
  notice: string | null;
  onPick: () => void;
  onShowAgain: () => void;
  onRetry: () => void;
}) {
  const me = state?.me ?? null;
  const ready = Boolean(state?.drawn);
  const canAct = Boolean(state) && (ready || Boolean(me));
  const act = me ? onShowAgain : onPick;

  let hint: string | null = null;
  if (failed && !state) hint = OFFLINE;
  else if (!state) hint = "Checking Santa's list...";
  else if (me) hint = `Welcome back, ${me.name}.`;
  else if (!ready) hint = "The draw isn't ready yet. Come back when Nabin says go.";

  return (
    <main className="screen relative z-10 mx-auto flex min-h-dvh w-full max-w-5xl flex-col items-center px-5 pb-6 pt-20 text-center">
      <div className="flex w-full flex-1 flex-col items-center justify-center">
        <h1 className="font-display text-[clamp(3.5rem,17vw,5.25rem)] leading-[0.95] text-balance md:text-[4.75rem] lg:text-[5.75rem]">
          <span className="foil block md:inline">NIEC </span>
          <span className="foil block md:inline">SECRET </span>
          <span className="block whitespace-nowrap md:inline">
            <span className="foil">SANTA</span> <span className="inline-block -translate-y-[0.06em] text-[0.82em]">🎅</span>
          </span>
        </h1>
        <p className="mt-5 max-w-md text-lg font-semibold text-snow/90 md:text-xl">One team. One Christmas. A little mystery.</p>

        <button
          type="button"
          onClick={act}
          disabled={!canAct}
          aria-label={me ? 'Show my person again' : 'Pick my Secret Santa'}
          className="mt-6 rounded-3xl p-2 transition-transform duration-200 enabled:hover:scale-[1.04] enabled:active:scale-95 disabled:cursor-default"
        >
          <GiftBox phase="idle" className="w-[min(56vw,230px)] md:w-[270px] lg:w-[300px]" />
        </button>

        {failed && !state ? (
          <button type="button" className="btn-candy mt-4" onClick={onRetry}>
            Try again
          </button>
        ) : (
          <button type="button" className="btn-candy mt-4" onClick={act} disabled={!canAct}>
            {me ? 'Show My Person Again' : 'Pick My Secret Santa'}
          </button>
        )}

        <p className="mt-5 min-h-[3rem] max-w-sm text-base font-medium text-pine-300" role="status">
          {notice ?? hint}
        </p>
      </div>

      <footer className="mt-4 flex items-center gap-4 text-sm text-pine-300/80">
        <span>Made for the NIEC team, Putalisadak</span>
        <a href="/admin" className="font-semibold underline decoration-pine-300/40 underline-offset-4 hover:text-gold-200">
          Admin
        </a>
      </footer>
    </main>
  );
}

/* ------------------------------------------------------------------ pick your name */

function Pick({
  state,
  busy,
  notice,
  onBack,
  onReveal,
}: {
  state: PublicState;
  busy: boolean;
  notice: string | null;
  onBack: () => void;
  onReveal: (participantId: string) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const chosen = state.participants.find((p) => p.id === selected && !p.opened) ?? null;

  return (
    <main className="screen relative z-10 mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 pt-20">
      <div>
        <button type="button" className="btn-quiet" onClick={onBack}>
          Back
        </button>
        <h1 className="foil mt-6 font-display text-[clamp(2.5rem,11vw,3.75rem)] leading-none">Who are you?</h1>
        <p className="mt-3 max-w-md text-lg font-medium text-snow/85">Tap your own name. Each name opens on one phone only.</p>
      </div>

      <ul className="mt-7 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
        {state.participants.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              className="name-tag"
              aria-pressed={selected === p.id && !p.opened}
              disabled={p.opened || busy}
              onClick={() => setSelected(p.id)}
            >
              <span className="flex flex-col">
                <span>{p.name}</span>
                {p.opened && <span className="mt-0.5 font-sans text-xs font-bold">Already opened</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="sticky bottom-0 -mx-5 mt-auto bg-gradient-to-t from-pine-950 via-pine-950/95 to-transparent px-5 pb-6 pt-10 text-center">
        <p className="mb-3 min-h-[1.5rem] text-base font-semibold text-gold-200" role="status">
          {notice ?? (chosen ? `You are ${chosen.name}. This can't be changed later.` : '')}
        </p>
        <button type="button" className="btn-candy w-full max-w-sm" disabled={!chosen || busy} onClick={() => chosen && onReveal(chosen.id)}>
          {busy ? 'Opening...' : 'Reveal My Person'}
        </button>
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ the reveal */

function nameSize(name: string): string {
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length));
  if (longest <= 6) return 'clamp(2.9rem, 14.5vw, 4.25rem)';
  if (longest <= 9) return 'clamp(2.3rem, 10.5vw, 3.4rem)';
  return 'clamp(1.9rem, 8vw, 2.75rem)';
}

function Reveal({ match, onDone }: { match: Match; onDone: () => void }) {
  const [phase, setPhase] = useState<'shake' | 'open' | 'done'>('shake');
  const [origin, setOrigin] = useState({ x: 0.5, y: 0.7 });
  const giftRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    playRevealChime();
    const open = window.setTimeout(() => {
      const box = giftRef.current?.getBoundingClientRect();
      if (box) setOrigin({ x: (box.left + box.width / 2) / window.innerWidth, y: (box.top + box.height * 0.4) / window.innerHeight });
      setPhase('open');
    }, still ? 0 : 1050);
    const done = window.setTimeout(() => setPhase('done'), still ? 200 : 3200);
    return () => {
      window.clearTimeout(open);
      window.clearTimeout(done);
    };
  }, []);

  return (
    <main className="screen relative z-10 mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center px-5 pb-7 pt-20 text-center">
      <div className="flex w-full flex-1 flex-col items-center justify-center">
        {phase === 'shake' ? (
          <p className="foil font-display text-[clamp(2rem,9vw,3rem)] leading-tight">Opening your gift...</p>
        ) : (
          <>
            <div
              className="tag-pop relative w-full max-w-[380px] rounded-[22px] sm:max-w-[440px] bg-paper px-6 pb-7 pt-14 text-ink shadow-[0_8px_0_rgba(3,20,14,0.45),0_30px_60px_rgba(0,0,0,0.4)]"
              role="status"
              aria-live="polite"
            >
              <span aria-hidden="true" className="absolute left-1/2 top-5 h-5 w-5 -translate-x-1/2 rounded-full bg-pine-900 ring-4 ring-gold-400" />
              <p className="text-[0.82rem] font-extrabold tracking-[0.12em] text-ink/70">YOU ARE THE SECRET SANTA FOR...</p>
              <p className="mt-4 font-display uppercase leading-[0.95] text-berry-600 break-words" style={{ fontSize: nameSize(match.recipient) }}>
                {match.recipient} <span className="inline-block text-[0.7em]">🎁</span>
              </p>
              <div aria-hidden="true" className="mx-auto my-5 w-4/5 border-t-2 border-dashed border-ink/20" />
              <p className="text-lg font-bold leading-snug">Keep it secret. Make their Christmas special!</p>
            </div>
            <p className="rise-in mt-5 text-sm font-medium text-pine-300" style={{ animationDelay: '0.9s' }}>
              Opened as {match.name}. Only this phone can see it.
            </p>
          </>
        )}
      </div>

      <div ref={giftRef} className="mt-4">
        <GiftBox phase={phase === 'shake' ? 'shake' : 'open'} className="w-[min(44vw,190px)] md:w-[230px]" />
      </div>

      <div className="mt-3 flex h-[64px] items-start justify-center">
        {phase === 'done' && (
          <button type="button" className="btn-candy rise-in" onClick={onDone}>
            Done
          </button>
        )}
      </div>

      {phase !== 'shake' && <Confetti originX={origin.x} originY={origin.y} />}
    </main>
  );
}

/* ------------------------------------------------------------------ scenery */

function SnowHills() {
  return (
    <svg aria-hidden="true" viewBox="0 0 1440 220" preserveAspectRatio="none" className="pointer-events-none fixed inset-x-0 bottom-0 z-0 h-[16vh] min-h-[90px] w-full">
      <path d="M0 120 C 240 40, 420 60, 720 130 C 1010 198, 1220 90, 1440 110 L 1440 220 L 0 220 Z" fill="#ffffff" opacity="0.06" />
      <path d="M0 170 C 300 100, 520 190, 800 160 C 1080 130, 1250 180, 1440 150 L 1440 220 L 0 220 Z" fill="#ffffff" opacity="0.09" />
    </svg>
  );
}
