# NIEC Secret Santa 🎅

One link for the NIEC WhatsApp group. Each staff member opens it, taps their name and finds out who they are buying a gift for.

- Staff page: `/`
- Admin page (Nabin only, needs the admin passcode): `/admin`

## How it works

| Part | Where |
|---|---|
| Website (React + Vite + Tailwind) | `src/` |
| Database tables and all the rules (Supabase) | `supabase/schema.sql` |
| Tests for the rules | `test/logic.test.mjs` |

The website never reads the tables directly. It calls three database functions:

- `ss_state` gives the list of names, and whether the draw is ready.
- `ss_reveal` opens one person's gift box.
- `ss_admin` does everything on the admin page (needs the passcode).

### The draw

Everyone is put in a random order around a circle and gives to the next person. So:

1. Nobody gets themselves.
2. Everyone gives to exactly one person and receives from exactly one person.
3. The draw is saved once and never changes until the admin presses **Reset game**.

The database also refuses any broken result (see the `ss_no_self` check and the unique indexes in `schema.sql`).

### Who can see what

- The first phone to open a name owns that name. That phone always sees the same person again.
- Another phone cannot open a name that is already opened, and one phone cannot open a second name.
- If someone changes phone, press **Unlock** on their row in the admin page. They keep the same person.
- Only the admin page can see the full list.

## Run it on your computer

```bash
npm install
npm test                       # checks the draw rules (about 10 seconds)

# try the whole site without touching the real database
node test/local-api.mjs        # terminal 1: a throwaway local database
VITE_SUPABASE_URL=http://localhost:54321 VITE_SUPABASE_ANON_KEY=local npm run dev   # terminal 2
```

The local admin passcode is `local-test-passcode`.

## Set up a new Supabase project

1. Run all of `supabase/schema.sql` in the Supabase SQL editor.
2. Set the admin passcode (pick your own long passcode):

   ```sql
   update public.ss_event
      set admin_hash = encode(sha256(convert_to('YOUR-PASSCODE-HERE', 'UTF8')), 'hex')
    where id = 1;
   ```

3. In Vercel, set these environment variables and redeploy:
   - `VITE_SUPABASE_URL`: the project URL
   - `VITE_SUPABASE_ANON_KEY`: the publishable (anon) key
   - `VITE_SITE_URL`: the site address, for the WhatsApp link preview

Run the same `update` again any time to change the admin passcode.

## Music

`public/music.mp3` and `public/reveal.mp3` are an original music-box arrangement made for this site, based on two public-domain carols (Jingle Bells, 1857, and We Wish You a Merry Christmas, traditional).
