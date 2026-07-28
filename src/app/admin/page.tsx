"use client";

import { useState, useEffect } from "react";
import { FAMILY_MEMBERS, restaurants } from "@/data/restaurants";
import {
  loadCounts,
  loadHistory,
  loadPresent,
  savePresent,
  loadHidden,
  toggleHidden,
  Counts,
  HistoryEntry,
} from "@/lib/storage";

const ADMIN_PASSWORD = "Dodgerswin88";

export default function AdminPage() {
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [present, setPresent] = useState<string[]>([]);
  const [counts, setCounts] = useState<Record<string, Counts>>({});
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);

  useEffect(() => {
    if (authenticated) {
      setPresent(loadPresent());
      setCounts(loadCounts());
      setHistory(loadHistory());
      setHidden(loadHidden());
    }
  }, [authenticated]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (password === ADMIN_PASSWORD) {
      setAuthenticated(true);
    } else {
      alert("Incorrect password");
    }
  };

  const togglePresent = (name: string) => {
    const next = present.includes(name)
      ? present.filter((n) => n !== name)
      : [...present, name];
    setPresent(next);
    savePresent(next);
  };

  const handleToggleHidden = (id: string) => {
    const next = toggleHidden(id);
    setHidden(next);
  };

  if (!authenticated) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <form onSubmit={handleLogin} className="mc2-card p-8 max-w-sm w-full space-y-4">
          <h1 className="text-2xl font-bold text-pink-700 text-center">Dad Command Center</h1>
          <p className="text-sm text-slate-500 text-center">Mission Dinner Admin</p>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className="w-full px-4 py-3 rounded-xl border border-pink-200 focus:outline-none focus:ring-2 focus:ring-pink-400"
          />
          <button type="submit" className="mc2-button-primary w-full">
            Enter
          </button>
        </form>
      </main>
    );
  }

  const ranked = [...restaurants]
    .map((r) => ({
      ...r,
      c: counts[r.id] || { lifetime: 0, yearly: 0, monthly: 0, weekly: 0 },
      isHidden: hidden.includes(r.id),
    }))
    .sort((a, b) => b.c.lifetime - a.c.lifetime);

  return (
    <main className="min-h-screen p-4 max-w-lg mx-auto space-y-6 pb-12">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-pink-700">Dad Command Center</h1>
        <button
          onClick={() => setAuthenticated(false)}
          className="text-sm text-slate-500 underline"
        >
          Lock
        </button>
      </header>

      {/* Present controls */}
      <section className="mc2-card p-5 space-y-3">
        <h2 className="font-semibold text-slate-800">Who is Present Tonight?</h2>
        <p className="text-xs text-slate-500">
          Uncheck anyone not here so votes do not wait on them.
        </p>
        <div className="space-y-2">
          {FAMILY_MEMBERS.map((name) => (
            <label key={name} className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={present.includes(name)}
                onChange={() => togglePresent(name)}
                className="h-5 w-5 accent-pink-500"
              />
              <span
                className={
                  present.includes(name) ? "font-medium" : "text-slate-400 line-through"
                }
              >
                {name}
              </span>
            </label>
          ))}
        </div>
      </section>

      {/* Full restaurant list with hide toggles */}
      <section className="mc2-card p-5 space-y-3">
        <h2 className="font-semibold text-slate-800">Manage Restaurants</h2>
        <p className="text-xs text-slate-500">
          Toggle the switch to hide a place from the family list temporarily.
        </p>
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {ranked.map((r) => (
            <div
              key={r.id}
              className={`flex items-center justify-between gap-3 py-2 border-b border-slate-100 ${
                r.isHidden ? "opacity-50" : ""
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="font-medium text-sm truncate">{r.name}</div>
                <div className="text-xs text-slate-500">
                  L:{r.c.lifetime} · Y:{r.c.yearly} · M:{r.c.monthly} · W:{r.c.weekly}
                </div>
              </div>
              <button
                onClick={() => handleToggleHidden(r.id)}
                className={`text-xs px-3 py-1.5 rounded-full border shrink-0 ${
                  r.isHidden
                    ? "bg-slate-200 text-slate-600 border-slate-300"
                    : "bg-teal-100 text-teal-700 border-teal-300"
                }`}
              >
                {r.isHidden ? "Hidden" : "Visible"}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Recent history */}
      <section className="mc2-card p-5 space-y-3">
        <h2 className="font-semibold text-slate-800">Recent History</h2>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500">No visits confirmed yet.</p>
        ) : (
          <div className="space-y-2 text-sm">
            {history.slice(0, 15).map((h) => (
              <div
                key={h.id}
                className="flex justify-between border-b border-slate-100 py-1.5"
              >
                <span className="truncate pr-2">{h.restaurantName}</span>
                <span className="text-xs text-slate-400 shrink-0">
                  {h.confirmedBy} · {new Date(h.confirmedAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
