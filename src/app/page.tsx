"use client";

import { useState, useEffect, useMemo } from "react";
import {
  restaurants,
  FAMILY_MEMBERS,
  FamilyMember,
  isOpenToday,
  isOpenNow,
  getTodayKey,
  Restaurant,
} from "@/data/restaurants";
import { loadCounts, incrementCount, addHistory, loadHistory, HistoryEntry } from "@/lib/storage";
import { supabase, getSession, updateSession, SessionRow } from "@/lib/supabase";
import SlotMachine from "@/components/SlotMachine";
import VotePanel from "@/components/VotePanel";

type Mode = "select" | "slot" | "vote" | "result";

export default function HomePage() {
  const [member, setMember] = useState<FamilyMember | "">("");
  const [session, setSession] = useState<SessionRow | null>(null);
  const [counts, setCounts] = useState<Record<string, any>>({});
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [filterOpenToday, setFilterOpenToday] = useState(false);
  const [filterOpenNow, setFilterOpenNow] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);

  // Load session + subscribe to realtime
  useEffect(() => {
    let mounted = true;

    async function init() {
      const data = await getSession();
      if (mounted && data) setSession(data);
      setLoading(false);
      setCounts(loadCounts());
      setHistory(loadHistory());
    }
    init();

    const channel = supabase
      .channel("session-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "sessions" },
        (payload) => {
          if (payload.new) setSession(payload.new as SessionRow);
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const selected = useMemo(() => new Set(session?.selected_ids || []), [session]);
  const mode = (session?.mode || "select") as Mode;
  const top3Ids = session?.top3_ids || [];
  const votes = session?.votes || {};
  const winnerId = session?.winner_id;
  const present = session?.present || FAMILY_MEMBERS;

  const visibleRestaurants = useMemo(() => {
    return restaurants.filter((r) => {
      if (filterOpenToday && !isOpenToday(r)) return false;
      if (filterOpenNow && !isOpenNow(r)) return false;
      return true;
    });
  }, [filterOpenToday, filterOpenNow]);

  const selectedList = useMemo(
    () => restaurants.filter((r) => selected.has(r.id)),
    [selected]
  );

  const top3 = useMemo(
    () => restaurants.filter((r) => top3Ids.includes(r.id)),
    [top3Ids]
  );

  const winner = useMemo(
    () => restaurants.find((r) => r.id === winnerId) || null,
    [winnerId]
  );

  const toggle = async (id: string) => {
    if (!session) return;
    const next = new Set(session.selected_ids || []);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    await updateSession({ selected_ids: Array.from(next) });
  };

  const selectAll = async () => {
    await updateSession({ selected_ids: visibleRestaurants.map((r) => r.id) });
  };

  const selectNone = async () => {
    await updateSession({ selected_ids: [] });
  };

  const startSlot = async () => {
    if (selectedList.length === 0) return;
    setConfirmed(false);
    // Pick the winner once for everyone, then show the spin animation
    const winner = selectedList[Math.floor(Math.random() * selectedList.length)];
    await updateSession({
      mode: "slot",
      winner_id: winner.id,
      status: "spinning",
    });
  };

  const startVote = async () => {
    if (selectedList.length < 3) {
      alert("Select at least 3 places for Top 3 Vote");
      return;
    }
    const shuffled = [...selectedList].sort(() => Math.random() - 0.5);
    const three = shuffled.slice(0, 3).map((r) => r.id);
    setConfirmed(false);
    await updateSession({
      mode: "vote",
      top3_ids: three,
      votes: {},
      winner_id: null,
      status: "voting",
    });
  };

  const handleSlotResult = async (r: Restaurant) => {
    await updateSession({ mode: "result", winner_id: r.id, status: "result" });
  };

  const handleVoteResult = async (r: Restaurant) => {
    await updateSession({ mode: "result", winner_id: r.id, status: "result" });
  };

  const castVote = async (restaurantId: string) => {
    if (!member || !session) return;
    const newVotes = { ...session.votes, [member]: restaurantId };
    await updateSession({ votes: newVotes });
  };

  const confirmVisit = async () => {
    if (!winner || !member) return;
    incrementCount(winner.id);
    addHistory({
      restaurantId: winner.id,
      restaurantName: winner.name,
      confirmedBy: member,
      confirmedAt: new Date().toISOString(),
    });
    setCounts(loadCounts());
    setHistory(loadHistory());
    setConfirmed(true);
  };

  const resetToSelect = async () => {
    setConfirmed(false);
    await updateSession({
      mode: "select",
      top3_ids: [],
      votes: {},
      winner_id: null,
      status: "selecting",
    });
  };

  const todayKey = getTodayKey();

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="text-pink-600 font-medium">Loading Mission Dinner...</div>
      </main>
    );
  }

  // ===== Sign-in screen =====
  if (!member) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center p-6">
        <div className="mc2-card p-8 max-w-md w-full text-center space-y-6">
          <h1 className="text-3xl font-bold bg-gradient-to-r from-pink-600 to-fuchsia-600 bg-clip-text text-transparent">
            Mission Dinner
          </h1>
          <p className="text-slate-600 text-sm">The Definitive Food Choice</p>
          <p className="text-slate-500 text-sm mt-4">Who is choosing?</p>
          <div className="grid grid-cols-1 gap-3">
            {FAMILY_MEMBERS.map((name) => (
              <button
                key={name}
                onClick={() => setMember(name)}
                className="mc2-button-primary w-full"
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      </main>
    );
  }

  // ===== Slot Machine mode =====
  if (mode === "slot") {
    return (
      <main className="min-h-screen p-4 max-w-lg mx-auto pt-8">
        <div className="text-center text-sm text-slate-500 mb-4">
          Signed in as {member} · Live sync on
        </div>
        <SlotMachine
          options={selectedList}
          predeterminedWinner={winner}
          onResult={handleSlotResult}
          onCancel={resetToSelect}
        />
      </main>
    );
  }

  // ===== Vote mode =====
  if (mode === "vote") {
    return (
      <main className="min-h-screen p-4 max-w-lg mx-auto pt-8">
        <div className="text-center text-sm text-slate-500 mb-4">
          Signed in as {member} · Live sync on
        </div>
        <div className="mc2-card p-6 space-y-5">
          <h2 className="text-xl font-bold text-pink-700 text-center">Top 3 Vote</h2>
          <p className="text-sm text-slate-500 text-center">
            Present: {present.join(", ")}
          </p>

          <div className="space-y-3">
            {top3.map((r) => {
              const voteCount = Object.values(votes).filter((v) => v === r.id).length;
              const isMyChoice = votes[member] === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() => castVote(r.id)}
                  className={`w-full text-left p-4 rounded-xl border-2 transition ${
                    isMyChoice
                      ? "border-pink-500 bg-pink-50"
                      : "border-slate-200 bg-white hover:border-pink-300"
                  }`}
                >
                  <div className="font-semibold">{r.name}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    {voteCount} vote{voteCount !== 1 ? "s" : ""}
                    {Object.entries(votes)
                      .filter(([, id]) => id === r.id)
                      .map(([name]) => name)
                      .join(", ") && (
                      <span className="ml-1">
                        ({Object.entries(votes)
                          .filter(([, id]) => id === r.id)
                          .map(([name]) => name)
                          .join(", ")})
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Simple majority check */}
          {Object.keys(votes).length >= present.length && (
            <button
              onClick={() => {
                const counts: Record<string, number> = {};
                Object.values(votes).forEach((id) => {
                  counts[id] = (counts[id] || 0) + 1;
                });
                let bestId = top3[0]?.id;
                let best = 0;
                for (const [id, c] of Object.entries(counts)) {
                  if (c > best) {
                    best = c;
                    bestId = id;
                  }
                }
                const w = top3.find((r) => r.id === bestId);
                if (w) handleVoteResult(w);
              }}
              className="mc2-button-teal w-full"
            >
              See Winner
            </button>
          )}

          <button onClick={resetToSelect} className="text-sm text-slate-500 underline w-full text-center">
            Back to list
          </button>
        </div>
      </main>
    );
  }

  // ===== Result mode =====
  if (mode === "result" && winner) {
    const c = counts[winner.id] || { lifetime: 0, yearly: 0, monthly: 0, weekly: 0 };
    return (
      <main className="min-h-screen p-4 max-w-lg mx-auto pt-8 space-y-5">
        <div className="mc2-card p-6 space-y-4 text-center">
          <div className="text-sm text-teal-600 font-medium">Tonight we eat at</div>
          <h2 className="text-2xl font-bold text-slate-800">{winner.name}</h2>
          <p className="text-sm text-slate-500">{winner.address}</p>
          {winner.phone && (
            <a href={`tel:${winner.phone}`} className="block text-pink-600 font-medium">
              {winner.phone}
            </a>
          )}
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(winner.mapsQuery)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block text-sm text-teal-600 underline"
          >
            Open in Google Maps
          </a>

          {winner.gfNotes && (
            <div className="text-left text-xs bg-pink-50 rounded-lg p-3 text-slate-600">
              <strong>GF / DF note:</strong> {winner.gfNotes}
            </div>
          )}

          <div className="text-xs text-slate-500 grid grid-cols-4 gap-1 pt-2">
            <div><div className="font-bold text-slate-700">{c.lifetime}</div>Life</div>
            <div><div className="font-bold text-slate-700">{c.yearly}</div>Year</div>
            <div><div className="font-bold text-slate-700">{c.monthly}</div>Month</div>
            <div><div className="font-bold text-slate-700">{c.weekly}</div>Week</div>
          </div>

          {!confirmed ? (
            <button onClick={confirmVisit} className="mc2-button-primary w-full mt-4">
              We went here (confirm)
            </button>
          ) : (
            <div className="text-teal-600 font-medium py-3">Visit recorded. Enjoy!</div>
          )}

          <button onClick={resetToSelect} className="text-sm text-slate-500 underline">
            Start over
          </button>
        </div>
      </main>
    );
  }

  // ===== Main select screen =====
  return (
    <main className="min-h-screen pb-28">
      <header className="sticky top-0 z-20 bg-white/80 backdrop-blur-md border-b border-pink-100 px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-pink-700">Mission Dinner</h1>
            <p className="text-xs text-slate-500">
              Signed in as {member} · Live sync on
            </p>
          </div>
          <button onClick={() => setMember("")} className="text-xs text-pink-600 underline">
            Switch
          </button>
        </div>
      </header>

      <div className="max-w-lg mx-auto px-4 pt-4 space-y-4">
        {history.length > 0 && (
          <div className="text-xs text-slate-500">
            Recent: {history.slice(0, 3).map((h) => h.restaurantName).join(" · ")}
          </div>
        )}

        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setFilterOpenToday((v) => !v)}
            className={`text-xs px-3 py-1.5 rounded-full border ${
              filterOpenToday ? "bg-teal-500 text-white border-teal-500" : "bg-white border-slate-200 text-slate-600"
            }`}
          >
            Open Today
          </button>
          <button
            onClick={() => setFilterOpenNow((v) => !v)}
            className={`text-xs px-3 py-1.5 rounded-full border ${
              filterOpenNow ? "bg-teal-500 text-white border-teal-500" : "bg-white border-slate-200 text-slate-600"
            }`}
          >
            Open Now
          </button>
        </div>

        <div className="flex gap-2">
          <button onClick={selectAll} className="mc2-button-secondary text-sm flex-1">
            Select All
          </button>
          <button onClick={selectNone} className="mc2-button-secondary text-sm flex-1">
            Select None
          </button>
        </div>

        <div className="space-y-3">
          {visibleRestaurants.map((r) => {
            const h = r.hours[todayKey];
            const openLabel = h.closed ? "Closed today" : `${h.open} – ${h.close}`;
            const isSelected = selected.has(r.id);
            const c = counts[r.id];

            return (
              <label
                key={r.id}
                className={`mc2-card p-4 flex gap-3 cursor-pointer transition ${
                  isSelected ? "ring-2 ring-pink-400 bg-pink-50/50" : ""
                }`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggle(r.id)}
                  className="mt-1 h-5 w-5 accent-pink-500"
                />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-slate-800 flex items-center gap-2">
                    {r.name}
                    {c && c.lifetime > 0 && (
                      <span className="text-[10px] bg-pink-100 text-pink-700 px-1.5 py-0.5 rounded-full">
                        {c.lifetime}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{openLabel}</div>
                  {r.notes && (
                    <div className="text-xs text-slate-600 mt-1 line-clamp-2">{r.notes}</div>
                  )}
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {selected.size > 0 && (
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/90 backdrop-blur-md border-t border-pink-100">
          <div className="max-w-lg mx-auto flex gap-3">
            <button onClick={startSlot} className="mc2-button-primary flex-1">
              Slot Machine
            </button>
            <button onClick={startVote} className="mc2-button-teal flex-1">
              Top 3 Vote
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
