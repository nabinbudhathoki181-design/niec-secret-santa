// A stand-in for Supabase on your own computer, for trying the site without
// touching the real database:
//   1. node test/local-api.mjs
//   2. VITE_SUPABASE_URL=http://localhost:54321 VITE_SUPABASE_ANON_KEY=local npm run dev
// Admin passcode here is "local-test-passcode". Data is forgotten when it stops.
import { createServer } from 'node:http';
import { createLocalDb, rpc, TEST_PASS } from './local-db.mjs';

const ALLOWED = new Set(['ss_state', 'ss_reveal', 'ss_admin']);
const PORT = Number(process.env.PORT ?? 54321);
const db = await createLocalDb();

const seed = (process.env.SEED ?? 'Nabin,Kanchan,Khusbu,Abiral,Paru').split(',').filter(Boolean);
if (seed.length) await rpc(db, 'ss_admin', { p_pass: TEST_PASS, p_action: 'add', p_data: { names: seed } });

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors).end();
    return;
  }
  const fn = new URL(req.url, 'http://x').pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1];
  if (req.method !== 'POST' || !fn || !ALLOWED.has(fn)) {
    res.writeHead(404, { ...cors, 'Content-Type': 'application/json' }).end('{"message":"not found"}');
    return;
  }
  let body = '';
  for await (const chunk of req) body += chunk;
  try {
    const result = await rpc(db, fn, body ? JSON.parse(body) : {});
    res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }).end(JSON.stringify(result));
  } catch (err) {
    res.writeHead(400, { ...cors, 'Content-Type': 'application/json' }).end(JSON.stringify({ message: String(err.message ?? err) }));
  }
}).listen(PORT, () => console.log(`Local Secret Santa database on http://localhost:${PORT} (admin passcode: ${TEST_PASS})`));
