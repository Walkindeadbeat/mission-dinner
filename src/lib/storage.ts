export type Counts = {
  lifetime: number;
  yearly: number;
  monthly: number;
  weekly: number;
  lastVisited?: string;
};

export type HistoryEntry = {
  id: string;
  restaurantId: string;
  restaurantName: string;
  confirmedBy: string;
  confirmedAt: string;
};

const COUNTS_KEY = "mission-dinner-counts";
const HISTORY_KEY = "mission-dinner-history";
const PRESENT_KEY = "mission-dinner-present";

function getYearWeek(d = new Date()) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return date.getUTCFullYear() + "-W" + week;
}

function getYearMonth(d = new Date()) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}

export function loadCounts(): Record<string, Counts> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(COUNTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveCounts(counts: Record<string, Counts>) {
  if (typeof window === "undefined") return;
  localStorage.setItem(COUNTS_KEY, JSON.stringify(counts));
}

export function incrementCount(restaurantId: string): Counts {
  const all = loadCounts();
  const now = new Date();
  const current = all[restaurantId] || { lifetime: 0, yearly: 0, monthly: 0, weekly: 0 };
  const last = current.lastVisited ? new Date(current.lastVisited) : null;
  if (last) {
    if (last.getFullYear() !== now.getFullYear()) current.yearly = 0;
    if (getYearMonth(last) !== getYearMonth(now)) current.monthly = 0;
    if (getYearWeek(last) !== getYearWeek(now)) current.weekly = 0;
  }
  current.lifetime += 1;
  current.yearly += 1;
  current.monthly += 1;
  current.weekly += 1;
  current.lastVisited = now.toISOString();
  all[restaurantId] = current;
  saveCounts(all);
  return current;
}

export function loadHistory(): HistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addHistory(entry: Omit<HistoryEntry, "id">) {
  const history = loadHistory();
  const full: HistoryEntry = { ...entry, id: crypto.randomUUID() };
  history.unshift(full);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 50)));
  return full;
}

export function loadPresent(): string[] {
  if (typeof window === "undefined") return ["Mom", "Dad", "Grace", "Sophia", "Kate"];
  try {
    const raw = localStorage.getItem(PRESENT_KEY);
    return raw ? JSON.parse(raw) : ["Mom", "Dad", "Grace", "Sophia", "Kate"];
  } catch {
    return ["Mom", "Dad", "Grace", "Sophia", "Kate"];
  }
}

export function savePresent(members: string[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(PRESENT_KEY, JSON.stringify(members));
}


const HIDDEN_KEY = "mission-dinner-hidden";

export function loadHidden(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(HIDDEN_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveHidden(ids: string[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(HIDDEN_KEY, JSON.stringify(ids));
}

export function toggleHidden(id: string): string[] {
  const current = loadHidden();
  const next = current.includes(id)
    ? current.filter((x) => x !== id)
    : [...current, id];
  saveHidden(next);
  return next;
}
