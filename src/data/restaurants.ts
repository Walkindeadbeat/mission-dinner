export type DayHours = {
  open: string; // "11:00"
  close: string; // "21:00"
  closed?: boolean;
};

export type Restaurant = {
  id: string;
  name: string;
  shortName?: string;
  address: string;
  phone: string;
  category: "top" | "mexican" | "other";
  hours: {
    mon: DayHours;
    tue: DayHours;
    wed: DayHours;
    thu: DayHours;
    fri: DayHours;
    sat: DayHours;
    sun: DayHours;
  };
  notes: string;
  gfNotes: string;
  mapsQuery: string; // for Google Maps link
};

export const FAMILY_MEMBERS = ["Mom", "Dad", "Grace", "Sophia", "Kate"] as const;
export type FamilyMember = (typeof FAMILY_MEMBERS)[number];

export const restaurants: Restaurant[] = [
  // ========== TOP TIER ==========
  {
    id: "southern-grace-manor",
    name: "Southern Grace Manor",
    address: "329 Cates St, Maryville, TN 37801",
    phone: "(865) 980-8353",
    category: "top",
    hours: {
      mon: { open: "08:00", close: "14:00" },
      tue: { open: "08:00", close: "14:00" },
      wed: { open: "08:00", close: "14:00" },
      thu: { open: "08:00", close: "14:00" },
      fri: { open: "08:00", close: "14:00" },
      sat: { open: "08:00", close: "14:00" },
      sun: { open: "12:00", close: "16:00" },
    },
    notes: "Dedicated gluten-free kitchen. Best brunch/lunch option.",
    gfNotes: "Fully dedicated GF. Alternative milks available. Confirm dairy-free items.",
    mapsQuery: "Southern Grace Manor Maryville TN",
  },
  {
    id: "southern-grace-coffee",
    name: "Southern Grace Coffee Co.",
    address: "312 Tedford St, Maryville, TN 37801",
    phone: "(865) 980-8353",
    category: "top",
    hours: {
      mon: { open: "06:30", close: "18:00" },
      tue: { open: "06:30", close: "18:00" },
      wed: { open: "06:30", close: "17:00" },
      thu: { open: "06:30", close: "18:00" },
      fri: { open: "06:30", close: "18:00" },
      sat: { open: "07:00", close: "18:00" },
      sun: { open: "12:00", close: "16:00" },
    },
    notes: "Sister location / bakery focus. Great for lighter meals.",
    gfNotes: "Everything is gluten-free. Oat, almond, coconut milk available.",
    mapsQuery: "Southern Grace Coffee Co Maryville TN",
  },
  {
    id: "lemon-grass",
    name: "Lemon Grass Thai Cuisine & Sushi Bar",
    address: "912 W Lamar Alexander Pkwy, Maryville, TN 37801",
    phone: "(865) 681-8785",
    category: "top",
    hours: {
      mon: { open: "11:00", close: "15:00" }, // also 17:00-21:00
      tue: { open: "11:00", close: "15:00" },
      wed: { open: "11:00", close: "15:00" },
      thu: { open: "11:00", close: "15:00" },
      fri: { open: "11:00", close: "15:00" },
      sat: { open: "11:00", close: "15:00" },
      sun: { open: "00:00", close: "00:00", closed: true },
    },
    notes: "Closed Sundays. Has dedicated GF menu + vegan options. Dinner service 5–9pm most days.",
    gfNotes: "Strong GF menu. Many coconut-milk dishes are naturally dairy-free. Call for cross-contact.",
    mapsQuery: "Lemon Grass Thai Maryville TN",
  },
  {
    id: "yassins",
    name: "Yassin’s Falafel House",
    address: "212 Hamilton Crossing Dr, Alcoa, TN 37701",
    phone: "(865) 233-0351",
    category: "top",
    hours: {
      mon: { open: "11:00", close: "21:00" },
      tue: { open: "11:00", close: "21:00" },
      wed: { open: "11:00", close: "21:00" },
      thu: { open: "11:00", close: "21:00" },
      fri: { open: "11:00", close: "21:00" },
      sat: { open: "11:00", close: "21:00" },
      sun: { open: "11:00", close: "21:00" },
    },
    notes: "Mediterranean. Excellent vegan + GF options. Fresh daily.",
    gfNotes: "Falafel, salads, hummus bowls without pita are safe. Very positive celiac reports.",
    mapsQuery: "Yassin's Falafel House Alcoa TN",
  },

  // ========== MEXICAN / MED ==========
  {
    id: "chapulines",
    name: "Chapulines Street Tacos",
    address: "Multiple locations (Hunt Rd Alcoa / Lamar Alexander Maryville)",
    phone: "(865) 980-8195",
    category: "mexican",
    hours: {
      mon: { open: "11:00", close: "21:00" },
      tue: { open: "11:00", close: "21:00" },
      wed: { open: "11:00", close: "21:00" },
      thu: { open: "11:00", close: "21:00" },
      fri: { open: "11:00", close: "21:00" },
      sat: { open: "11:00", close: "21:00" },
      sun: { open: "11:00", close: "15:00" },
    },
    notes: "Street tacos. Corn tortillas. Multiple locations.",
    gfNotes: "Corn tortillas + easy no-cheese / no-crema builds. Good DF options.",
    mapsQuery: "Chapulines Street Tacos Maryville TN",
  },
  {
    id: "dos-bros",
    name: "Dos Bros Fresh Mexican Grill",
    address: "1143 Franck St Suite 103, Alcoa, TN 37701",
    phone: "(865) 268-5057",
    category: "mexican",
    hours: {
      mon: { open: "10:45", close: "21:00" },
      tue: { open: "10:45", close: "21:00" },
      wed: { open: "10:45", close: "21:00" },
      thu: { open: "10:45", close: "21:00" },
      fri: { open: "10:45", close: "21:00" },
      sat: { open: "10:45", close: "21:00" },
      sun: { open: "10:45", close: "21:00" },
    },
    notes: "Chipotle-style build-your-own. Open every day.",
    gfNotes: "Bowls and tacos easy to make GF + DF. Confirm rice and proteins.",
    mapsQuery: "Dos Bros Alcoa TN",
  },
  {
    id: "chipotle",
    name: "Chipotle",
    address: "Near Alcoa / Maryville area",
    phone: "",
    category: "mexican",
    hours: {
      mon: { open: "10:45", close: "22:00" },
      tue: { open: "10:45", close: "22:00" },
      wed: { open: "10:45", close: "22:00" },
      thu: { open: "10:45", close: "22:00" },
      fri: { open: "10:45", close: "22:00" },
      sat: { open: "10:45", close: "22:00" },
      sun: { open: "10:45", close: "22:00" },
    },
    notes: "Reliable build-your-own bowls and tacos.",
    gfNotes: "Corn tortillas, bowls, no cheese/sour cream = solid GF + DF.",
    mapsQuery: "Chipotle near Maryville TN",
  },
  {
    id: "cava",
    name: "Cava",
    address: "Hunter’s Crossing / Alcoa area (or nearby Knoxville)",
    phone: "",
    category: "mexican",
    hours: {
      mon: { open: "10:30", close: "22:00" },
      tue: { open: "10:30", close: "22:00" },
      wed: { open: "10:30", close: "22:00" },
      thu: { open: "10:30", close: "22:00" },
      fri: { open: "10:30", close: "22:00" },
      sat: { open: "10:30", close: "22:00" },
      sun: { open: "10:30", close: "22:00" },
    },
    notes: "Mediterranean bowls. Excellent customization.",
    gfNotes: "Greens + grains bowls without pita/cheese are naturally strong for GF + DF.",
    mapsQuery: "Cava near Alcoa TN",
  },

  // ========== OTHER SOLID OPTIONS ==========
  {
    id: "petros",
    name: "Petro’s Chili & Chips",
    address: "1427 W Lamar Alexander Pkwy, Maryville, TN 37801",
    phone: "(865) 980-8185",
    category: "other",
    hours: {
      mon: { open: "09:00", close: "21:00" },
      tue: { open: "09:00", close: "21:00" },
      wed: { open: "09:00", close: "21:00" },
      thu: { open: "09:00", close: "21:00" },
      fri: { open: "09:00", close: "21:00" },
      sat: { open: "09:00", close: "21:00" },
      sun: { open: "11:00", close: "20:00" },
    },
    notes: "Many items marked GF. Chili, nachos, bowls.",
    gfNotes: "Most bowls and nachos are GF (except pasta). Skip cheese/queso for DF.",
    mapsQuery: "Petro's Chili & Chips Maryville TN",
  },
  {
    id: "super-chix",
    name: "Super Chix",
    address: "1146 Franck St, Alcoa, TN 37701",
    phone: "(865) 260-0030",
    category: "other",
    hours: {
      mon: { open: "11:00", close: "21:00" },
      tue: { open: "11:00", close: "21:00" },
      wed: { open: "11:00", close: "21:00" },
      thu: { open: "11:00", close: "21:00" },
      fri: { open: "11:00", close: "21:00" },
      sat: { open: "11:00", close: "21:00" },
      sun: { open: "11:00", close: "21:00" },
    },
    notes: "Chicken sandwiches & tenders. Grilled options available.",
    gfNotes: "Grilled chicken + sides. Confirm fryer and bun situation for strict GF.",
    mapsQuery: "Super Chix Alcoa TN",
  },
  {
    id: "hot-rods",
    name: "Hot Rods 50’s Diner",
    address: "373 Hannum St, Alcoa, TN 37701",
    phone: "(865) 984-7171",
    category: "other",
    hours: {
      mon: { open: "07:00", close: "21:00" },
      tue: { open: "07:00", close: "21:00" },
      wed: { open: "07:00", close: "21:00" },
      thu: { open: "07:00", close: "21:00" },
      fri: { open: "07:00", close: "21:00" },
      sat: { open: "07:00", close: "21:00" },
      sun: { open: "07:00", close: "21:00" },
    },
    notes: "Classic diner. Clear GF & vegan symbols on menu. GF buns available.",
    gfNotes: "GF buns + many marked items. Vegan options help with dairy-free.",
    mapsQuery: "Hot Rods 50's Diner Alcoa TN",
  },
  {
    id: "aubreys",
    name: "Aubrey’s",
    address: "909 W Lamar Alexander Pkwy, Maryville, TN 37801",
    phone: "(865) 379-8800",
    category: "other",
    hours: {
      mon: { open: "11:00", close: "22:00" },
      tue: { open: "11:00", close: "22:00" },
      wed: { open: "11:00", close: "22:00" },
      thu: { open: "11:00", close: "22:00" },
      fri: { open: "11:00", close: "22:00" },
      sat: { open: "11:00", close: "22:00" },
      sun: { open: "11:00", close: "22:00" },
    },
    notes: "American comfort. Has GF menu.",
    gfNotes: "GF menu available. Request modifications for dairy.",
    mapsQuery: "Aubrey's Maryville TN",
  },
  {
    id: "blackhorse",
    name: "Blackhorse Pub & Brewery",
    address: "441 N Hall Rd, Alcoa, TN 37701",
    phone: "(865) 448-5900",
    category: "other",
    hours: {
      mon: { open: "11:00", close: "22:00" },
      tue: { open: "11:00", close: "22:00" },
      wed: { open: "11:00", close: "22:00" },
      thu: { open: "11:00", close: "22:00" },
      fri: { open: "11:00", close: "22:00" },
      sat: { open: "10:30", close: "23:00" },
      sun: { open: "10:30", close: "22:00" },
    },
    notes: "Pub food + pizza. GF options reported.",
    gfNotes: "GF pizza and burgers possible. Confirm prep.",
    mapsQuery: "Blackhorse Pub Alcoa TN",
  },
  {
    id: "calhouns",
    name: "Calhoun’s",
    address: "751 Watkins Rd, Maryville, TN 37801",
    phone: "(865) 984-9340",
    category: "other",
    hours: {
      mon: { open: "11:00", close: "22:00" },
      tue: { open: "11:00", close: "22:00" },
      wed: { open: "11:00", close: "22:00" },
      thu: { open: "11:00", close: "22:00" },
      fri: { open: "11:00", close: "23:00" },
      sat: { open: "11:00", close: "23:00" },
      sun: { open: "11:00", close: "22:00" },
    },
    notes: "BBQ & American. Reliable GF menu for steaks, chicken, salads.",
    gfNotes: "Good protein + side options. Easy to keep dairy-free.",
    mapsQuery: "Calhoun's Maryville TN",
  },
  {
    id: "clean-eatz",
    name: "Clean Eatz",
    address: "551 N Foothills Plaza Dr, Maryville, TN 37801",
    phone: "(865) 336-1985",
    category: "other",
    hours: {
      mon: { open: "10:00", close: "20:00" },
      tue: { open: "10:00", close: "20:00" },
      wed: { open: "10:00", close: "20:00" },
      thu: { open: "10:00", close: "20:00" },
      fri: { open: "10:00", close: "20:00" },
      sat: { open: "10:00", close: "20:00" },
      sun: { open: "11:00", close: "18:00" },
    },
    notes: "Healthy bowls and meal prep. Highly customizable.",
    gfNotes: "Build-your-own style. Easy GF + DF control.",
    mapsQuery: "Clean Eatz Maryville TN",
  },
  {
    id: "maryville-corner",
    name: "Maryville Corner Market & Cafe",
    address: "800 Montvale Rd, Maryville, TN 37803",
    phone: "",
    category: "other",
    hours: {
      mon: { open: "07:00", close: "15:00" },
      tue: { open: "07:00", close: "15:00" },
      wed: { open: "07:00", close: "15:00" },
      thu: { open: "07:00", close: "15:00" },
      fri: { open: "07:00", close: "15:00" },
      sat: { open: "08:00", close: "14:00" },
      sun: { open: "00:00", close: "00:00", closed: true },
    },
    notes: "Farm-to-table cafe. Closed Sundays.",
    gfNotes: "Healthy / alternative eats. Confirm current GF options.",
    mapsQuery: "Maryville Corner Market Cafe",
  },
  {
    id: "smoky-mountain-brewery",
    name: "Smoky Mountain Brewery",
    address: "Maryville location",
    phone: "",
    category: "other",
    hours: {
      mon: { open: "11:00", close: "22:00" },
      tue: { open: "11:00", close: "22:00" },
      wed: { open: "11:00", close: "22:00" },
      thu: { open: "11:00", close: "22:00" },
      fri: { open: "11:00", close: "23:00" },
      sat: { open: "11:00", close: "23:00" },
      sun: { open: "11:00", close: "22:00" },
    },
    notes: "GF buns available. Burgers and pizza options.",
    gfNotes: "GF menu items + dedicated fryer reports in some locations.",
    mapsQuery: "Smoky Mountain Brewery Maryville TN",
  },
  {
    id: "texas-roadhouse",
    name: "Texas Roadhouse",
    address: "334 Fountain View Cir, Alcoa, TN 37701",
    phone: "",
    category: "other",
    hours: {
      mon: { open: "16:00", close: "22:00" },
      tue: { open: "16:00", close: "22:00" },
      wed: { open: "16:00", close: "22:00" },
      thu: { open: "16:00", close: "22:00" },
      fri: { open: "11:00", close: "23:00" },
      sat: { open: "11:00", close: "23:00" },
      sun: { open: "11:00", close: "22:00" },
    },
    notes: "Steaks and sides. Strong for protein-focused meals.",
    gfNotes: "Steaks (no butter), baked potatoes, salads. Easy DF modifications.",
    mapsQuery: "Texas Roadhouse Alcoa TN",
  },
  {
    id: "culvers",
    name: "Culver’s",
    address: "Alcoa area",
    phone: "",
    category: "other",
    hours: {
      mon: { open: "10:00", close: "22:00" },
      tue: { open: "10:00", close: "22:00" },
      wed: { open: "10:00", close: "22:00" },
      thu: { open: "10:00", close: "22:00" },
      fri: { open: "10:00", close: "22:00" },
      sat: { open: "10:00", close: "22:00" },
      sun: { open: "10:00", close: "22:00" },
    },
    notes: "Burgers, custard, sides.",
    gfNotes: "Some GF options. Confirm current practices for strict needs.",
    mapsQuery: "Culver's Alcoa TN",
  },
  {
    id: "mcalisters",
    name: "McAlister’s Deli",
    address: "465 Marilyn Lane, Alcoa, TN 37701",
    phone: "",
    category: "other",
    hours: {
      mon: { open: "10:30", close: "21:00" },
      tue: { open: "10:30", close: "21:00" },
      wed: { open: "10:30", close: "21:00" },
      thu: { open: "10:30", close: "21:00" },
      fri: { open: "10:30", close: "21:00" },
      sat: { open: "10:30", close: "21:00" },
      sun: { open: "10:30", close: "21:00" },
    },
    notes: "Sandwiches, salads, spuds, chili.",
    gfNotes: "Chili and some salads can work. Confirm GF bread status.",
    mapsQuery: "McAlister's Deli Alcoa TN",
  },
  {
    id: "jim-n-nicks",
    name: "Jim ‘N Nick’s Bar-B-Q",
    address: "Alcoa / Springbrook Farm area",
    phone: "",
    category: "other",
    hours: {
      mon: { open: "11:00", close: "21:00" },
      tue: { open: "11:00", close: "21:00" },
      wed: { open: "11:00", close: "21:00" },
      thu: { open: "11:00", close: "21:00" },
      fri: { open: "11:00", close: "21:00" },
      sat: { open: "11:00", close: "21:00" },
      sun: { open: "11:00", close: "21:00" },
    },
    notes: "BBQ. Meats are usually safe starting points.",
    gfNotes: "Smoked meats + sides. Watch sauces and bread for GF/DF.",
    mapsQuery: "Jim N Nick's Alcoa TN",
  },
  {
    id: "five-guys",
    name: "Five Guys",
    address: "208 Hamilton Crossing Dr, Alcoa, TN 37701",
    phone: "",
    category: "other",
    hours: {
      mon: { open: "11:00", close: "22:00" },
      tue: { open: "11:00", close: "22:00" },
      wed: { open: "11:00", close: "22:00" },
      thu: { open: "11:00", close: "22:00" },
      fri: { open: "11:00", close: "22:00" },
      sat: { open: "11:00", close: "22:00" },
      sun: { open: "11:00", close: "22:00" },
    },
    notes: "Burgers + fries. Very customizable.",
    gfNotes: "Burger in a bowl + fries. No bun = GF. Skip cheese for DF.",
    mapsQuery: "Five Guys Alcoa TN",
  },
  {
    id: "chick-fil-a",
    name: "Chick-fil-A",
    address: "1031 Hunter's Crossing Drive, Alcoa, TN 37701",
    phone: "",
    category: "other",
    hours: {
      mon: { open: "06:30", close: "22:00" },
      tue: { open: "06:30", close: "22:00" },
      wed: { open: "06:30", close: "22:00" },
      thu: { open: "06:30", close: "22:00" },
      fri: { open: "06:30", close: "22:00" },
      sat: { open: "06:30", close: "22:00" },
      sun: { open: "00:00", close: "00:00", closed: true },
    },
    notes: "Closed Sundays. Grilled options + fries.",
    gfNotes: "Grilled nuggets/sandwich (no bun) + fries. Confirm dedicated fryer status.",
    mapsQuery: "Chick-fil-A Alcoa TN",
  },
];

// Helper to get today's hours
export function getTodayKey(): keyof Restaurant["hours"] {
  const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
  return days[new Date().getDay()];
}

export function isOpenNow(r: Restaurant): boolean {
  const today = getTodayKey();
  const h = r.hours[today];
  if (h.closed) return false;
  const now = new Date();
  const current = now.getHours() * 60 + now.getMinutes();
  const [oH, oM] = h.open.split(":").map(Number);
  const [cH, cM] = h.close.split(":").map(Number);
  const openMin = oH * 60 + oM;
  const closeMin = cH * 60 + cM;
  return current >= openMin && current < closeMin;
}

export function isOpenToday(r: Restaurant): boolean {
  const today = getTodayKey();
  return !r.hours[today].closed;
}
