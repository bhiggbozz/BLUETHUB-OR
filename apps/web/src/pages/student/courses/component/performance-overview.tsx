import { useEffect, useState } from "react";
import PerformanceCard, { PerformanceCardSkeleton } from "./performance-card";
import { type MyCourseDetailDto, performanceService } from "@/services/performance";
import { useParams } from "react-router-dom";
import { getErrorMessage } from "./course-header";
import { PanelError } from "../../component/ui/primitives";

function PerformanceOverview() {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [courseDetail, setCourseDetail] = useState<MyCourseDetailDto | null>(null);
  const [nonce, setNonce] = useState(0);
  const { subjectId = "" } = useParams<{ subjectId: string }>();

  useEffect(() => {
    if (!subjectId) {
      setErrorMessage("Subject ID is required");
      setLoading(false);
      return;
    }

    let isMounted = true;

    const loadPerformance = async () => {
      setLoading(true);
      setErrorMessage(null);

      try {
        const res = await performanceService.getMyCourseDetail(subjectId);
        if (!isMounted) return;

        if (!res.data.status) {
          setErrorMessage(res.data.responseMessage ?? "Failed to load your performance");
          return;
        }

        setCourseDetail(res.data.data);
      } catch (error) {
        if (!isMounted) return;
        setErrorMessage(getErrorMessage(error, "Something went wrong while loading this subject"));
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadPerformance();

    return () => {
      isMounted = false;
    };
  }, [subjectId, nonce]);

  return (
    <section>
      <h2 className="mb-3 px-1 text-[15px] font-semibold text-[var(--st-text)]">Your performance in this subject</h2>
      {errorMessage ? (
        <div className="st-card p-5">
          <PanelError message={errorMessage} onRetry={() => setNonce((n) => n + 1)} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {loading || !courseDetail ? (
            <>
              <PerformanceCardSkeleton />
              <PerformanceCardSkeleton />
            </>
          ) : (
            <>
              <PerformanceCard label="Quizzes" accent="quiz" stats={courseDetail.quiz} />
              <PerformanceCard label="Assessments" accent="assessment" stats={courseDetail.assessment} />
            </>
          )}
        </div>
      )}
    </section>
  );
}

export default PerformanceOverview;
