// A throwaway Postgres (PGlite) loaded with supabase/schema.sql.
// Used by the tests and by the local preview server. Never touches Supabase.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const TEST_PASS = 'local-test-passcode';

export async function createLocalDb() {
  const db = new PGlite();
  // Supabase already has these two roles; a blank Postgres does not.
  await db.exec('create role anon nologin; create role authenticated nologin;');
  await db.exec(readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
  const hash = createHash('sha256').update(TEST_PASS).digest('hex');
  await db.query('update ss_event set admin_hash = $1 where id = 1', [hash]);
  return db;
}

/** Call one of the ss_* functions the way the website does. */
export async function rpc(db, fn, args = {}) {
  const keys = Object.keys(args);
  const sql = `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`;
  const values = keys.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
  const res = await db.query(sql, values);
  return res.rows[0].r;
}
