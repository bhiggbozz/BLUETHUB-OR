import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Layers, Target } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@bluethub/ui-kit";
import { performanceService } from "@/services/performance";
import { cn } from "@/lib/utils";
import { stagger } from "@/utils/motion";
import { EmptyState, PageHeader, PanelError, SkeletonCards, scoreTone } from "../component/ui/primitives";
import { useLoad } from "../component/ui/use-load";
import { ScoreCard } from "./score-card";

const fetchSubtopicScores = async () => (await performanceService.getStudentSubtopicScores()).data?.data ?? [];

const ALL = "__all__";

const SubtopicScores = () => {
  const scores = useLoad(fetchSubtopicScores);
  const [subject, setSubject] = useState<string>(ALL);

  const subjects = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of scores.data ?? []) map.set(s.subjectId, s.subjectName);
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [scores.data]);

  const inView = useMemo(
    () => (scores.data ?? []).filter((s) => subject === ALL || s.subjectId === subject),
    [scores.data, subject]
  );

  // The weakest few subtopics (below 70%) that have actual quiz data behind them.
  const focus = useMemo(
    () =>
      [...inView]
        .filter((s) => s.quizCount > 0 && s.averageScore < 70)
        .sort((a, b) => a.averageScore - b.averageScore)
        .slice(0, 3),
    [inView]
  );

  const ordered = useMemo(
    () => [...inView].sort((a, b) => a.subjectName.localeCompare(b.subjectName) || b.averageScore - a.averageScore),
    [inView]
  );

  return (
    <div>
      <PageHeader eyebrow="Assessments" title="Subtopic scores" description="Zoom in on individual subtopics to see exactly where to practise." />

      {scores.loading ? (
        <SkeletonCards />
      ) : scores.error ? (
        <div className="st-card p-5">
          <PanelError message="We couldn't load your subtopic scores." onRetry={scores.reload} />
        </div>
      ) : (scores.data ?? []).length === 0 ? (
        <div className="st-card">
          <EmptyState icon={Layers} title="No subtopic scores yet" hint="Quiz results are broken down by subtopic once you've taken a few." />
        </div>
      ) : (
        <div className="space-y-6">
          {subjects.length > 1 && (
            <Tabs value={subject} onValueChange={setSubject}>
              <TabsList className="h-auto group-data-[orientation=horizontal]/tabs:h-auto w-full flex-wrap justify-start gap-1 rounded-xl bg-white p-1 shadow-[var(--st-shadow-sm)] ring-1 ring-[var(--st-line)] sm:w-fit">
                {[[ALL, "All subjects"] as const, ...subjects].map(([id, name]) => (
                  <TabsTrigger
                    key={id}
                    value={id}
                    className="h-8 flex-none rounded-lg px-3 text-[12.5px] data-[state=active]:bg-[var(--st-brand-soft)] data-[state=active]:text-[var(--st-brand-ink)] dark:data-[state=active]:bg-[var(--st-brand-soft)] dark:data-[state=active]:text-[var(--st-brand-ink)] dark:data-[state=active]:border-transparent data-[state=active]:shadow-none"
                  >
                    {name}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}

          {focus.length > 0 && (
            <section className="rounded-[18px] border border-amber-200 bg-gradient-to-br from-amber-50/80 to-[var(--st-surface)] p-5 shadow-[var(--st-shadow)]">
              <div className="mb-3 flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                  <Target className="size-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-[var(--st-text)]">Practise these next</h2>
                  <p className="text-xs text-[var(--st-subtle)]">Your lowest-scoring subtopics{subject === ALL ? "" : " in this subject"}.</p>
                </div>
              </div>
              <ol className="grid gap-2 sm:grid-cols-3">
                {focus.map((f, i) => (
                  <li key={f.subtopicId ?? `${f.subjectId}-${i}`} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-amber-100">
                    <span className="st-num text-sm font-semibold text-amber-600">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-[var(--st-text)]">{f.subTopicName}</p>
                      <p className="truncate text-[11px] text-[var(--st-subtle)]">{f.subjectName}</p>
                    </div>
                    <span className={cn("st-num text-sm font-semibold", scoreTone(f.averageScore).text)}>{f.averageScore.toFixed(0)}%</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <motion.ul key={subject} variants={stagger(0.03)} initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {ordered.map((item, idx) => (
              <ScoreCard
                key={item.subtopicId ?? `st-${idx}`}
                title={item.subTopicName}
                subtitle={item.subjectName}
                averageScore={item.averageScore}
                quizCount={item.quizCount}
                position={item.position}
                totalStudents={item.totalStudents}
              />
            ))}
          </motion.ul>
        </div>
      )}
    </div>
  );
};

export default SubtopicScores;
