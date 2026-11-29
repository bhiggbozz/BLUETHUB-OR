import { useMemo } from "react";
import { motion } from "framer-motion";
import { ClipboardList } from "lucide-react";
import { stagger } from "@/utils/motion";
import { EmptyState, SkeletonRows } from "../../component/ui/primitives";
import { getQuizStatus } from "../interfaces";
import type { SubjectData } from "../use-subject-data";
import PerformanceOverview from "./performance-overview";
import QuizRow from "./quiz-row";

// To take first, then ones worth retrying, then passed, then not-yet-ready.
const ORDER = { available: 0, fail: 1, pass: 2, locked: 3 } as const;

function AssessmentsTab({ data }: { data: SubjectData }) {
  const { quizzes, loading } = data;
  const sorted = useMemo(() => [...quizzes].sort((a, b) => ORDER[getQuizStatus(a)] - ORDER[getQuizStatus(b)]), [quizzes]);

  return (
    <div className="space-y-6">
      <PerformanceOverview />

      <section>
        <div className="mb-3 flex items-baseline justify-between px-1">
          <h2 className="text-[15px] font-semibold text-[var(--st-text)]">Lesson quizzes</h2>
          {!loading && quizzes.length > 0 && <span className="text-xs text-[var(--st-subtle)]">{quizzes.length} total</span>}
        </div>

        {loading ? (
          <div className="st-card p-5">
            <SkeletonRows rows={3} />
          </div>
        ) : quizzes.length === 0 ? (
          <div className="st-card">
            <EmptyState icon={ClipboardList} title="No quizzes yet" hint="Quizzes your teacher attaches to lessons in this subject will show up here." />
          </div>
        ) : (
          <motion.ul variants={stagger(0.04)} initial="hidden" animate="show" className="space-y-2.5">
            {sorted.map((quiz) => (
              <QuizRow key={quiz.quizCode} quiz={quiz} />
            ))}
          </motion.ul>
        )}
      </section>
    </div>
  );
}

export default AssessmentsTab;
