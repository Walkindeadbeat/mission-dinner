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
- Dad Admin page (password: Dodgerswin88) with present/absent controls and stats
- Project Mc² inspired styling

## How to Run on Your Computer

1. Make sure you have Node.js 18+ installed.

2. Copy the entire `mission-dinner` folder to your computer.

3. Open a terminal in that folder and run:

```bash
npm install
```

4. Start the development server:

```bash
npm run dev
```

5. Open your browser (or phone on the same Wi-Fi) to:

- Family page: http://localhost:3000
- Dad Admin page: http://localhost:3000/admin

Password for admin: `Dodgerswin88`

## Notes

- Visit counts and history are stored in the browser's localStorage (works offline and on phones).
- Hours are included for every restaurant so you can filter closed places after church on Sundays.
- Later we can connect Supabase for real multi-device live voting if you want.

## Project Structure

- `src/data/restaurants.ts` — the full list + hours + notes
- `src/app/page.tsx` — main family experience
- `src/app/admin/page.tsx` — Dad command center
- `src/components/SlotMachine.tsx` — spinning picker
- `src/components/VotePanel.tsx` — top-3 voting
- `src/lib/storage.ts` — counts + history helpers
