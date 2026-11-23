import { performanceService, type StudentPerformanceDetailDto, type StudentSummaryDto } from "@/services/performance";
import { studentService, type StudentDashboardStats } from "@/services/student";

// Module-level so `useLoad` gets stable references.

export const fetchStudentSummary = async (): Promise<StudentSummaryDto | null> => {
  const res = await performanceService.getStudentSummary();
  return res.data?.data ?? null;
};

export const fetchWeekStats = async (): Promise<StudentDashboardStats | null> => {
  const res = await studentService.getDashboardStats();
  if (res.data.status !== "successful") throw new Error(res.data.responseMessage || "Stats unavailable");
  return res.data.data;
};

export const fetchPerformanceList = async (): Promise<StudentPerformanceDetailDto[] | null> => {
  const res = await performanceService.getDashboard();
  const list = res.data?.data;
  return Array.isArray(list) ? (list as StudentPerformanceDetailDto[]) : null;
};

export type NextAction =
  | { kind: "assessment"; title: string; to: string; meta: string }
  | { kind: "quiz"; title: string; to: string; meta: string }
  | { kind: "lesson"; title: string; to: string; meta: string }
  | { kind: "clear" };

/**
 * The single most useful thing to do next, from real pending work:
 * assessments (graded) first, then lesson quizzes, then unwatched lessons.
 */
export function pickNextAction(summary: StudentSummaryDto): NextAction {
  const a = summary.unattemptedAssessments[0];
  if (a) {
    return { kind: "assessment", title: a.title, to: `/student/assessment/${a.assessmentId}`, meta: `Assessment · ${a.code}` };
  }
  const q = summary.unattemptedQuizzes[0];
  if (q) {
    return { kind: "quiz", title: `${q.lessonTitle} quiz`, to: `/student/quiz/${q.quizCode}`, meta: q.subjectName };
  }
  const l = summary.unwatchedLessons[0];
  if (l) {
    return { kind: "lesson", title: l.lessonTitle, to: "/student/recorded-class", meta: l.subjectName };
  }
  return { kind: "clear" };
}
