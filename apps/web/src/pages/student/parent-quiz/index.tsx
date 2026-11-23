import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { motion } from "framer-motion";
import { HeartHandshake } from "lucide-react";
import { stagger } from "@/utils/motion";
import { EmptyState, PageHeader, PanelError, SkeletonRows, StatChip } from "../component/ui/primitives";
import type { RootState } from "@/store";
import { setQuizzes } from "@/store/parent-quiz-slice";
import parentQuizService from "@/services/parent-quiz";
import { QuizCard } from "./components/quiz-card";

function extractMessage(err: unknown, fallback: string): string {
  const e = err as { response?: { data?: { responseMessage?: string; message?: string } }; message?: string };
  return e?.response?.data?.responseMessage || e?.response?.data?.message || e?.message || fallback;
}

const StudentParentQuizList = () => {
  const dispatch = useDispatch();
  const quizzes = useSelector((s: RootState) => s.parentQuiz.quizzes);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    parentQuizService
      .getMyQuizzes()
      .then((res) => {
        if (cancelled) return;
        dispatch(setQuizzes(res.data?.data ?? []));
      })
      .catch((err) => {
        if (!cancelled) setError(extractMessage(err, "Couldn't load your practice quizzes."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dispatch, nonce]);

  const sorted = useMemo(
    () => [...quizzes].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [quizzes],
  );

  const toDo = quizzes.filter((q) => q.status !== "Completed").length;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="From your parent" title="Practice quizzes" description="Practice quizzes your parent set just for you.">
        {!loading && quizzes.length > 0 && <StatChip label="to do" value={toDo} tone="brand" />}
      </PageHeader>

      {loading ? (
        <div className="st-card p-5">
          <SkeletonRows rows={3} />
        </div>
      ) : error ? (
        <div className="st-card p-5">
          <PanelError message={error} onRetry={() => setNonce((n) => n + 1)} />
        </div>
      ) : sorted.length === 0 ? (
        <div className="st-card">
          <EmptyState icon={HeartHandshake} title="Nothing here yet" hint="When your parent sets you a practice quiz, it will appear here." />
        </div>
      ) : (
        <motion.ul variants={stagger(0.05)} initial="hidden" animate="show" className="space-y-3">
          {sorted.map((quiz) => (
            <QuizCard key={quiz.id} quiz={quiz} />
          ))}
        </motion.ul>
      )}
    </div>
  );
};

export default StudentParentQuizList;
