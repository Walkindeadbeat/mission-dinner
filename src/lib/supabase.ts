import { createClient } from "@supabase/supabase-js";
import { FAMILY_MEMBERS } from "../data/restaurants";
import { type CountSnapshot, type DinnerMode, type SessionOp, type SessionRow } from "./dinnerLogic";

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
  | { ok: false; reason: "skipped" | "error"; message?: string };

export type AdminCheck =
  | { ok: true }
  | { ok: false; reason: "rejected" | "not-configured" | "unavailable" | "offline" };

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

function sessionFromRpc(data: unknown): SessionRow | null {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object" || !("updated_at" in row)) return null;
  return normalizeSession(row as Partial<SessionRow>);
}

function friendlyAdminMessage(error: { message?: string } | null): string | undefined {
  const message = error?.message ?? "";
  if (message.includes("admin secret is not configured")) {
    return "The admin password isn't in the database yet.";
  }
  if (message.includes("admin password rejected")) {
    return "Admin password was rejected.";
  }
  return undefined;
}

export async function getSession(): Promise<SessionRow | null> {
  const { data, error } = await supabase.from("sessions").select("*").eq("id", 1).maybeSingle();
  if (error) {
    console.error("getSession", error);
    return null;
  }
  if (data) return normalizeSession(data);

  const { data: created, error: createError } = await supabase.rpc("ensure_session");
  if (createError) {
    console.error("ensure_session", createError.message);
    return null;
  }
  return sessionFromRpc(created);
}

function sessionCall(
  op: SessionOp,
  updatedAt: string,
  adminPassword?: string
): { fn: string; args: Record<string, unknown> } {
  const expected = { p_expected_updated_at: updatedAt };
  switch (op.kind) {
    case "toggle":
      return {
        fn: "toggle_selection",
        args: { p_restaurant_id: op.restaurantId, p_selected: op.selected, ...expected },
      };
    case "present":
      return {
        fn: "set_member_present",
        args: { p_member: op.member, p_present: op.present, ...expected },
      };
    case "vote":
      return {
        fn: "cast_vote",
        args: { p_member: op.member, p_restaurant_id: op.restaurantId, ...expected },
      };
    case "set-selection":
      return { fn: "set_selection", args: { p_selected_ids: op.selectedIds, ...expected } };
    case "start-slot":
      return { fn: "start_slot", args: { p_winner_id: op.winnerId, ...expected } };
    case "start-vote":
      return { fn: "start_vote", args: { p_top3_ids: op.top3Ids, ...expected } };
    case "finish-spin":
      return { fn: "finish_spin", args: { p_winner_id: op.winnerId, ...expected } };
    case "finish-vote":
      return { fn: "finish_vote", args: expected };
    case "start-over":
      return { fn: "start_over", args: expected };
    case "end-round":
      return { fn: "end_round", args: { p_admin_password: adminPassword ?? "", ...expected } };
    case "restart":
      return { fn: "restart_session", args: { p_admin_password: adminPassword ?? "", ...expected } };
  }
}

/**
 * Apply one session action if `updated_at` still matches.
 * A lost race refetches and tries the same action against the fresh row.
 */
export async function commitSessionOp(
  op: SessionOp,
  known: SessionRow | null,
  adminPassword?: string
): Promise<WriteResult> {
  let current = known;
  for (let attempt = 0; attempt < 5; attempt++) {
    if (!current) {
      current = await getSession();
      if (!current) return { ok: false, reason: "error" };
    }
    if (op.onlyIfStatus && !op.onlyIfStatus.includes(current.status)) {
      return { ok: false, reason: "skipped" };
    }
    const call = sessionCall(op, current.updated_at, adminPassword);
    const { data, error } = await supabase.rpc(call.fn, call.args);
    if (error) {
      console.error(call.fn, error.message);
      return { ok: false, reason: "error", message: friendlyAdminMessage(error) };
    }
    const row = sessionFromRpc(data);
    if (row) return { ok: true, row };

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
  const { data, error } = await supabase.rpc("hide_restaurant", { p_restaurant_id: id });
  if (error || data !== true) {
    console.error("hideRestaurant", error?.message);
    return false;
  }
  return true;
}

export async function showRestaurant(id: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("show_restaurant", { p_restaurant_id: id });
  if (error || data !== true) {
    console.error("showRestaurant", error?.message);
    return false;
  }
  return true;
}

export async function resetVisitPeriod(
  period: "weekly" | "monthly",
  adminPassword: string
): Promise<{ rows: VisitCountRow[] } | { message: string }> {
  const fn = period === "weekly" ? "reset_weekly_counts" : "reset_monthly_counts";
  const fallback = period === "weekly" ? "Couldn't reset weekly counts." : "Couldn't reset monthly counts.";
  const { data, error } = await supabase.rpc(fn, { p_admin_password: adminPassword });
  if (error) {
    console.error(fn, error.message);
    return { message: friendlyAdminMessage(error) || fallback };
  }
  const rows = Array.isArray(data) ? data : [];
  return {
    rows: rows
      .map((row) => normalizeCount(row as Partial<VisitCountRow>))
      .filter((row): row is VisitCountRow => row !== null),
  };
}

export async function verifyAdmin(password: string): Promise<AdminCheck> {
  const { data, error } = await supabase.rpc("verify_admin", { p_admin_password: password });
  if (error) {
    const message = error.message || "";
    if (message.includes("admin secret is not configured")) return { ok: false, reason: "not-configured" };
    if (error.code === "PGRST202" || /could not find the function/i.test(message)) {
      return { ok: false, reason: "unavailable" };
    }
    return { ok: false, reason: "offline" };
  }
  return data === true ? { ok: true } : { ok: false, reason: "rejected" };
}

export type PersistVisitResult =
  | { outcome: "recorded"; session: SessionRow; count: VisitCountRow; history: HistoryRow }
  | { outcome: "already" }
  | { outcome: "error" };

/**
 * One confirmation per result. confirm_visit moves status from result to
 * confirmed and writes the count and history row in one transaction.
 */
export async function persistVisit(input: {
  restaurantId: string;
  restaurantName: string;
  confirmedBy: string;
}): Promise<PersistVisitResult> {
  const { data, error } = await supabase.rpc("confirm_visit", {
    p_restaurant_id: input.restaurantId,
    p_restaurant_name: input.restaurantName,
    p_confirmed_by: input.confirmedBy,
  });
  if (error || !data || typeof data !== "object") {
    console.error("confirm_visit", error?.message);
    return { outcome: "error" };
  }
  const payload = data as {
    outcome?: string;
    session?: unknown;
    count?: Partial<VisitCountRow>;
    history?: Partial<HistoryRow>;
  };
  if (payload.outcome === "already") return { outcome: "already" };
  if (payload.outcome !== "recorded") return { outcome: "error" };
  const session = sessionFromRpc(payload.session);
  const count = normalizeCount(payload.count ?? {});
  const history = normalizeHistory(payload.history ?? {});
  if (!session || !count || !history) return { outcome: "error" };
  return { outcome: "recorded", session, count, history };
}
