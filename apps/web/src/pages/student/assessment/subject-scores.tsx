import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import { BarChart3, RefreshCw } from "lucide-react";
import { performanceService } from "@/services/performance";
import { stagger } from "@/utils/motion";
import { EmptyState, PageHeader, PanelError, SkeletonCards, StatChip, scoreTone } from "../component/ui/primitives";
import { useLoad } from "../component/ui/use-load";
import { ScoreCard } from "./score-card";

const fetchSubjectScores = async () => (await performanceService.getStudentSubjectScores()).data?.data ?? [];

const SubjectScores = () => {
  const scores = useLoad(fetchSubjectScores);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await performanceService.refreshPerformance();
      scores.reload();
      toast.success("Scores refreshed");
    } catch {
      toast.error("Couldn't refresh your scores. Try again in a moment.");
    } finally {
      setRefreshing(false);
    }
  };

  const { ordered, strongestId, focusId, overall } = useMemo(() => {
    const list = [...(scores.data ?? [])].sort((a, b) => b.averageScore - a.averageScore);
    const withQuizzes = list.filter((s) => s.quizCount > 0);
    const best = withQuizzes[0];
    const worst = withQuizzes[withQuizzes.length - 1];
    return {
      ordered: list,
      // Only call out a strongest/weakest subject when there's a real gap between them.
      strongestId: best && worst && best !== worst ? best.subjectId : null,
      focusId: best && worst && best !== worst && worst.averageScore < 70 ? worst.subjectId : null,
      overall: withQuizzes.length ? withQuizzes.reduce((s, x) => s + x.averageScore, 0) / withQuizzes.length : null,
    };
  }, [scores.data]);

  return (
    <div>
      <PageHeader eyebrow="Assessments" title="Subject scores" description="Your average in each subject and where you rank in your class, strongest first.">
        {overall != null && <StatChip label="across subjects" value={`${overall.toFixed(0)}%`} tone={scoreTone(overall).tone} />}
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing || scores.loading}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--st-line)] bg-white px-3.5 text-sm font-semibold text-[var(--st-text)] shadow-[var(--st-shadow-sm)] transition-colors hover:border-[#4F61E8]/40 hover:text-[var(--st-brand-fg)] disabled:opacity-50"
        >
          <RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </PageHeader>

      {scores.loading ? (
        <SkeletonCards />
      ) : scores.error ? (
        <div className="st-card p-5">
          <PanelError message="We couldn't load your subject scores." onRetry={scores.reload} />
        </div>
      ) : ordered.length === 0 ? (
        <div className="st-card">
          <EmptyState icon={BarChart3} title="No subject scores yet" hint="Take quizzes in your subjects and your averages will build up here." />
        </div>
      ) : (
        <motion.ul variants={stagger(0.04)} initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {ordered.map((s) => (
            <ScoreCard
              key={s.subjectId}
              title={s.subjectName}
              averageScore={s.averageScore}
              quizCount={s.quizCount}
              position={s.position}
              totalStudents={s.totalStudents}
              highlight={s.subjectId === strongestId ? "strongest" : s.subjectId === focusId ? "focus" : undefined}
            />
          ))}
        </motion.ul>
      )}
    </div>
  );
};

export default SubjectScores;
