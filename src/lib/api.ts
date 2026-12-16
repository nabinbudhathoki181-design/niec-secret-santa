// Everything the website asks the database. The rules themselves live in
// supabase/schema.sql; these are thin wrappers around its three functions.
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isConfigured = Boolean(url && key);

const supabase = isConfigured
  ? createClient(url!, key!, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
  : null;

export interface PublicParticipant {
  id: string;
  name: string;
  /** Someone has already opened this name's gift box. */
  opened: boolean;
}

export interface PublicState {
  title: string;
  drawn: boolean;
  participants: PublicParticipant[];
  /** Set when this phone has already opened a gift box. */
  me: { id: string; name: string; recipient: string } | null;
}

export type RevealResult =
  | { ok: true; name: string; recipient: string }
  | { ok: false; code: 'not_drawn' | 'taken' | 'device_used' | 'not_found' | 'bad_device'; name?: string };

export interface AdminParticipant {
  id: string;
  name: string;
  gives_to: string | null;
  revealed_at: string | null;
  /** Their gift is tied to a phone. Unlock lets them open it on another one. */
  locked: boolean;
}

export type AdminResult =
  | { ok: true; drawn_at: string | null; participants: AdminParticipant[] }
  | { ok: false; code: 'unauthorized' | 'locked' | 'too_few' | 'already_drawn' | 'duplicate' | 'bad_name' | 'unknown_action' };

export type AdminAction = 'list' | 'add' | 'rename' | 'remove' | 'draw' | 'reset' | 'unlock';

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Supabase is not configured');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export const getState = (device: string) => call<PublicState>('ss_state', { p_device: device });

export const reveal = (participantId: string, device: string) =>
  call<RevealResult>('ss_reveal', { p_participant: participantId, p_device: device });

export const adminCall = (passcode: string, action: AdminAction, data: Record<string, unknown> = {}) =>
  call<AdminResult>('ss_admin', { p_pass: passcode, p_action: action, p_data: data });
