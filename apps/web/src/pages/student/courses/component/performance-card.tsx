import { ClipboardCheck, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PerformanceStats } from "../interfaces";
import { RankBadge, ScoreBar, scoreTone } from "../../component/ui/primitives";

export function PerformanceCardSkeleton() {
  return (
    <div className="st-card space-y-4 p-5" aria-busy="true">
      <div className="flex items-center gap-2.5">
        <span className="st-skeleton size-9 rounded-lg" />
        <span className="st-skeleton h-3.5 w-20" />
      </div>
      <div className="st-skeleton h-8 w-24" />
      <div className="st-skeleton h-2 w-full" />
    </div>
  );
}

/** Average score, attempt count and class rank for quizzes or assessments in one subject. */
function PerformanceCard({ label, accent, stats }: { label: string; accent: "quiz" | "assessment"; stats: PerformanceStats }) {
  const hasAttempts = stats.attemptCount > 0 && stats.averageScore !== null;
  const Icon = accent === "quiz" ? ListChecks : ClipboardCheck;
  const avg = stats.averageScore ?? 0;

  return (
    <div className="st-card p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2.5">
          <span className={cn("flex size-9 items-center justify-center rounded-lg", accent === "quiz" ? "bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]" : "bg-violet-50 text-violet-600")}>
            <Icon className="size-[18px]" />
          </span>
          <span className="text-sm font-semibold text-[var(--st-text)]">{label}</span>
        </span>
        {hasAttempts && stats.position !== null && stats.totalStudents > 0 && <RankBadge position={stats.position} of={stats.totalStudents} />}
      </div>

      {hasAttempts ? (
        <>
          <div className="mt-4 flex items-baseline gap-1.5">
            <span className={cn("st-num text-3xl font-semibold", scoreTone(avg).text)}>{Number.isInteger(avg) ? avg : avg.toFixed(1)}%</span>
            <span className="text-xs text-[var(--st-subtle)]">average</span>
          </div>
          <ScoreBar value={avg} className="mt-2.5" />
          <p className="mt-3 text-xs text-[var(--st-subtle)]">
            From {stats.attemptCount} attempt{stats.attemptCount === 1 ? "" : "s"}
          </p>
        </>
      ) : (
        <div className="mt-4">
          <p className="text-base font-semibold text-[var(--st-faint)]">No attempts yet</p>
          <p className="mt-0.5 text-xs text-[var(--st-subtle)]">Your average and class rank will appear once you've taken one.</p>
        </div>
      )}
    </div>
  );
}

export default PerformanceCard;
