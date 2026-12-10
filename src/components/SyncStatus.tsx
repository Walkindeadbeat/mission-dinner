import type { SyncStatus as SyncStatusValue } from "@/lib/useDinnerSync";

const LABEL: Record<SyncStatusValue, string> = {
  live: "Live sync on",
  connecting: "Connecting…",
  offline: "Live sync off",
};

const DOT: Record<SyncStatusValue, string> = {
  live: "bg-teal-500",
  connecting: "bg-amber-400",
  offline: "bg-slate-300",
};

export default function SyncStatus({ status }: { status: SyncStatusValue }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-block h-1.5 w-1.5 rounded-full ${DOT[status]}`} aria-hidden />
      <span>{LABEL[status]}</span>
    </span>
  );
}
