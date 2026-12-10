"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { REALTIME_SUBSCRIBE_STATES } from "@supabase/realtime-js";
import {
  applySessionOp,
  applySessionOps,
  nextVisitCounts,
  reconcileSession,
  shouldApplyServerTime,
  type SessionOp,
  type SessionOpInput,
  type SessionRow,
} from "./dinnerLogic";
import {
  commitSessionOp,
  getSession,
  hideRestaurant,
  normalizeSession,
  loadHiddenIds,
  loadHistory,
  loadVisitCounts,
  persistVisit,
  resetVisitPeriod,
  showRestaurant,
  supabase,
  supabaseConfigured,
  type HistoryRow,
  type VisitCountRow,
} from "./supabase";

export type SyncStatus = "connecting" | "live" | "offline";

type ChangePayload = {
  eventType: "INSERT" | "UPDATE" | "DELETE";
  new: Record<string, unknown>;
  old: Record<string, unknown>;
};

function mergeHistory(prev: HistoryRow[], row: HistoryRow): HistoryRow[] {
  const without = prev.filter((entry) => {
    if (entry.id === row.id) return false;
    if (
      entry.id.startsWith("optimistic-") &&
      entry.restaurant_id === row.restaurant_id &&
      entry.confirmed_by === row.confirmed_by
    ) {
      return false;
    }
    return true;
  });
  return [row, ...without]
    .sort((a, b) => Date.parse(b.confirmed_at) - Date.parse(a.confirmed_at))
    .slice(0, 50);
}

export function useDinnerSync() {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<SessionRow | null>(null);
  const [counts, setCounts] = useState<Record<string, VisitCountRow>>({});
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(supabaseConfigured ? "connecting" : "offline");
  const [notice, setNotice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const sessionRef = useRef<SessionRow | null>(null);
  const serverSessionRef = useRef<SessionRow | null>(null);
  const serverSeenRef = useRef(0);
  const pendingRef = useRef<SessionOp[]>([]);
  const lastAppliedRef = useRef(0);
  const opSeq = useRef(0);
  const countsRef = useRef<Record<string, VisitCountRow>>({});
  const hiddenRef = useRef<Set<string>>(new Set());
  const confirmHoldRef = useRef<string | null>(null);
  const pendingHiddenRef = useRef<Map<string, boolean>>(new Map());
  const confirmingRestaurantRef = useRef<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((message: string | null) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(message);
    if (message) {
      noticeTimer.current = setTimeout(() => setNotice(null), 5000);
    }
  }, []);

  const adoptServer = useCallback((row: SessionRow) => {
    if (!shouldApplyServerTime(row.updated_at, serverSeenRef.current)) return;
    const seen = Date.parse(row.updated_at);
    if (Number.isFinite(seen)) serverSeenRef.current = Math.max(serverSeenRef.current, seen);
    serverSessionRef.current = row;
    let next = applySessionOps(row, pendingRef.current);
    if (
      confirmHoldRef.current &&
      next.winner_id === confirmHoldRef.current &&
      next.status === "result"
    ) {
      next = { ...next, status: "confirmed" };
    }
    sessionRef.current = next;
    setSession(next);
  }, []);

  useEffect(() => {
    if (!supabaseConfigured) {
      setLoading(false);
      setSyncStatus("offline");
      return;
    }

    let cancelled = false;

    async function load() {
      const [nextSession, nextCounts, nextHistory, nextHidden] = await Promise.all([
        getSession(),
        loadVisitCounts(),
        loadHistory(),
        loadHiddenIds(),
      ]);
      if (cancelled) return;
      if (nextSession) adoptServer(nextSession);
      countsRef.current = nextCounts;
      setCounts(nextCounts);
      setHistory(nextHistory);
      const hidden = new Set(nextHidden);
      hiddenRef.current = hidden;
      setHiddenIds(hidden);
      setLoading(false);
      if (!nextSession) {
        notify("Couldn't load the shared session. Check the connection and refresh.");
      }
    }
    void load();

    let joined = false;
    let everJoined = false;
    const channel = supabase
      .channel(`dinner-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "sessions", filter: "id=eq.1" }, (payload) => {
        const change = payload as unknown as ChangePayload;
        if (change.eventType === "DELETE") return;
        const normalized = normalizeSession(change.new as Partial<SessionRow>);
        if (normalized) adoptServer(normalized);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "visit_counts" }, (payload) => {
        const change = payload as unknown as ChangePayload;
        if (change.eventType === "DELETE") {
          const id = String(change.old?.restaurant_id ?? "");
          if (!id) return;
          const next = { ...countsRef.current };
          delete next[id];
          countsRef.current = next;
          setCounts(next);
          return;
        }
        const row = change.new as unknown as VisitCountRow;
        if (!row?.restaurant_id) return;
        if (confirmingRestaurantRef.current === row.restaurant_id) return;
        const normalized: VisitCountRow = {
          restaurant_id: row.restaurant_id,
          lifetime: row.lifetime ?? 0,
          yearly: row.yearly ?? 0,
          monthly: row.monthly ?? 0,
          weekly: row.weekly ?? 0,
          last_visited: row.last_visited ?? null,
        };
        const next = { ...countsRef.current, [normalized.restaurant_id]: normalized };
        countsRef.current = next;
        setCounts(next);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "history" }, (payload) => {
        const change = payload as unknown as ChangePayload;
        if (change.eventType === "DELETE") {
          const id = String(change.old?.id ?? "");
          if (!id) return;
          setHistory((prev) => prev.filter((entry) => entry.id !== id));
          return;
        }
        const row = change.new as unknown as HistoryRow;
        if (!row?.id || !row.restaurant_id) return;
        setHistory((prev) => mergeHistory(prev, row));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "hidden" }, () => {
        void loadHiddenIds().then((ids) => {
          if (cancelled) return;
          const next = new Set(ids);
          for (const [id, hidden] of pendingHiddenRef.current) {
            if (hidden) next.add(id);
            else next.delete(id);
          }
          hiddenRef.current = next;
          setHiddenIds(next);
        });
      })
      .subscribe((status) => {
        if (cancelled) return;
        if (status === REALTIME_SUBSCRIBE_STATES.SUBSCRIBED) {
          joined = true;
          everJoined = true;
          setSyncStatus("live");
          return;
        }
        if (
          status === REALTIME_SUBSCRIBE_STATES.CHANNEL_ERROR ||
          status === REALTIME_SUBSCRIBE_STATES.TIMED_OUT ||
          status === REALTIME_SUBSCRIBE_STATES.CLOSED
        ) {
          joined = false;
          setSyncStatus("offline");
        }
      });

    supabase.realtime.onHeartbeat((status) => {
      if (cancelled) return;
      if (status === "ok") {
        if (joined) setSyncStatus("live");
        return;
      }
      if (
        everJoined &&
        (status === "timeout" || status === "error" || status === "disconnected")
      ) {
        joined = false;
        setSyncStatus("offline");
      }
    });

    return () => {
      cancelled = true;
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      supabase.realtime.onHeartbeat(() => {});
      void supabase.removeChannel(channel);
    };
  }, [adoptServer, notify]);

  const runOp = useCallback(
    async (partial: SessionOpInput, adminPassword?: string) => {
      const current = sessionRef.current;
      if (!current) {
        notify("Still loading the shared session.");
        return false;
      }
      const op = { ...partial, id: ++opSeq.current } as SessionOp;
      pendingRef.current = [...pendingRef.current, op];
      const next = applySessionOp(current, op);
      sessionRef.current = next;
      setSession(next);

      const result = await commitSessionOp(op, serverSessionRef.current, adminPassword);

      const reconciled = reconcileSession(
        sessionRef.current ?? current,
        result.ok ? result.row : null,
        pendingRef.current,
        op.id,
        lastAppliedRef.current
      );
      pendingRef.current = reconciled.ops;
      lastAppliedRef.current = reconciled.lastAppliedId;

      if (!result.ok) {
        const fresh = await getSession();
        if (fresh) {
          adoptServer(fresh);
        } else if (serverSessionRef.current) {
          const reverted = applySessionOps(serverSessionRef.current, pendingRef.current);
          sessionRef.current = reverted;
          setSession(reverted);
        }
        if (result.reason === "error") {
          notify(result.message || "Couldn't save that change. Check the connection and try again.");
        }
        return false;
      }

      if (!reconciled.ignored && shouldApplyServerTime(result.row.updated_at, serverSeenRef.current)) {
        const seen = Date.parse(result.row.updated_at);
        if (Number.isFinite(seen)) serverSeenRef.current = Math.max(serverSeenRef.current, seen);
        serverSessionRef.current = result.row;
        let merged = reconciled.session;
        if (
          confirmHoldRef.current &&
          merged.winner_id === confirmHoldRef.current &&
          merged.status === "result"
        ) {
          merged = { ...merged, status: "confirmed" };
        }
        sessionRef.current = merged;
        setSession(merged);
      }
      return true;
    },
    [adoptServer, notify]
  );

  const toggleRestaurant = useCallback(
    (id: string) => {
      const current = sessionRef.current;
      if (!current) return Promise.resolve(false);
      const selected = !current.selected_ids.includes(id);
      return runOp({ kind: "toggle", restaurantId: id, selected });
    },
    [runOp]
  );

  const setSelection = useCallback(
    (selectedIds: string[]) => runOp({ kind: "set-selection", selectedIds }),
    [runOp]
  );

  const toggleMemberPresent = useCallback(
    (member: string) => {
      const current = sessionRef.current;
      if (!current) return Promise.resolve(false);
      return runOp({ kind: "present", member, present: !current.present.includes(member) });
    },
    [runOp]
  );

  const castVote = useCallback(
    (member: string, restaurantId: string) =>
      runOp({ kind: "vote", member, restaurantId, onlyIfStatus: ["voting"] }),
    [runOp]
  );

  const startSlot = useCallback(
    (winnerId: string) => runOp({ kind: "start-slot", winnerId, onlyIfStatus: ["selecting"] }),
    [runOp]
  );

  const startVote = useCallback(
    (top3Ids: string[]) => runOp({ kind: "start-vote", top3Ids, onlyIfStatus: ["selecting"] }),
    [runOp]
  );

  const finishSpin = useCallback(
    (winnerId: string) => runOp({ kind: "finish-spin", winnerId, onlyIfStatus: ["spinning", "result"] }),
    [runOp]
  );

  const finishVote = useCallback(
    (winnerId: string) => runOp({ kind: "finish-vote", winnerId, onlyIfStatus: ["voting", "result"] }),
    [runOp]
  );

  const startOver = useCallback(() => runOp({ kind: "start-over" }), [runOp]);

  const endRound = useCallback(
    (adminPassword: string) => runOp({ kind: "end-round" }, adminPassword),
    [runOp]
  );

  const restartSession = useCallback(
    (adminPassword: string) => runOp({ kind: "restart" }, adminPassword),
    [runOp]
  );

  const confirmVisit = useCallback(
    async (input: { restaurantId: string; restaurantName: string; confirmedBy: string }) => {
      const current = sessionRef.current;
      if (!current || !input.confirmedBy) return "error" as const;
      if (current.winner_id !== input.restaurantId) return "error" as const;
      if (current.status === "confirmed" || confirmingRestaurantRef.current) return "already" as const;

      confirmingRestaurantRef.current = input.restaurantId;
      setConfirming(true);
      const previous = countsRef.current[input.restaurantId] ?? null;
      const now = new Date();
      const optimistic = nextVisitCounts(previous, now);
      const optimisticRow: VisitCountRow = { restaurant_id: input.restaurantId, ...optimistic };
      countsRef.current = { ...countsRef.current, [input.restaurantId]: optimisticRow };
      setCounts({ ...countsRef.current });

      const tempId = `optimistic-${input.restaurantId}-${now.getTime()}`;
      const tempHistory: HistoryRow = {
        id: tempId,
        restaurant_id: input.restaurantId,
        restaurant_name: input.restaurantName,
        confirmed_by: input.confirmedBy,
        confirmed_at: optimistic.last_visited || now.toISOString(),
      };
      setHistory((prev) => [tempHistory, ...prev].slice(0, 50));

      confirmHoldRef.current = input.restaurantId;
      const optimisticSession = { ...current, status: "confirmed" };
      sessionRef.current = optimisticSession;
      setSession(optimisticSession);

      const result = await persistVisit({
        restaurantId: input.restaurantId,
        restaurantName: input.restaurantName,
        confirmedBy: input.confirmedBy,
      });

      confirmingRestaurantRef.current = null;
      setConfirming(false);

      if (result.outcome === "recorded") {
        confirmHoldRef.current = null;
        adoptServer(result.session);
        countsRef.current = { ...countsRef.current, [result.count.restaurant_id]: result.count };
        setCounts({ ...countsRef.current });
        setHistory((prev) => mergeHistory(prev, result.history));
        return "recorded" as const;
      }

      confirmHoldRef.current = null;
      if (result.outcome === "already") {
        const [freshSession, freshCounts, freshHistory] = await Promise.all([
          getSession(),
          loadVisitCounts(),
          loadHistory(),
        ]);
        if (freshSession) adoptServer(freshSession);
        countsRef.current = freshCounts;
        setCounts(freshCounts);
        setHistory(freshHistory);
        return "already" as const;
      }

      const freshSession = await getSession();
      if (freshSession?.status === "confirmed" && freshSession.winner_id === input.restaurantId) {
        const [freshCounts, freshHistory] = await Promise.all([loadVisitCounts(), loadHistory()]);
        adoptServer(freshSession);
        countsRef.current = freshCounts;
        setCounts(freshCounts);
        setHistory(freshHistory);
        return "already" as const;
      }

      if (previous) {
        countsRef.current = { ...countsRef.current, [input.restaurantId]: previous };
      } else {
        const nextCounts = { ...countsRef.current };
        delete nextCounts[input.restaurantId];
        countsRef.current = nextCounts;
      }
      setCounts({ ...countsRef.current });
      setHistory((prev) => prev.filter((entry) => entry.id !== tempId));
      if (freshSession) adoptServer(freshSession);
      else {
        sessionRef.current = current;
        setSession(current);
      }
      notify("Couldn't record that visit. Try again.");
      return "error" as const;
    },
    [adoptServer, notify]
  );

  const toggleHidden = useCallback(
    async (id: string) => {
      const wasHidden = hiddenRef.current.has(id);
      const wantHidden = !wasHidden;
      pendingHiddenRef.current.set(id, wantHidden);
      const next = new Set(hiddenRef.current);
      if (wantHidden) next.add(id);
      else next.delete(id);
      hiddenRef.current = next;
      setHiddenIds(next);
      const ok = wasHidden ? await showRestaurant(id) : await hideRestaurant(id);
      pendingHiddenRef.current.delete(id);
      if (!ok) {
        const reverted = new Set(hiddenRef.current);
        if (wasHidden) reverted.add(id);
        else reverted.delete(id);
        hiddenRef.current = reverted;
        setHiddenIds(reverted);
        notify("Couldn't update that restaurant.");
        return;
      }
      const ids = await loadHiddenIds();
      const converged = new Set(ids);
      for (const [pendingId, hidden] of pendingHiddenRef.current) {
        if (hidden) converged.add(pendingId);
        else converged.delete(pendingId);
      }
      hiddenRef.current = converged;
      setHiddenIds(converged);
    },
    [notify]
  );

  const resetCounts = useCallback(
    async (period: "weekly" | "monthly", adminPassword: string) => {
      const prev = countsRef.current;
      const optimistic: Record<string, VisitCountRow> = {};
      for (const [id, row] of Object.entries(prev)) {
        optimistic[id] = { ...row, [period]: 0 };
      }
      countsRef.current = optimistic;
      setCounts(optimistic);
      const result = await resetVisitPeriod(period, adminPassword);
      if ("message" in result) {
        countsRef.current = prev;
        setCounts(prev);
        notify(result.message);
        return false;
      }
      const next: Record<string, VisitCountRow> = {};
      for (const row of result.rows) next[row.restaurant_id] = row;
      countsRef.current = next;
      setCounts(next);
      return true;
    },
    [notify]
  );

  return {
    loading,
    configured: supabaseConfigured,
    session,
    counts,
    history,
    hiddenIds,
    syncStatus,
    notice,
    confirming,
    toggleRestaurant,
    setSelection,
    toggleMemberPresent,
    castVote,
    startSlot,
    startVote,
    finishSpin,
    finishVote,
    startOver,
    endRound,
    restartSession,
    confirmVisit,
    toggleHidden,
    resetCounts,
  };
}
