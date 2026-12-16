import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { adminCall, type AdminAction, type AdminParticipant, type AdminResult } from './lib/api';
import { readSetting, writeSetting } from './lib/device';

const PASS_KEY = 'niec-ss-admin';
const OFFLINE = "Couldn't reach the database. Check your internet and try again.";

const PROBLEMS: Record<string, string> = {
  locked: 'The draw is already made, so the list is locked. Reset the game to change it.',
  too_few: 'Add at least 3 people before the draw.',
  already_drawn: 'The draw was already made. It stays fixed until you reset the game.',
  duplicate: 'Someone on the list already has that name.',
  bad_name: 'A name cannot be empty.',
  unknown_action: 'That action is not supported.',
};

type Ok = Extract<AdminResult, { ok: true }>;
type Confirm = { kind: 'draw' } | { kind: 'reset' } | { kind: 'remove'; person: AdminParticipant } | null;

export default function Admin() {
  const [pass, setPass] = useState(() => readSetting(PASS_KEY) ?? '');
  const [data, setData] = useState<Ok | null>(null);
  const [gateError, setGateError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const lock = useCallback((message: string | null = null) => {
    writeSetting(PASS_KEY, null);
    setPass('');
    setData(null);
    setGateError(message);
  }, []);

  const run = useCallback(
    async (passcode: string, action: AdminAction, payload: Record<string, unknown> = {}, quiet = false): Promise<boolean> => {
      if (!quiet) {
        setBusy(true);
        setError(null);
      }
      try {
        const result = await adminCall(passcode, action, payload);
        if (result.ok) {
          setData(result);
          return true;
        }
        if (result.code === 'unauthorized') lock("That passcode isn't right.");
        else setError(PROBLEMS[result.code] ?? 'Something went wrong.');
        return false;
      } catch {
        if (!quiet) setError(OFFLINE);
        return false;
      } finally {
        if (!quiet) setBusy(false);
      }
    },
    [lock],
  );

  // Open straight away when this device remembers the passcode.
  useEffect(() => {
    if (pass && !data) void run(pass, 'list');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the reveal statuses fresh while the page is open.
  useEffect(() => {
    if (!pass || !data) return;
    const refresh = () => {
      if (!document.hidden) void run(pass, 'list', {}, true);
    };
    const timer = window.setInterval(refresh, 20000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [pass, data !== null, run]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) {
    return (
      <Gate
        busy={busy}
        error={gateError ?? error}
        onSubmit={async (entered) => {
          setGateError(null);
          if (await run(entered, 'list')) {
            writeSetting(PASS_KEY, entered);
            setPass(entered);
          }
        }}
      />
    );
  }

  return <Dashboard data={data} busy={busy} error={error} onAction={(action, payload) => run(pass, action, payload)} onLock={() => lock()} />;
}

/* ------------------------------------------------------------------ passcode gate */

function Gate({ busy, error, onSubmit }: { busy: boolean; error: string | null; onSubmit: (passcode: string) => void }) {
  const [value, setValue] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value.trim()) onSubmit(value.trim());
  };
  return (
    <main className="screen mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <form onSubmit={submit} className="ledger p-7">
        <h1 className="font-display text-4xl leading-none text-berry-600">Santa's list</h1>
        <p className="mt-3 font-medium text-ink/75">Admin page for NIEC Secret Santa. Enter the admin passcode to open it.</p>
        <label htmlFor="passcode" className="mt-6 block text-sm font-bold">
          Admin passcode
        </label>
        <input
          id="passcode"
          type="password"
          autoComplete="current-password"
          className="ledger-input mt-1.5"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
        />
        {error && (
          <p className="mt-3 text-sm font-bold text-berry-700" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn-ink mt-5 w-full" disabled={busy || !value.trim()}>
          {busy ? 'Opening...' : 'Open admin'}
        </button>
        <a href="/" className="mt-5 block text-center text-sm font-semibold text-ink/70 underline underline-offset-4">
          Back to the staff page
        </a>
      </form>
    </main>
  );
}

/* ------------------------------------------------------------------ dashboard */

function Dashboard({
  data,
  busy,
  error,
  onAction,
  onLock,
}: {
  data: Ok;
  busy: boolean;
  error: string | null;
  onAction: (action: AdminAction, payload?: Record<string, unknown>) => Promise<boolean>;
  onLock: () => void;
}) {
  const [names, setNames] = useState('');
  const [showAssigned, setShowAssigned] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const people = data.participants;
  const drawn = Boolean(data.drawn_at);
  const revealed = people.filter((p) => p.revealed_at).length;
  const link = window.location.origin;

  const addNames = async (e: FormEvent) => {
    e.preventDefault();
    const list = names.split(/[\n,]+/).map((n) => n.trim()).filter(Boolean);
    if (list.length && (await onAction('add', { names: list }))) setNames('');
  };

  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    if (editing && (await onAction('rename', { id: editing.id, name: editing.name }))) setEditing(null);
  };

  const confirmed = async () => {
    if (!confirm) return;
    if (confirm.kind === 'draw') await onAction('draw');
    if (confirm.kind === 'reset') {
      if (await onAction('reset')) setShowAssigned(false);
    }
    if (confirm.kind === 'remove') await onAction('remove', { id: confirm.person.id });
    setConfirm(null);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the link is visible to copy by hand */
    }
  };

  return (
    <main className="screen mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">
      <div className="ledger p-5 sm:p-8">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-4xl leading-none text-berry-600 sm:text-5xl">Santa's list</h1>
            <p className="mt-2 font-medium text-ink/75">NIEC Secret Santa admin. Only you can open this page.</p>
          </div>
          <button type="button" className="btn-line" onClick={onLock}>
            Lock admin
          </button>
        </header>

        <dl className="mt-6 grid grid-cols-3 gap-2 rounded-xl bg-ink/[0.06] p-3 text-center sm:gap-4 sm:p-4">
          <Stat label="Participants" value={String(people.length)} />
          <Stat label="Draw" value={drawn ? 'Done' : 'Not yet'} note={drawn ? formatWhen(data.drawn_at!) : undefined} />
          <Stat label="Revealed" value={drawn ? `${revealed} of ${people.length}` : 'None yet'} />
        </dl>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <label htmlFor="staff-link" className="text-sm font-bold">
            Link for the WhatsApp group
          </label>
          <div className="flex w-full gap-2">
            <input id="staff-link" readOnly value={link} className="ledger-input" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="btn-line shrink-0 !min-h-[46px]" onClick={copyLink}>
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
        </div>

        {error && (
          <p className="mt-5 rounded-lg bg-berry-600/10 px-4 py-3 text-sm font-bold text-berry-700" role="alert">
            {error}
          </p>
        )}

        {/* ---- main actions ---- */}
        <section className="mt-7">
          {!drawn ? (
            <>
              <form onSubmit={addNames}>
                <label htmlFor="add-names" className="text-sm font-bold">
                  Add staff names
                </label>
                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="add-names"
                    className="ledger-input"
                    placeholder="Khusbu, Abiral, Suman"
                    value={names}
                    onChange={(e) => setNames(e.target.value)}
                  />
                  <button type="submit" className="btn-ink btn-ink--green shrink-0" disabled={busy || !names.trim()}>
                    Add
                  </button>
                </div>
                <p className="mt-1.5 text-sm text-ink/65">Separate several names with commas.</p>
              </form>

              <div className="mt-6 border-t-2 border-dashed border-ink/20 pt-6">
                <button type="button" className="btn-ink w-full sm:w-auto" disabled={busy || people.length < 3} onClick={() => setConfirm({ kind: 'draw' })}>
                  Generate the draw
                </button>
                <p className="mt-2 text-sm text-ink/65">
                  {people.length < 3 ? 'Add at least 3 people first.' : 'One click gives everyone a person. After that the list is locked.'}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-ink btn-ink--green" onClick={() => setShowAssigned((v) => !v)}>
                  {showAssigned ? 'Hide assignments' : 'Show assignments'}
                </button>
                <button type="button" className="btn-line !min-h-[46px]" disabled={busy} onClick={() => void onAction('list')}>
                  Refresh
                </button>
                <button type="button" className="btn-line !min-h-[46px] sm:ml-auto" disabled={busy} onClick={() => setConfirm({ kind: 'reset' })}>
                  Reset game
                </button>
              </div>
              <p className="mt-2 text-sm text-ink/65">
                Assignments stay hidden so you don't spoil your own surprise. The list is locked: to add or remove someone, reset the game and draw again.
              </p>
            </>
          )}

          {confirm && (
            <div className="mt-4 rounded-xl border-2 border-berry-600 bg-white/70 p-4" role="alertdialog" aria-label="Please confirm">
              <p className="font-bold">
                {confirm.kind === 'draw' && `Generate the draw for ${people.length} people?`}
                {confirm.kind === 'reset' && 'Reset the whole game?'}
                {confirm.kind === 'remove' && `Remove ${confirm.person.name} from the list?`}
              </p>
              <p className="mt-1 text-sm text-ink/75">
                {confirm.kind === 'draw' && 'This fixes who gives to whom. Names cannot be added or removed afterwards unless you reset.'}
                {confirm.kind === 'reset' && 'This erases the draw and every reveal. Staff will have to open the link again after the new draw.'}
                {confirm.kind === 'remove' && 'You can add them again before the draw.'}
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" className="btn-ink" disabled={busy} onClick={() => void confirmed()}>
                  {confirm.kind === 'draw' && 'Generate the draw'}
                  {confirm.kind === 'reset' && 'Reset game'}
                  {confirm.kind === 'remove' && 'Remove'}
                </button>
                <button type="button" className="btn-line !min-h-[46px]" onClick={() => setConfirm(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>

        {/* ---- the list ---- */}
        <section className="mt-8">
          {people.length === 0 ? (
            <p className="rounded-xl border-2 border-dashed border-ink/25 p-6 text-center font-medium text-ink/70">No names yet. Add the staff above to start.</p>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b-2 border-ink/80 text-sm">
                  <th className="py-2 pr-2 font-bold">Participant</th>
                  <th className="hidden px-2 py-2 font-bold sm:table-cell">Assigned person</th>
                  <th className="px-2 py-2 font-bold">Status</th>
                  <th className="py-2 pl-2 text-right font-bold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => {
                  const assigned = !drawn ? 'Not drawn yet' : showAssigned ? (p.gives_to ?? '') : 'Hidden';
                  const isEditing = editing?.id === p.id;
                  return (
                    <tr key={p.id} className="border-b border-dashed border-ink/25 align-middle">
                      <td className="py-3 pr-2">
                        {isEditing ? (
                          <form onSubmit={saveName} className="flex gap-2">
                            <input
                              aria-label={`New name for ${p.name}`}
                              className="ledger-input !min-h-[40px] max-w-[11rem]"
                              value={editing.name}
                              onChange={(e) => setEditing({ id: p.id, name: e.target.value })}
                              autoFocus
                            />
                            <button type="submit" className="btn-line" disabled={busy || !editing.name.trim()}>
                              Save
                            </button>
                          </form>
                        ) : (
                          <>
                            <span className="font-display text-xl leading-tight break-words">{p.name}</span>
                            {drawn && showAssigned && <span className="mt-0.5 block text-sm font-bold text-berry-700 sm:hidden">Gives to {assigned}</span>}
                          </>
                        )}
                      </td>
                      <td className={`hidden px-2 py-3 sm:table-cell ${drawn && showAssigned ? 'font-bold text-berry-700' : 'text-ink/60'}`}>{assigned}</td>
                      <td className="px-2 py-3">
                        {!drawn ? (
                          <span className="text-sm text-ink/60">Waiting</span>
                        ) : p.revealed_at ? (
                          <span className="inline-block rounded-full bg-pine-700 px-3 py-1 text-sm font-bold text-snow">Revealed</span>
                        ) : (
                          <span className="inline-block rounded-full border-[1.5px] border-ink/45 px-3 py-[3px] text-sm font-bold text-ink/75">Pending</span>
                        )}
                      </td>
                      <td className="py-3 pl-2">
                        <div className="flex flex-col items-end justify-end gap-1.5 sm:flex-row sm:flex-wrap">
                          {isEditing ? (
                            <button type="button" className="btn-line" onClick={() => setEditing(null)}>
                              Cancel
                            </button>
                          ) : (
                            <button type="button" className="btn-line" disabled={busy} onClick={() => setEditing({ id: p.id, name: p.name })}>
                              Rename
                            </button>
                          )}
                          {!drawn && !isEditing && (
                            <button type="button" className="btn-line" disabled={busy} onClick={() => setConfirm({ kind: 'remove', person: p })}>
                              Remove
                            </button>
                          )}
                          {drawn && p.locked && !isEditing && (
                            <button type="button" className="btn-line" disabled={busy} onClick={() => void onAction('unlock', { id: p.id })}>
                              Unlock
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {drawn && (
            <p className="mt-4 text-sm text-ink/65">
              Unlock: use it when someone changes phone or sees "already opened on another phone". They can then open their gift again and get the same person.
            </p>
          )}
        </section>
      </div>

      <p className="mt-6 text-center text-sm">
        <a href="/" className="font-semibold text-gold-200 underline underline-offset-4">
          Open the staff page
        </a>
      </p>
    </main>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-sm font-semibold text-ink/65">{label}</dt>
      <dd className="font-display text-2xl leading-tight sm:text-3xl">{value}</dd>
      {note && <dd className="text-xs text-ink/60">{note}</dd>}
    </div>
  );
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
}
