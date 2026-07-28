"use client";

import { useState, useEffect, useRef } from "react";
import { Restaurant } from "@/data/restaurants";

type Props = {
  options: Restaurant[];
  predeterminedWinner: Restaurant | null;
  onResult: (r: Restaurant) => void;
  onCancel: () => void;
};

export default function SlotMachine({ options, predeterminedWinner, onResult, onCancel }: Props) {
  const [spinning, setSpinning] = useState(false);
  const [display, setDisplay] = useState<Restaurant | null>(null);
  const [final, setFinal] = useState<Restaurant | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hasStarted = useRef(false);

  useEffect(() => {
    // Auto-start the spin once we have a predetermined winner
    if (predeterminedWinner && options.length > 0 && !hasStarted.current) {
      hasStarted.current = true;
      startSpin(predeterminedWinner);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [predeterminedWinner, options]);

  const startSpin = (winner: Restaurant) => {
    setSpinning(true);
    setFinal(null);
    let ticks = 0;
    const totalTicks = 28 + Math.floor(Math.random() * 10);

    intervalRef.current = setInterval(() => {
      ticks++;
      const random = options[Math.floor(Math.random() * options.length)];
      setDisplay(random);
      if (ticks >= totalTicks) {
        if (intervalRef.current) clearInterval(intervalRef.current);
        setDisplay(winner);
        setFinal(winner);
        setSpinning(false);
      }
    }, 70);
  };

  return (
    <div className="mc2-card p-6 space-y-5 text-center">
      <h2 className="text-xl font-bold text-pink-700">Slot Machine</h2>

      <div className="relative h-28 flex items-center justify-center overflow-hidden rounded-xl bg-gradient-to-b from-pink-100 to-fuchsia-100 border-2 border-pink-300">
        {display ? (
          <div className={`text-lg font-bold text-slate-800 transition-all ${spinning ? "scale-95 opacity-80" : "scale-105"}`}>
            {display.name}
          </div>
        ) : (
          <div className="text-slate-400 text-sm">Spinning...</div>
        )}
      </div>

      {final && (
        <div className="space-y-3">
          <div className="text-sm text-teal-700 font-medium">Winner!</div>
          <div className="text-xl font-bold text-slate-800">{final.name}</div>
          <button onClick={() => onResult(final)} className="mc2-button-teal w-full">
            Continue
          </button>
        </div>
      )}

      <button onClick={onCancel} className="text-sm text-slate-500 underline">
        Back to list
      </button>
    </div>
  );
}
