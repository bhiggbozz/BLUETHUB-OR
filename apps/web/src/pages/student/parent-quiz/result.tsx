import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertCircle, Loader2 } from "lucide-react";
import parentQuizService, { type ParentQuizResultDto } from "@/services/parent-quiz";
import { ParentQuizResultView } from "./components/result-view";

function extractMessage(err: unknown, fallback: string): string {
  const e = err as { response?: { data?: { responseMessage?: string; message?: string } }; message?: string };
  return e?.response?.data?.responseMessage || e?.response?.data?.message || e?.message || fallback;
}

const StudentParentQuizResult = () => {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();
  const [result, setResult] = useState<ParentQuizResultDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!quizId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    parentQuizService
      .getMyQuizResult(quizId)
      .then((res) => {
        if (!cancelled) setResult(res.data?.data ?? null);
      })
      .catch((err) => {
        if (!cancelled) setError(extractMessage(err, "The result isn't ready yet."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [quizId]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-[var(--st-subtle)]">
        <Loader2 className="size-5 animate-spin text-[var(--st-brand-fg)]" />
        Loading your result…
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="mx-auto max-w-lg">
        <div className="st-card flex flex-col items-center gap-3 p-8 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
            <AlertCircle className="size-6" />
          </span>
          <p className="text-sm text-[var(--st-muted)]">{error ?? "Something went wrong."}</p>
          <button
            type="button"
            onClick={() => navigate("/student/parent-quiz")}
            className="inline-flex h-10 items-center rounded-xl bg-[#4F61E8] px-5 text-sm font-semibold text-white hover:bg-[#3246C5]"
          >
            Back to list
          </button>
        </div>
      </div>
    );
  }

  return <ParentQuizResultView result={result} />;
};

export default StudentParentQuizResult;
