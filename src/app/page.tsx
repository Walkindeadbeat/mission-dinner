"use client";

import { useMemo, useState } from "react";
import {
  restaurants,
  FAMILY_MEMBERS,
  FamilyMember,
  isOpenToday,
  isOpenNow,
  getTodayKey,
  Restaurant,
} from "@/data/restaurants";
import {
  membersStillVoting,
  presentVoteCount,
  presentVoterNames,
  tallyWinner,
} from "@/lib/dinnerLogic";
import { useDinnerSync } from "@/lib/useDinnerSync";
import SlotMachine from "@/components/SlotMachine";
import SyncStatus from "@/components/SyncStatus";
import Notice from "@/components/Notice";

type Mode = "select" | "slot" | "vote" | "result";

export default function HomePage() {
  const [member, setMember] = useState<FamilyMember | "">("");
  const [filterOpenToday, setFilterOpenToday] = useState(false);
  const [filterOpenNow, setFilterOpenNow] = useState(false);
  const sync = useDinnerSync();

  const selected = useMemo(() => new Set(sync.session?.selected_ids || []), [sync.session]);
  const mode = (sync.session?.mode || "select") as Mode;
  const top3Ids = sync.session?.top3_ids || [];
  const votes = sync.session?.votes || {};
  const present = sync.session?.present ?? [...FAMILY_MEMBERS];
  const visitRecorded = sync.session?.status === "confirmed" || sync.confirming;

  const visibleRestaurants = useMemo(() => {
    return restaurants.filter((restaurant) => {
      if (sync.hiddenIds.has(restaurant.id)) return false;
      if (filterOpenToday && !isOpenToday(restaurant)) return false;
      if (filterOpenNow && !isOpenNow(restaurant)) return false;
      return true;
    });
  }, [sync.hiddenIds, filterOpenToday, filterOpenNow]);

  const selectedList = useMemo(
    () => restaurants.filter((restaurant) => selected.has(restaurant.id) && !sync.hiddenIds.has(restaurant.id)),
    [selected, sync.hiddenIds]
  );

  const top3 = useMemo(
    () => restaurants.filter((restaurant) => top3Ids.includes(restaurant.id)),
    [top3Ids]
  );

  const winner = useMemo(
    () => restaurants.find((restaurant) => restaurant.id === sync.session?.winner_id) || null,
    [sync.session?.winner_id]
  );

  const waiting = membersStillVoting(votes, present);
  const everyoneVoted = present.length > 0 && waiting.length === 0;
  const todayKey = getTodayKey();

  const selectAll = () => {
    void sync.setSelection(visibleRestaurants.map((restaurant) => restaurant.id));
  };

  const selectNone = () => {
    void sync.setSelection([]);
  };

  const startSlot = () => {
    if (selectedList.length === 0) return;
    const picked = selectedList[Math.floor(Math.random() * selectedList.length)];
    void sync.patchSession({ mode: "slot", winner_id: picked.id, status: "spinning" }, ["selecting"]);
  };

  const startVote = () => {
    if (selectedList.length < 3) {
      alert("Select at least 3 places for Top 3 Vote");
      return;
    }
    const shuffled = [...selectedList].sort(() => Math.random() - 0.5);
    const three = shuffled.slice(0, 3).map((restaurant) => restaurant.id);
    void sync.patchSession(
      {
        mode: "vote",
        top3_ids: three,
        votes: {},
        winner_id: null,
        status: "voting",
      },
      ["selecting"]
    );
  };

  const handleSlotResult = (restaurant: Restaurant) => {
    void sync.patchSession(
      { mode: "result", winner_id: restaurant.id, status: "result" },
      ["spinning", "result"]
    );
  };

  const showVoteWinner = () => {
    const bestId = tallyWinner(
      votes,
      present,
      top3.map((restaurant) => restaurant.id)
    );
    const chosen = top3.find((restaurant) => restaurant.id === bestId);
    if (!chosen) return;
    void sync.patchSession(
      { mode: "result", winner_id: chosen.id, status: "result" },
      ["voting", "result"]
    );
  };

  const confirmThisVisit = () => {
    if (!winner || !member || visitRecorded) return;
    void sync.confirmVisit({
      restaurantId: winner.id,
      restaurantName: winner.name,
      confirmedBy: member,
    });
  };

  const resetToSelect = () => {
    void sync.patchSession({
      mode: "select",
      top3_ids: [],
      votes: {},
      winner_id: null,
      status: "selecting",
    });
  };

  if (!sync.configured) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="mc2-card p-8 max-w-md w-full text-center space-y-3">
          <h1 className="text-2xl font-bold text-pink-700">Mission Dinner</h1>
          <p className="text-sm text-slate-600">
            Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY so every phone can share the same session.
          </p>
        </div>
      </main>
    );
  }

  if (sync.loading) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="text-pink-600 font-medium">Loading Mission Dinner...</div>
      </main>
    );
  }

  if (!sync.session) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="mc2-card p-8 max-w-md w-full text-center space-y-4">
          <h1 className="text-2xl font-bold text-pink-700">Mission Dinner</h1>
          <Notice message={sync.notice || "Couldn't load the shared session."} />
          <button onClick={() => window.location.reload()} className="mc2-button-primary w-full">
            Try again
          </button>
        </div>
      </main>
    );
  }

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
              <button key={name} onClick={() => setMember(name)} className="mc2-button-primary w-full">
                {name}
              </button>
            ))}
          </div>
        </div>
      </main>
    );
  }

  if (mode === "slot") {
    return (
      <main className="min-h-screen p-4 max-w-lg mx-auto pt-8 space-y-4">
        <div className="text-center text-sm text-slate-500">
          Signed in as {member} · <SyncStatus status={sync.syncStatus} />
        </div>
        <Notice message={sync.notice} />
        {selectedList.length === 0 ? (
          <div className="mc2-card p-6 text-center space-y-3">
            <p className="text-sm text-slate-600">Nothing left to spin.</p>
            <button onClick={resetToSelect} className="text-sm text-slate-500 underline">
              Back to list
            </button>
          </div>
        ) : (
          <SlotMachine
            options={selectedList}
            predeterminedWinner={winner}
            onResult={handleSlotResult}
            onCancel={resetToSelect}
          />
        )}
      </main>
    );
  }

  if (mode === "vote") {
    return (
      <main className="min-h-screen p-4 max-w-lg mx-auto pt-8 space-y-4">
        <div className="text-center text-sm text-slate-500">
          Signed in as {member} · <SyncStatus status={sync.syncStatus} />
        </div>
        <Notice message={sync.notice} />
        <div className="mc2-card p-6 space-y-5">
          <h2 className="text-xl font-bold text-pink-700 text-center">Top 3 Vote</h2>
          <p className="text-sm text-slate-500 text-center">
            Present: {present.length > 0 ? present.join(", ") : "nobody yet"}
          </p>

          <div className="space-y-3">
            {top3.map((restaurant) => {
              const voteCount = presentVoteCount(votes, present, restaurant.id);
              const names = presentVoterNames(votes, present, restaurant.id);
              const isMyChoice = votes[member] === restaurant.id;
              return (
                <button
                  key={restaurant.id}
                  onClick={() => void sync.castVote(member, restaurant.id)}
                  className={`w-full text-left p-4 rounded-xl border-2 transition ${
                    isMyChoice ? "border-pink-500 bg-pink-50" : "border-slate-200 bg-white hover:border-pink-300"
                  }`}
                >
                  <div className="font-semibold">{restaurant.name}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    {voteCount} vote{voteCount !== 1 ? "s" : ""}
                    {names.length > 0 ? <span className="ml-1">({names.join(", ")})</span> : null}
                  </div>
                </button>
              );
            })}
          </div>

          {everyoneVoted ? (
            <button onClick={showVoteWinner} className="mc2-button-teal w-full">
              See Winner
            </button>
          ) : (
            <p className="text-xs text-center text-slate-400">
              {present.length === 0 ? "Nobody is marked present." : `Waiting on ${waiting.join(", ")}`}
            </p>
          )}

          <button onClick={resetToSelect} className="text-sm text-slate-500 underline w-full text-center">
            Back to list
          </button>
        </div>
      </main>
    );
  }

  if (mode === "result" && winner) {
    const stats = sync.counts[winner.id] || { lifetime: 0, yearly: 0, monthly: 0, weekly: 0 };
    return (
      <main className="min-h-screen p-4 max-w-lg mx-auto pt-8 space-y-5">
        <div className="text-center text-sm text-slate-500">
          Signed in as {member} · <SyncStatus status={sync.syncStatus} />
        </div>
        <Notice message={sync.notice} />
        <div className="mc2-card p-6 space-y-4 text-center">
          <div className="text-sm text-teal-600 font-medium">Tonight we eat at</div>
          <h2 className="text-2xl font-bold text-slate-800">{winner.name}</h2>
          <p className="text-sm text-slate-500">{winner.address}</p>
          {winner.phone ? (
            <a href={`tel:${winner.phone}`} className="block text-pink-600 font-medium">
              {winner.phone}
            </a>
          ) : null}
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(winner.mapsQuery)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block text-sm text-teal-600 underline"
          >
            Open in Google Maps
          </a>

          {winner.gfNotes ? (
            <div className="text-left text-xs bg-pink-50 rounded-lg p-3 text-slate-600">
              <strong>GF / DF note:</strong> {winner.gfNotes}
            </div>
          ) : null}

          <div className="text-xs text-slate-500 grid grid-cols-4 gap-1 pt-2">
            <div>
              <div className="font-bold text-slate-700">{stats.lifetime}</div>Life
            </div>
            <div>
              <div className="font-bold text-slate-700">{stats.yearly}</div>Year
            </div>
            <div>
              <div className="font-bold text-slate-700">{stats.monthly}</div>Month
            </div>
            <div>
              <div className="font-bold text-slate-700">{stats.weekly}</div>Week
            </div>
          </div>

          {visitRecorded ? (
            <div className="text-teal-600 font-medium py-3">Visit recorded. Enjoy!</div>
          ) : (
            <button onClick={confirmThisVisit} className="mc2-button-primary w-full mt-4">
              We went here (confirm)
            </button>
          )}

          <button onClick={resetToSelect} className="text-sm text-slate-500 underline">
            Start over
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen pb-28">
      <header className="sticky top-0 z-20 bg-white/80 backdrop-blur-md border-b border-pink-100 px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-pink-700">Mission Dinner</h1>
            <p className="text-xs text-slate-500">
              Signed in as {member} · <SyncStatus status={sync.syncStatus} />
            </p>
          </div>
          <button onClick={() => setMember("")} className="text-xs text-pink-600 underline">
            Switch
          </button>
        </div>
      </header>

      <div className="max-w-lg mx-auto px-4 pt-4 space-y-4">
        <Notice message={sync.notice} />
        <p className="text-xs text-slate-500">
          Here tonight: {present.length > 0 ? present.join(", ") : "nobody yet"}
        </p>
        {sync.history.length > 0 ? (
          <div className="text-xs text-slate-500">
            Recent: {sync.history
              .slice(0, 3)
              .map((entry) => entry.restaurant_name)
              .join(" · ")}
          </div>
        ) : null}

        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setFilterOpenToday((value) => !value)}
            className={`text-xs px-3 py-1.5 rounded-full border ${
              filterOpenToday ? "bg-teal-500 text-white border-teal-500" : "bg-white border-slate-200 text-slate-600"
            }`}
          >
            Open Today
          </button>
          <button
            onClick={() => setFilterOpenNow((value) => !value)}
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
          {visibleRestaurants.map((restaurant) => {
            const hours = restaurant.hours[todayKey];
            const openLabel = hours.closed ? "Closed today" : `${hours.open} – ${hours.close}`;
            const isSelected = selected.has(restaurant.id);
            const count = sync.counts[restaurant.id];

            return (
              <label
                key={restaurant.id}
                className={`mc2-card p-4 flex gap-3 cursor-pointer transition ${
                  isSelected ? "ring-2 ring-pink-400 bg-pink-50/50" : ""
                }`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => void sync.toggleRestaurant(restaurant.id)}
                  className="mt-1 h-5 w-5 accent-pink-500"
                />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-slate-800 flex items-center gap-2">
                    {restaurant.name}
                    {count && count.lifetime > 0 ? (
                      <span className="text-[10px] bg-pink-100 text-pink-700 px-1.5 py-0.5 rounded-full">
                        {count.lifetime}
                      </span>
                    ) : null}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{openLabel}</div>
                  {restaurant.notes ? (
                    <div className="text-xs text-slate-600 mt-1 line-clamp-2">{restaurant.notes}</div>
                  ) : null}
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {selectedList.length > 0 ? (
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
      ) : null}
    </main>
  );
}
