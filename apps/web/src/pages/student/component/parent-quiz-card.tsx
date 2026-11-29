import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, Heart } from "lucide-react";
import parentQuizService, { type ParentQuizSummaryDto } from "@/services/parent-quiz";

/**
 * "From your parent" teaser for the student dashboard. Hides itself entirely
 * when there's nothing pending or in progress to act on.
 */
export function ParentQuizDashboardCard() {
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState<ParentQuizSummaryDto[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    parentQuizService
      .getMyQuizzes()
      .then((res) => {
        if (!cancelled) setQuizzes(res.data?.data ?? []);
      })
      .catch(() => {
        if (!cancelled) setQuizzes([]);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!loaded) return null;
  const actionable = quizzes.filter((q) => q.status !== "Completed");
  if (actionable.length === 0) return null;

  const latest = [...actionable].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

  return (
    <button
      type="button"
      onClick={() => navigate("/student/parent-quiz")}
      className="st-card st-card-interactive group flex w-full items-center gap-3 p-4 text-left"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#e924a1] to-[#f472b6] text-white shadow-sm">
        <Heart className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="st-eyebrow">From your parent</p>
        <p className="truncate text-sm font-semibold text-[var(--st-text)]">
          {actionable.length === 1 ? "A practice quiz is waiting" : `${actionable.length} practice quizzes waiting`}
        </p>
        <p className="truncate text-xs text-[var(--st-subtle)]">Latest: {latest.title}</p>
      </div>
      <ChevronRight className="size-4 shrink-0 text-[var(--st-faint)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--st-brand-fg)]" />
    </button>
  );
}

export default ParentQuizDashboardCard;
