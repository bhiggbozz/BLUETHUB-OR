import { useCallback, useEffect, useState } from "react";
import studentService, { type StudentPublishedLesson } from "@/services/student";
import quizService from "@/services/quiz";
import { getErrorMessage } from "./component/course-header";
import type { Quiz } from "./interfaces";

export interface SubjectData {
  lessons: StudentPublishedLesson[];
  quizzes: Quiz[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/**
 * Lessons + quizzes for one subject, fetched once for the whole subject page
 * (header and every tab read from this instead of re-requesting).
 */
export function useSubjectData(subjectId: string | undefined): SubjectData {
  const [lessons, setLessons] = useState<StudentPublishedLesson[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!subjectId) {
      setError("Subject ID is required");
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([studentService.getLessonsBySubject(subjectId), quizService.getSubjectQuizzes(subjectId)])
      .then(([lessonsRes, quizRes]) => {
        if (cancelled) return;
        if (!lessonsRes.data.status) {
          setError(lessonsRes.data.responseMessage ?? "Failed to load subject details");
          return;
        }
        setLessons(lessonsRes.data.data?.lessons ?? []);
        setQuizzes((quizRes.data.data as unknown as Quiz[]) ?? []);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err, "Something went wrong while loading this subject"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subjectId, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { lessons, quizzes, loading, error, reload };
}
