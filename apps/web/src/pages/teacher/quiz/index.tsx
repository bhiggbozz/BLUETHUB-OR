import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TcEmpty, TcSkeletonRows, TcStat, TeacherPageHeader, tcBtn } from "../component/ui/primitives";
import {
  Check,
  CircleHelp,
  ListChecks,
  PlusIcon,
  SquareChartGantt,
  UserRound,
} from "lucide-react";
import Card from "./card";
import { isTeacherRoleData, useAuthContext } from "@/contexts/auth-context";
import { quizService, type SubjectQuizItemDto } from "@/services/quiz";
import studentService, { type StudentPublishedLesson } from "@/services/student";
import { schoolService } from "@/services/school";

interface SubtopicInfo {
  name: string;
  topicName: string;
}

const ADMIN_ROLES = ["SuperAdministrator", "Administrator"];

const QuizIndex = () => {
  const navigate = useNavigate();
  const { user } = useAuthContext();
  const isAdmin = ADMIN_ROLES.includes(user?.roleName ?? "");
  const basePath = isAdmin ? "/admin" : "/teacher";

  const [quizzes, setQuizzes] = useState<SubjectQuizItemDto[]>([]);
  const [lessons, setLessons] = useState<StudentPublishedLesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [selectedSubtopic, setSelectedSubtopic] = useState<string | null>(null);

  const teacherRoleData =
    user?.roleData && isTeacherRoleData(user.roleData) ? user.roleData : null;

  const teacherSubjects = useMemo(() => {
    const seen = new Set<string>();
    const list: { subjectId: string; subjectName: string }[] = [];
    for (const cls of teacherRoleData?.classrooms ?? []) {
      for (const sub of cls.subjects ?? []) {
        if (!seen.has(sub.subjectId)) {
          seen.add(sub.subjectId);
          list.push({ subjectId: sub.subjectId, subjectName: sub.subjectName });
        }
      }
    }
    return list;
  }, [teacherRoleData]);

  // Admins have no classroom/subject assignments of their own (teacherRoleData
  // is null for them), so their subject list comes from the whole school
  // instead — same reason view-questions.tsx/create-quiz.tsx branch on isAdmin.
  const [adminSubjects, setAdminSubjects] = useState<{ subjectId: string; subjectName: string }[]>([]);
  useEffect(() => {
    if (!isAdmin) return;
    schoolService
      .getAllSubject()
      .then((res) => {
        const raw: { id: string; name: string }[] = (res.data as any)?.data?.subjects ?? [];
        setAdminSubjects(raw.map((s) => ({ subjectId: s.id, subjectName: s.name })));
      })
      .catch(() => {/* leave empty — subject dropdown just shows nothing to pick */});
  }, [isAdmin]);

  const allSubjects = isAdmin ? adminSubjects : teacherSubjects;

  // Load quizzes + lessons when subject changes
  useEffect(() => {
    if (!selectedSubject) {
      setQuizzes([]);
      setLessons([]);
      setSelectedSubtopic(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setQuizzes([]);
      setLessons([]);
      setSelectedSubtopic(null);
      try {
        const [quizRes, lessonRes] = await Promise.all([
          quizService.getSubjectQuizzes(selectedSubject),
          studentService.getLessonsBySubject(selectedSubject),
        ]);
        if (cancelled) return;

        setQuizzes(quizRes.data?.data ?? []);

        const lessonPayload = lessonRes.data?.data as unknown as Record<string, unknown> | undefined;
        const lessonList = (lessonPayload?.lessons ?? lessonPayload?.Lessons ?? []) as StudentPublishedLesson[];
        setLessons(lessonList);
      } catch {
        // silently fail
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [selectedSubject]);

  // Default to first subject on mount
  useEffect(() => {
    if (!selectedSubject && allSubjects.length > 0) {
      setSelectedSubject(allSubjects[0].subjectId);
    }
  }, [allSubjects, selectedSubject]);

  // Build subtopic map: quizCode → subtopic info (from lessons with matching quizCode)
  const quizSubtopicMap = useMemo(() => {
    const map: Record<string, SubtopicInfo> = {};
    for (const l of lessons) {
      if (l.quizCode) {
        map[l.quizCode] = {
          name: l.subTopic || "General",
          topicName: l.topicName || "",
        };
      }
    }
    return map;
  }, [lessons]);

  // Build unique subtopic list from current quizzes
  const subtopics = useMemo(() => {
    const seen = new Set<string>();
    const list: { key: string; name: string; count: number }[] = [];
    for (const q of quizzes) {
      const info = quizSubtopicMap[q.quizCode];
      const key = info?.name ?? "General";
      if (!seen.has(key)) {
        seen.add(key);
        list.push({ key, name: info?.topicName ? `${info.topicName} — ${key}` : key, count: 0 });
      }
      const entry = list.find((e) => e.key === key);
      if (entry) entry.count++;
    }
    return list;
  }, [quizzes, quizSubtopicMap]);

  const filteredQuizzes = useMemo(() => {
    if (!selectedSubtopic) return quizzes;
    return quizzes.filter((q) => {
      const info = quizSubtopicMap[q.quizCode];
      return (info?.name ?? "General") === selectedSubtopic;
    });
  }, [quizzes, quizSubtopicMap, selectedSubtopic]);

  const totalQuizzes = filteredQuizzes.length;
  const totalAttached = filteredQuizzes.length;
  const totalQuestionsUsed = filteredQuizzes.reduce((s, q) => s + q.totalQuestions, 0);
  const totalAttempts = filteredQuizzes.reduce((s, q) => s + q.attemptStatus.completedAttempts, 0);

  return (
    <div>
      <div>
        <TeacherPageHeader
          eyebrow="Quiz"
          title="My quizzes"
          description="Every quiz you've generated, by subject and subtopic, with how students did."
          icon={ListChecks}
          actions={
            <button type="button" onClick={() => navigate(`${basePath}/assessment/generate-quiz`)} className={tcBtn.primary}>
              <PlusIcon />
              Create quiz
            </button>
          }
        />

        <div>
          <div className="space-y-5">
            {/* Subject pills */}
            {allSubjects.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-3">
                {allSubjects.map((sub) => (
                  <button
                    key={sub.subjectId}
                    type="button"
                    onClick={() => { setSelectedSubject(sub.subjectId); setSelectedSubtopic(null); }}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${selectedSubject === sub.subjectId
                        ? "border-chestnut bg-chestnut/10 text-chestnut"
                        : "border-[var(--tc-line)] bg-white text-[var(--tc-muted)] hover:border-chestnut/40"
                      }`}
                  >
                    {sub.subjectName}
                  </button>
                ))}
              </div>
            )}

            {/* Subtopic filter pills — always visible when subject is selected */}
            {selectedSubject && (
              <div className="flex flex-wrap gap-1.5 mb-3 ml-1">
                <button
                  type="button"
                  onClick={() => setSelectedSubtopic(null)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all ${!selectedSubtopic
                      ? "border-chestnut bg-chestnut/10 text-chestnut"
                      : "border-[var(--tc-line)] bg-white text-[var(--tc-muted)] hover:border-chestnut/40"
                    }`}
                >
                  All ({quizzes.length})
                </button>
                {subtopics.map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setSelectedSubtopic(st.key)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all ${selectedSubtopic === st.key
                        ? "border-chestnut bg-chestnut/10 text-chestnut"
                        : "border-[var(--tc-line)] bg-white text-[var(--tc-muted)] hover:border-chestnut/40"
                      }`}
                  >
                    {st.name} ({st.count})
                  </button>
                ))}
              </div>
            )}

            {/* Stats grid */}
            <div className="my-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <TcStat label="Quizzes" value={totalQuizzes} icon={CircleHelp} tone="brand" />
              <TcStat label="Attached to lessons" value={totalAttached} icon={Check} tone="good" />
              <TcStat label="Questions used" value={totalQuestionsUsed} icon={SquareChartGantt} tone="brand" />
              <TcStat label="Student attempts" value={totalAttempts} icon={UserRound} tone="accent" />
            </div>

            {/* Quiz cards */}
            {loading ? (
              <div className="tc-card p-5" aria-busy>
                <TcSkeletonRows rows={3} />
              </div>
            ) : !selectedSubject ? (
              <div className="tc-card">
                <TcEmpty icon={CircleHelp} title="Pick a subject" hint="Choose a subject above to see the quizzes you've generated for it." />
              </div>
            ) : filteredQuizzes.length === 0 ? (
              <div className="tc-card">
                <TcEmpty
                  icon={CircleHelp}
                  title="No quizzes here yet"
                  hint="Build a quiz from your question bank, then attach it to a lesson so students can take it."
                  action={
                    <button type="button" onClick={() => navigate("/teacher/assessment/generate-quiz")} className={tcBtn.primary}>
                      Create a quiz
                    </button>
                  }
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredQuizzes.map((q) => (
                  <Card
                    key={q.quizCode}
                    quiz={q}
                    subtopic={quizSubtopicMap[q.quizCode]}
                    onViewDetails={(code, quizData) => navigate(`${basePath}/quiz/${code}`, { state: { quiz: quizData } })}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuizIndex;
