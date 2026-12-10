# Mission Dinner: The Definitive Food Choice — Complete Project Reference

**Last Updated:** December 10, 2026  
**Owner:** John Riddle  
**Purpose of this document:**  
Keep this file in a safe folder. Any time you need future help from Grok (or anyone else) on this project, upload this document first. It contains everything needed to understand, run, update, and continue developing the app.

---

## 1. What This Project Is

**Name:** Mission Dinner: The Definitive Food Choice  
**Type:** Family restaurant decision app  
**Primary Use:** Helping the Riddle family of 5 quickly and fairly choose where to eat while respecting gluten-free (celiac-level) + dairy-free restrictions for the oldest daughter.  
**Core Idea:**  
- Mobile-first checkbox selection of approved restaurants  
- Slot-machine style random picker  
- Top-3 + family vote mode  
- Visit tracking (with confirmation)  
- Hours awareness (especially Sundays after church)  
- Dad admin page for stats and presence control  

Theme: Project Mc² inspired (clean STEM / spy tech aesthetic — soft pinks, magentas, teals, whites, rounded high-tech panels, subtle glow effects).

---

## 2. Live Links (Production)

- **Family / Player page:** (to be filled after first Vercel deploy)  
- **Dad / Admin page:** (to be filled after first Vercel deploy)/admin  

---

## 3. Local Development

**Project folder:**  
`~/mission-dinner` (or wherever you create it)

**Start the local server:**
```bash
cd mission-dinner
npm run dev
```

Then open:
- Family page → http://localhost:3000  
- Dad page → http://localhost:3000/admin  

**Stop the server:** `Control + C`

---

## 4. Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js 15 (App Router) + TypeScript + Tailwind CSS |
| Backend / Database | Supabase (PostgreSQL + Realtime) |
| Hosting | Vercel |
| Source Control | GitHub |
| Fonts | Clean modern sans (Inter or similar) + one display font for titles |

---

## 5. Important Files (planned)

| File | Purpose |
|------|---------|
| `src/app/page.tsx` | Main family interface (checkbox list + modes) |
| `src/app/admin/page.tsx` | Dad admin dashboard (password protected) |
| `src/lib/supabase.ts` | Supabase client |
| `src/data/restaurants.ts` | Hard-coded restaurant list + hours + notes |
| `src/components/` | SlotMachine, VotePanel, RestaurantCard, etc. |
| `.env.local` | Local secrets |

---

## 6. Secrets & Environment Variables

### Local (`.env.local`)
```
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
```

### Vercel
Same two variables for Production and Preview. Delete `NEXT_PUBLIC_ADMIN_PASSWORD` if it is still set. The app does not read it.

The admin password is not an environment variable. Dad types it on `/admin`. The browser keeps it in `sessionStorage` for that tab and sends it only to the admin database functions. The hash lives in `app_private.admin_secret`, which the anon key cannot read. Insert the hash in the Supabase SQL editor after applying `supabase/migrations/*_rpc_functions.sql`. Do not commit the password or the hash.

```sql
insert into app_private.admin_secret (id, password_hash)
values (1, extensions.crypt(:password, extensions.gen_salt('bf', 10)));
```

`crypt` uses the first 72 bytes of the password. `:password` above is a placeholder, not a value from this repo.

---

## 7. Database Schema (Supabase)

Restaurant details stay in `src/data/restaurants.ts`. These four tables are the live shared state. Realtime is on for all of them.

Writes from the browser go through the functions in `supabase/migrations/*_rpc_functions.sql`. That migration is safe to apply while an older build is still writing the tables directly. `supabase/migrations/*_lockdown.sql` is the cutover: it turns on row level security, leaves `SELECT` open for anon and authenticated (so reads and realtime keep working), and revokes insert, update, delete, and truncate. Apply it only after the RPC build is deployed.

The anon key can still run the family functions (choose, vote, spin, start over, confirm a visit, toggle who is present, hide or show a restaurant). Those functions only accept known restaurant ids and the five family names, and confirming a visit can happen once per result. Resetting weekly or monthly counts, ending the round, and restarting the session require the admin password. Visit counters roll over on America/New_York wall time.

### Table: `sessions` (one row, id = 1)
- id int primary key, default 1
- selected_ids text[]
- mode text (`select`, `slot`, `vote`, `result`)
- top3_ids text[]
- votes jsonb (`{ "Mom": restaurantId, ... }`)
- present text[]
- winner_id text
- status text (`selecting`, `spinning`, `voting`, `result`, `confirmed`)
- updated_at timestamptz

### Table: `visit_counts`
- restaurant_id text primary key
- lifetime int
- yearly int (rolls over when a visit is recorded in a new calendar year)
- monthly int (rolls over on a new month)
- weekly int (rolls over on a new ISO week)
- last_visited timestamptz

### Table: `history`
- id uuid primary key
- restaurant_id text
- restaurant_name text
- confirmed_by text
- confirmed_at timestamptz

### Table: `hidden`
- restaurant_id text primary key

A row in `hidden` hides that restaurant on the family page. Dad's present list is `sessions.present`. "We went here" moves `sessions.status` from `result` to `confirmed` once, then writes `visit_counts` and `history`.

---

## 8. Current Features (planned)

### Family Page
- Sign in via dropdown: Mom, Dad, Grace, Sophia, Kate
- Checkbox list of all approved restaurants with:
  - Name
  - Today’s hours / Open status
  - Quick notes
  - Visit count badges (lifetime / this week etc.)
- Select All / Select None
- “Open Today” and “Open Now” filters
- Two modes after selection:
  1. **Slot Machine** — animated spin that lands on one place
  2. **Top 3 Vote** — system picks 3, everyone present votes
- “We went here” confirmation button (only then increments counts)
- Phone number + Google Maps link on the winner
- Recent history strip

### Dad / Admin Page (`/admin`)
- Password: typed on the page and checked with `verify_admin`. It is not stored in the repo or in an environment variable.
- Live visit stats (lifetime, yearly, monthly, weekly)
- Mark who is **not present** for the current session
- Ability to hide/unhide restaurants temporarily
- Reset weekly / monthly counts if needed
- View recent history
- Force-end current session

---

## 9. Key Design Decisions

- Visit counts only increase after explicit “We went here” confirmation.
- Counts tracked at four levels: lifetime, yearly, monthly, weekly.
- Only present family members can vote (Dad controls the present list).
- Hours are stored so the app can intelligently filter or highlight closed places (critical for Sundays after church).
- Mobile-first — large touch targets, clean cards, fast interactions.
- Real-time so multiple phones stay in sync during a vote.

---

## 10. Restaurant List (as of December 10, 2026)

**Top tier**
- Southern Grace Manor
- Southern Grace Coffee Co.
- Lemon Grass Thai Cuisine and Sushi Bar
- Yassin’s Falafel House

**Mexican / Build-your-own / Mediterranean**
- Chapulines
- Dos Bros
- Chipotle
- Cava
- La Matraca Mexican Grill & Cantina

**Other solid options**
- Petro’s Chili & Chips
- Super Chix
- Hot Rods 50’s Diner
- Aubrey’s
- Blackhorse Pub & Brewery
- Calhoun’s
- Clean Eatz
- Maryville Corner Market & Cafe
- Smoky Mountain Brewery
- Texas Roadhouse
- Culver’s
- McAlister’s Deli
- Jim ‘N Nick’s
- Five Guys
- Chick-fil-A
- DSB Provisions
- Pinchy’s Lobster & Raw Bar
- Raven Steakhouse & Lounge
- The Chop House
- The Armory
- The Slice & Tap
- Wells Tavern
- Rustic Kitchen

---

## 11. Visual Style (Project Mc²)

- Soft pink / magenta / teal / white palette
- Rounded tech-style cards with subtle glow / border highlights
- Clean modern sans-serif
- Large, friendly buttons
- Smooth slot-machine animation
- Dark mode friendly but primarily light / bright STEM feel

---

## 12. How to Update the Live Site

```bash
cd mission-dinner
git add .
git commit -m "Description of change"
git push
```

Vercel auto-deploys.

---

## 13. Future Ideas

- Push notifications when a vote is needed
- Simple “I’m craving X type of food” filter
- Photo of the meal after confirmation
- Integration with family calendar for special occasions

---

**End of Reference Document**

Keep this file safe. Upload it at the start of any future conversation about this project.
