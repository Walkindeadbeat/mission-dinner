# Mission Dinner: The Definitive Food Choice — Complete Project Reference

**Last Updated:** July 26, 2026  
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
NEXT_PUBLIC_ADMIN_PASSWORD=Dodgerswin88
```

### Vercel
Same three variables for Production and Preview.

---

## 7. Database Schema (Supabase)

### Table: `restaurants` (seeded from data file, or managed in code)
- id, name, address, phone, hours (jsonb), notes, is_active, created_at

### Table: `visit_counts`
- restaurant_id
- lifetime (integer)
- yearly (integer) — reset on Jan 1
- monthly (integer) — reset on 1st of month
- weekly (integer) — reset on Monday
- last_visited (timestamp)
- updated_at

### Table: `sessions` (current active decision session)
- id (uuid)
- selected_restaurant_ids (jsonb array)
- mode ('slot' | 'vote')
- top3 (jsonb array of 3 ids) — only for vote mode
- votes (jsonb: { "Mom": id, "Dad": id, ... })
- present_members (jsonb array of names)
- winner_id
- status ('selecting' | 'spinning' | 'voting' | 'confirmed' | 'done')
- created_at, updated_at

### Table: `history`
- id, restaurant_id, confirmed_by, confirmed_at, session_id

**Realtime** enabled on `sessions` and `visit_counts`.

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
- Password: `Dodgerswin88`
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

## 10. Restaurant List (as of July 26, 2026)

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
