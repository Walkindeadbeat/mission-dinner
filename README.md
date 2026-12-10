# Mission Dinner: The Definitive Food Choice

Family restaurant picker for the Riddle family (gluten-free + dairy-free friendly).

## Features

- Mobile-first
- Sign in as Mom / Dad / Grace / Sophia / Kate
- Checkbox list with Select All / None
- Open Today / Open Now filters
- Slot Machine random picker
- Top 3 Vote mode
- "We went here" confirmation
- Lifetime + Yearly + Monthly + Weekly visit counts
- Recent history
- Dad Admin page. Dad types the password; the database checks it. It is not in the app bundle.
- Project Mc² inspired styling

## How to Run on Your Computer

1. Make sure you have Node.js 18+ installed.

2. Copy the entire `mission-dinner` folder to your computer.

3. Open a terminal in that folder and run:

```bash
npm install
```

4. Copy `.env.example` to `.env.local` and fill in:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

The same two variables belong on Vercel for Production and Preview. The admin password is not an environment variable and is not stored in this repo. Delete `NEXT_PUBLIC_ADMIN_PASSWORD` from Vercel if it is still set. Dad types the password on the admin page, and Postgres checks it against a hash that lives only in the database.

5. Start the development server:

```bash
npm run dev
```

6. Open your browser (or phone on the same Wi-Fi) to:

- Family page: http://localhost:3000
- Dad Admin page: http://localhost:3000/admin

## Notes

- The shared session, visit counts, history, who is present, and hidden restaurants live in Supabase and update on every phone.
- Phones read those tables and subscribe to realtime. Writes go through Postgres functions in `supabase/migrations/`. Apply the RPC migration before using a build that calls them, then apply the lockdown migration only after that build is live.
- "We went here" counts a visit once for that result, even if several phones tap it.
- Hours are included for every restaurant so you can filter closed places after church on Sundays.
- The "Live sync" line shows whether realtime is actually connected.

## Project Structure

- `src/data/restaurants.ts` — the full list + hours + notes
- `src/app/page.tsx` — main family experience
- `src/app/admin/page.tsx` — Dad command center
- `src/components/SlotMachine.tsx` — spinning picker
- `src/components/VotePanel.tsx` — top-3 voting
- `src/lib/supabase.ts` — Supabase reads and writes
- `src/lib/useDinnerSync.ts` — shared state, optimistic updates, and realtime
