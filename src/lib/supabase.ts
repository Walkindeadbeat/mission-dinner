import { createClient } from "@supabase/supabase-js";
import { FAMILY_MEMBERS } from "../data/restaurants";
import {
  interpretClaim,
  nextVisitCounts,
  type CountSnapshot,
  type DinnerMode,
  type SessionRow,
} from "./dinnerLogic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// Placeholder values keep `next build` from crashing when preview env vars are absent.
// Live reads and writes stay gated on supabaseConfigured.
export const supabase = createClient(
  supabaseUrl || "https://placeholder.supabase.co",
  supabaseAnonKey || "placeholder-anon-key",
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);

export type { DinnerMode, SessionRow };

export type VisitCountRow = CountSnapshot & { restaurant_id: string };

export type HistoryRow = {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  confirmed_by: string;
  confirmed_at: string;
};

export type WriteResult =
  | { ok: true; row: SessionRow }
  | { ok: false; reason: "skipped" | "error" };

const DEFAULT_PRESENT = [...FAMILY_MEMBERS];

export function normalizeSession(row: Partial<SessionRow> | null | undefined): SessionRow | null {
  if (!row) return null;
  const mode = row.mode;
  const safeMode: DinnerMode =
    mode === "slot" || mode === "vote" || mode === "result" || mode === "select" ? mode : "select";
  return {
    id: typeof row.id === "number" ? row.id : 1,
    selected_ids: Array.isArray(row.selected_ids) ? row.selected_ids.filter(Boolean) : [],
    mode: safeMode,
    top3_ids: Array.isArray(row.top3_ids) ? row.top3_ids.filter(Boolean) : [],
    votes: row.votes && typeof row.votes === "object" && !Array.isArray(row.votes) ? row.votes : {},
    present: Array.isArray(row.present) ? row.present.filter(Boolean) : [...DEFAULT_PRESENT],
    winner_id: row.winner_id ?? null,
    status: row.status || "selecting",
    updated_at: row.updated_at || new Date(0).toISOString(),
  };
}

function normalizeCount(row: Partial<VisitCountRow> & { restaurant_id?: string }): VisitCountRow | null {
  if (!row.restaurant_id) return null;
  return {
    restaurant_id: row.restaurant_id,
    lifetime: row.lifetime ?? 0,
    yearly: row.yearly ?? 0,
    monthly: row.monthly ?? 0,
    weekly: row.weekly ?? 0,
    last_visited: row.last_visited ?? null,
  };
}

function normalizeHistory(row: Partial<HistoryRow>): HistoryRow | null {
  if (!row.id || !row.restaurant_id) return null;
  return {
    id: row.id,
    restaurant_id: row.restaurant_id,
    restaurant_name: row.restaurant_name || row.restaurant_id,
    confirmed_by: row.confirmed_by || "",
    confirmed_at: row.confirmed_at || new Date(0).toISOString(),
  };
}

export async function getSession(): Promise<SessionRow | null> {
  const { data, error } = await supabase.from("sessions").select("*").eq("id", 1).maybeSingle();
  if (error) {
    console.error("getSession", error);
    return null;
  }
  if (data) return normalizeSession(data);

  const { data: created, error: insertError } = await supabase
    .from("sessions")
    .insert({
      id: 1,
      selected_ids: [],
      mode: "select",
      top3_ids: [],
      votes: {},
      present: DEFAULT_PRESENT,
      winner_id: null,
      status: "selecting",
    })
    .select("*")
    .maybeSingle();
  if (insertError) {
    const { data: again, error: againError } = await supabase
      .from("sessions")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    if (againError) {
      console.error("getSession insert", insertError);
      return null;
    }
    return normalizeSession(again);
  }
  return normalizeSession(created);
}

function definedPatch(patch: Partial<SessionRow>): Partial<SessionRow> {
  const out: Partial<SessionRow> = {};
  for (const [key, value] of Object.entries(patch) as [keyof SessionRow, SessionRow[keyof SessionRow]][]) {
    if (key === "id" || key === "updated_at") continue;
    if (value !== undefined) out[key] = value as never;
  }
  return out;
}

/**
 * Write a partial session update only if `updated_at` still matches.
 * A lost race refetches and rebuilds the patch from the fresh row.
 */
export async function commitSessionWrite(
  buildPatch: (current: SessionRow) => Partial<SessionRow>,
  known: SessionRow | null,
  onlyIfStatus?: string[]
): Promise<WriteResult> {
  let current = known;
  for (let attempt = 0; attempt < 5; attempt++) {
    if (!current) {
      current = await getSession();
      if (!current) return { ok: false, reason: "error" };
    }
    if (onlyIfStatus && !onlyIfStatus.includes(current.status)) {
      return { ok: false, reason: "skipped" };
    }
    const patch = definedPatch(buildPatch(current));
    if (Object.keys(patch).length === 0) return { ok: true, row: current };

    let query = supabase
      .from("sessions")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", 1)
      .eq("updated_at", current.updated_at);
    if (onlyIfStatus && onlyIfStatus.length > 0) {
      query = query.in("status", onlyIfStatus);
    }
    const { data, error } = await query.select("*");
    if (error) {
      console.error("commitSessionWrite", error);
      return { ok: false, reason: "error" };
    }
    if (data && data.length > 0) {
      const row = normalizeSession(data[0]);
      if (!row) return { ok: false, reason: "error" };
      return { ok: true, row };
    }

    const fresh = await getSession();
    if (!fresh) return { ok: false, reason: "error" };
    if (fresh.updated_at === current.updated_at) {
      return { ok: false, reason: "skipped" };
    }
    current = fresh;
  }
  return { ok: false, reason: "error" };
}

export async function loadVisitCounts(): Promise<Record<string, VisitCountRow>> {
  const { data, error } = await supabase.from("visit_counts").select("*");
  if (error || !data) {
    console.error("loadVisitCounts", error);
    return {};
  }
  const map: Record<string, VisitCountRow> = {};
  for (const row of data) {
    const normalized = normalizeCount(row);
    if (normalized) map[normalized.restaurant_id] = normalized;
  }
  return map;
}

export async function loadHistory(): Promise<HistoryRow[]> {
  const { data, error } = await supabase
    .from("history")
    .select("*")
    .order("confirmed_at", { ascending: false })
    .limit(50);
  if (error || !data) {
    console.error("loadHistory", error);
    return [];
  }
  return data.map((row) => normalizeHistory(row)).filter((row): row is HistoryRow => row !== null);
}

export async function loadHiddenIds(): Promise<string[]> {
  const { data, error } = await supabase.from("hidden").select("restaurant_id");
  if (error || !data) {
    console.error("loadHidden", error);
    return [];
  }
  return data.map((row) => row.restaurant_id).filter((id): id is string => Boolean(id));
}

export async function hideRestaurant(id: string): Promise<boolean> {
  const { error } = await supabase.from("hidden").insert({ restaurant_id: id });
  if (!error) return true;
  if (error.code === "23505") return true;
  console.error("hideRestaurant", error);
  return false;
}

export async function showRestaurant(id: string): Promise<boolean> {
  const { error } = await supabase.from("hidden").delete().eq("restaurant_id", id);
  if (error) {
    console.error("showRestaurant", error);
    return false;
  }
  return true;
}

export async function resetVisitPeriod(period: "weekly" | "monthly"): Promise<VisitCountRow[] | null> {
  const patch = period === "weekly" ? { weekly: 0 } : { monthly: 0 };
  const { data, error } = await supabase
    .from("visit_counts")
    .update(patch)
    .not("restaurant_id", "is", null)
    .select("*");
  if (error || !data) {
    console.error("resetVisitPeriod", error);
    return null;
  }
  return data
    .map((row) => normalizeCount(row))
    .filter((row): row is VisitCountRow => row !== null);
}

export type PersistVisitResult =
  | { outcome: "recorded"; session: SessionRow; count: VisitCountRow; history: HistoryRow }
  | { outcome: "already" }
  | { outcome: "error" };

/**
 * One confirmation per result. The status change from `result` to `confirmed`
 * is the lock: Postgres updates a single matching row, so a second phone's
 * tap does not increment counts or insert another history row.
 */
export async function persistVisit(input: {
  restaurantId: string;
  restaurantName: string;
  confirmedBy: string;
  previous: CountSnapshot | null;
  now: Date;
}): Promise<PersistVisitResult> {
  const claimedAt = new Date().toISOString();
  const { data: claimedRows, error: claimError } = await supabase
    .from("sessions")
    .update({ status: "confirmed", updated_at: claimedAt })
    .eq("id", 1)
    .eq("status", "result")
    .eq("winner_id", input.restaurantId)
    .select("*");
  if (claimError) {
    console.error("persistVisit claim", claimError);
    return { outcome: "error" };
  }

  let claimed = claimedRows && claimedRows.length > 0 ? normalizeSession(claimedRows[0]) : null;
  if (!claimed) {
    const { data: current, error: readError } = await supabase
      .from("sessions")
      .select("status, winner_id")
      .eq("id", 1)
      .maybeSingle();
    if (readError || !current) return { outcome: "error" };
    const interpretation = interpretClaim(0, current.status, current.winner_id, input.restaurantId);
    if (interpretation === "already") return { outcome: "already" };
    return { outcome: "error" };
  }

  const next = nextVisitCounts(input.previous, input.now);
  const countPayload: VisitCountRow = { restaurant_id: input.restaurantId, ...next };
  const { data: countRow, error: countError } = await supabase
    .from("visit_counts")
    .upsert(countPayload, { onConflict: "restaurant_id" })
    .select("*")
    .maybeSingle();
  if (countError || !countRow) {
    console.error("persistVisit count", countError);
    await releaseVisitClaim(input.restaurantId);
    return { outcome: "error" };
  }
  const count = normalizeCount(countRow);
  if (!count) {
    await releaseVisitClaim(input.restaurantId);
    return { outcome: "error" };
  }

  const { data: historyRow, error: historyError } = await supabase
    .from("history")
    .insert({
      restaurant_id: input.restaurantId,
      restaurant_name: input.restaurantName,
      confirmed_by: input.confirmedBy,
      confirmed_at: next.last_visited,
    })
    .select("*")
    .maybeSingle();
  if (historyError || !historyRow) {
    console.error("persistVisit history", historyError);
    if (input.previous) {
      await supabase.from("visit_counts").upsert(
        { restaurant_id: input.restaurantId, ...input.previous },
        { onConflict: "restaurant_id" }
      );
    } else {
      await supabase.from("visit_counts").delete().eq("restaurant_id", input.restaurantId);
    }
    await releaseVisitClaim(input.restaurantId);
    return { outcome: "error" };
  }
  const history = normalizeHistory(historyRow);
  if (!history) {
    await releaseVisitClaim(input.restaurantId);
    return { outcome: "error" };
  }
  return { outcome: "recorded", session: claimed, count, history };
}

async function releaseVisitClaim(winnerId: string): Promise<void> {
  const { error } = await supabase
    .from("sessions")
    .update({ status: "result", updated_at: new Date().toISOString() })
    .eq("id", 1)
    .eq("status", "confirmed")
    .eq("winner_id", winnerId);
  if (error) console.error("releaseVisitClaim", error);
}
