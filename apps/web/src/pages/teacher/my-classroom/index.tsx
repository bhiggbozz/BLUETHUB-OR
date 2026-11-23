import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { LayoutGroup, motion } from "framer-motion";
import toast from "react-hot-toast";
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileQuestion,
  GraduationCap,
  History,
  KeyRound,
  ListPlus,
  Loader2,
  Search,
  Send,
  Target,
  Users,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@bluethub/ui-kit";
import { useAuthContext, isTeacherRoleData } from "@/contexts/auth-context";
import moduleService, { type ModuleStudent } from "@/services/module";
import { performanceService, type PerformanceClassroomDto } from "@/services/performance";
import quizService from "@/services/quiz";
import { adminService, type ResetStudentPasswordData } from "@/services/admin";
import ResetPasswordDialog from "@/component/reset-password-dialog";
import { TeacherMobileHeader } from "@/layouts/teacher/shell/top-bar";
import { ROLE_LABELS } from "@/layouts/teacher/shell/nav-items";
import { useCountUp } from "@/hooks/useCountUp";
import { cn } from "@/lib/utils";
import { fadeUp, springy, stagger } from "@/utils/motion";

interface SubjectInfo {
  subjectId: string;
  subjectName: string;
  subjectCategory: string;
}

interface ClassroomInfo {
  classroomId: string;
  className: string;
  subjects: SubjectInfo[];
}

interface QuizAttempt {
  attemptId?: string;
  lessonTitle?: string;
  attemptNumber?: number;
  submittedAt?: string | null;
  finalScorePercent?: number | null;
  isPassed?: boolean | null;
}

/** Sentinel for the "All subjects" pill (empty string means "not chosen yet"). */
const ALL_SUBJECTS = "*";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- backend returns PascalCase or camelCase
const normalizeStudent = (s: any): ModuleStudent => ({
  id: String(s?.id ?? s?.Id ?? ""),
  firstName: String(s?.firstName ?? s?.FirstName ?? ""),
  lastName: String(s?.lastName ?? s?.LastName ?? ""),
  userName: String(s?.userName ?? s?.UserName ?? ""),
  emailAddress: String(s?.emailAddress ?? s?.EmailAddress ?? ""),
  className: (() => {
    const c = s?.roleData?.classroom ?? s?.roleData?.Classroom ?? s?.roleData?.classrooms?.[0] ?? s?.roleData?.Classrooms?.[0] ?? null;
    return String(c?.className ?? c?.ClassName ?? c?.name ?? c?.Name ?? "");
  })(),
  subjectNames: (() => {
    const raw = s?.roleData?.majorSubjects ?? s?.roleData?.MinorSubjects ?? s?.roleData?.subjects ?? [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (Array.isArray(raw) ? raw : []).map((sub: any) => sub.subjectName ?? sub.SubjectName ?? "").filter(Boolean).join(", ");
  })(),
  isActive: Boolean(s?.isActive ?? s?.IsActive ?? false),
});

const takesSubject = (student: ModuleStudent, subjectName: string) =>
  student.subjectNames.toLowerCase().includes(subjectName.toLowerCase());

const initialsOf = (s: ModuleStudent) => `${s.firstName[0] ?? ""}${s.lastName[0] ?? ""}`.toUpperCase() || "?";

// ── Small pieces ─────────────────────────────────────────────────────────────

function StatTile({ label, value, icon: Icon, percent, loading }: { label: string; value: number | null; icon: LucideIcon; percent?: boolean; loading: boolean }) {
  const animated = useCountUp(value ?? 0);
  return (
    <motion.div variants={fadeUp} className="tc-card flex items-center gap-3 p-3.5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]">
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="tc-eyebrow truncate">{label}</p>
        {loading ? (
          <div className="tc-skeleton mt-1 h-5 w-12" />
        ) : (
          <p className="tc-num text-xl font-semibold leading-tight text-[var(--tc-ink)]">
            {value == null ? "—" : percent ? `${animated.toFixed(0)}%` : Math.round(animated).toLocaleString()}
          </p>
        )}
      </div>
    </motion.div>
  );
}

function ShortcutLink({ to, icon: Icon, label }: { to: string; icon: LucideIcon; label: string }) {
  return (
    <Link
      to={to}
      className="group inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--tc-line)] bg-white px-3 text-[12.5px] font-semibold text-[var(--tc-ink)] outline-none transition-colors hover:border-[var(--tc-brand)]/30 hover:text-[var(--tc-brand)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
    >
      <Icon className="size-4 text-[var(--tc-brand)]" />
      {label}
      <ArrowUpRight className="size-3.5 text-[var(--tc-subtle)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </Link>
  );
}

const rowAction =
  "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[12px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-60";

// ── Page ─────────────────────────────────────────────────────────────────────

const MyClassroomPage = () => {
  const { user } = useAuthContext();
  const { openMobileNav } = useOutletContext<{ openMobileNav?: () => void }>() ?? {};

  const [students, setStudents] = useState<ModuleStudent[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [studentsError, setStudentsError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");

  const [selectedClassroomId, setSelectedClassroomId] = useState("");
  const [selectedSubjectName, setSelectedSubjectName] = useState("");

  const [classroomPerformance, setClassroomPerformance] = useState<PerformanceClassroomDto | null>(null);
  const [loadingPerformance, setLoadingPerformance] = useState(false);

  const [historyStudent, setHistoryStudent] = useState<ModuleStudent | null>(null);
  const [quizHistory, setQuizHistory] = useState<QuizAttempt[]>([]);
  const [loadingQuizHistory, setLoadingQuizHistory] = useState(false);

  const [confirmReset, setConfirmReset] = useState<ModuleStudent | null>(null);
  const [resettingPasswordId, setResettingPasswordId] = useState<string | null>(null);
  const [resetPasswordResult, setResetPasswordResult] = useState<ResetStudentPasswordData | null>(null);
  // SubjectTeachers don't get this — the endpoint 403s for them (a ClassTeacher
  // is further restricted server-side to students in their own classroom).
  const canResetPassword = user?.roleName === "ClassTeacher" || user?.roleName === "HeadTeacher";

  const roleData = user?.roleData;
  const classrooms = useMemo<ClassroomInfo[]>(
    () =>
      roleData && isTeacherRoleData(roleData)
        ? roleData.classrooms.map((c) => ({
            classroomId: c.classroomId,
            className: c.className,
            // A HeadTeacher oversees the whole school rather than specific
            // subjects, so their classroom entries can come back with no
            // `subjects` array at all — the type says it's always present, but
            // that's only true for ClassTeacher/SubjectTeacher role data.
            subjects: (c.subjects ?? []).map((s) => ({
              subjectId: s.subjectId,
              subjectName: s.subjectName,
              subjectCategory: s.subjectCategory,
            })),
          }))
        : [],
    [roleData],
  );

  const selectedClassroom = classrooms.find((c) => c.classroomId === selectedClassroomId);
  const subjects = useMemo(() => selectedClassroom?.subjects ?? [], [selectedClassroom]);
  const selectedSubject = subjects.find((s) => s.subjectName === selectedSubjectName);

  useEffect(() => {
    if (classrooms.length > 0 && !selectedClassroomId) setSelectedClassroomId(classrooms[0].classroomId);
  }, [classrooms, selectedClassroomId]);

  useEffect(() => {
    if (subjects.length > 0 && !selectedSubjectName) setSelectedSubjectName(subjects[0].subjectName);
  }, [subjects, selectedSubjectName]);

  useEffect(() => {
    const load = async () => {
      setLoadingStudents(true);
      setStudentsError(false);
      try {
        const res = await moduleService.getTeacherStudents();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const payload = (res.data as any)?.data ?? (res.data as any)?.Data ?? [];
        setStudents((Array.isArray(payload) ? payload : []).map(normalizeStudent).filter((s: ModuleStudent) => !!s.id));
      } catch {
        setStudentsError(true);
      } finally {
        setLoadingStudents(false);
      }
    };
    load();
  }, [reloadKey]);

  useEffect(() => {
    if (!selectedClassroomId) return;
    const load = async () => {
      setLoadingPerformance(true);
      try {
        const res = await performanceService.getClassroomPerformance(selectedClassroomId);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const data = (res.data as any)?.data ?? [];
        const list: PerformanceClassroomDto[] = Array.isArray(data) ? data : [];
        setClassroomPerformance(list.find((p) => p.classroomId === selectedClassroomId) ?? null);
      } catch {
        setClassroomPerformance(null);
      } finally {
        setLoadingPerformance(false);
      }
    };
    load();
  }, [selectedClassroomId]);

  // Students in the selected classroom (before subject/search filters).
  const classStudents = useMemo(
    () => (selectedClassroom ? students.filter((s) => s.className === selectedClassroom.className) : students),
    [students, selectedClassroom],
  );

  const subjectCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const sub of subjects) map.set(sub.subjectName, classStudents.filter((s) => takesSubject(s, sub.subjectName)).length);
    return map;
  }, [subjects, classStudents]);

  const filteredStudents = useMemo(() => {
    let list = classStudents;
    if (selectedSubjectName && selectedSubjectName !== ALL_SUBJECTS) {
      list = list.filter((s) => takesSubject(s, selectedSubjectName));
    }
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((s) => [s.firstName, s.lastName, s.userName, s.emailAddress].join(" ").toLowerCase().includes(q));
    }
    return list;
  }, [classStudents, selectedSubjectName, search]);

  const handleViewQuizHistory = async (student: ModuleStudent) => {
    setHistoryStudent(student);
    setQuizHistory([]);
    setLoadingQuizHistory(true);
    try {
      const res = await quizService.getStudentQuizHistory(student.id);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = (res.data as any)?.data ?? [];
      setQuizHistory(Array.isArray(data) ? data : []);
    } catch {
      setQuizHistory([]);
      toast.error("Couldn't load quiz history");
    } finally {
      setLoadingQuizHistory(false);
    }
  };

  const handleResetPassword = async (student: ModuleStudent) => {
    setConfirmReset(null);
    setResettingPasswordId(student.id);
    try {
      const { data } = await adminService.resetStudentPassword(student.id);
      if (data.status === "failed") {
        toast.error(data.responseMessage || "Failed to generate a temporary password");
        return;
      }
      setResetPasswordResult(data.data);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { responseMessage?: string } }; message?: string };
      toast.error(err?.response?.data?.responseMessage ?? err?.message ?? "Failed to generate a temporary password");
    } finally {
      setResettingPasswordId(null);
    }
  };

  const accessLabel = user?.roleName === "SubjectTeacher" ? "Subject access" : "Full classroom access";
  const roleLabel = (user?.roleName && ROLE_LABELS[user.roleName]) || "Teacher";

  // ── No classroom ───────────────────────────────────────────────────────────
  if (classrooms.length === 0) {
    return (
      <div className="space-y-3 pb-6">
        <TeacherMobileHeader title="My Classroom" onOpenNav={openMobileNav} />
        <div className="tc-card flex flex-col items-center px-6 py-16 text-center">
          <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]">
            <GraduationCap className="size-7" />
          </span>
          <h1 className="tc-display text-lg font-semibold text-[var(--tc-ink)]">No classroom assigned yet</h1>
          <p className="mt-1 max-w-sm text-[13px] text-[var(--tc-muted)]">
            Once your school administrator assigns you to a classroom, your students and their results appear here.
          </p>
        </div>
      </div>
    );
  }

  const perf = classroomPerformance;

  return (
    <div className="space-y-3 pb-6 sm:space-y-4">
      <TeacherMobileHeader title="My Classroom" onOpenNav={openMobileNav} />

      {/* ── Classroom header ─────────────────────────────────────────────── */}
      <section className="tc-hero relative overflow-hidden rounded-[var(--tc-radius)] p-4 text-white sm:p-5">
        <div aria-hidden className="tc-hero-grid pointer-events-none absolute inset-0" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">
              {roleLabel} · {accessLabel}
            </p>
            <h1 className="tc-display mt-1 truncate text-2xl font-semibold sm:text-[26px]">{selectedClassroom?.className ?? "My Classroom"}</h1>
            <p className="mt-0.5 text-[13px] text-white/70">
              {classStudents.length} student{classStudents.length === 1 ? "" : "s"} · {subjects.length} subject
              {subjects.length === 1 ? "" : "s"}
            </p>
          </div>

          {classrooms.length > 1 && (
            <LayoutGroup id="tc-classroom-tabs">
              <div role="tablist" aria-label="Classrooms" className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-white/10 p-1">
                {classrooms.map((c) => {
                  const active = c.classroomId === selectedClassroomId;
                  return (
                    <button
                      key={c.classroomId}
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setSelectedClassroomId(c.classroomId);
                        setSelectedSubjectName("");
                      }}
                      className={cn(
                        "relative shrink-0 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/70",
                        active ? "text-[var(--tc-brand)]" : "text-white/75 hover:text-white",
                      )}
                    >
                      {active && <motion.span layoutId="tc-classroom-pill" transition={springy} className="absolute inset-0 rounded-lg bg-white" />}
                      <span className="relative">{c.className}</span>
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          )}
        </div>
      </section>

      {/* ── Performance ──────────────────────────────────────────────────── */}
      <motion.div key={selectedClassroomId} variants={stagger(0.05)} initial="hidden" animate="show" className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <StatTile label="Students" value={classStudents.length} icon={Users} loading={loadingStudents} />
        <StatTile label="Average score" value={perf ? perf.averageScorePercent : null} icon={BarChart3} percent loading={loadingPerformance} />
        <StatTile label="Pass rate" value={perf ? perf.passRate : null} icon={Target} percent loading={loadingPerformance} />
        <StatTile label="Quiz attempts" value={perf ? perf.totalAttempts : null} icon={Clock} loading={loadingPerformance} />
      </motion.div>
      {!loadingPerformance && !perf && (
        <p className="px-1 text-[12px] text-[var(--tc-subtle)]">No quiz results for this classroom yet — scores appear once students attempt a quiz.</p>
      )}

      {/* ── Subjects + shortcuts ─────────────────────────────────────────── */}
      {subjects.length > 0 && (
        <section className="tc-card space-y-3 p-3.5 sm:p-4" aria-label="Subjects">
          <div className="flex items-center gap-2">
            <BookOpen className="size-4 text-[var(--tc-brand)]" />
            <h2 className="tc-display text-[14px] font-semibold text-[var(--tc-ink)]">Subjects</h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[{ subjectName: ALL_SUBJECTS, subjectId: "all" }, ...subjects].map((sub) => {
              const active = selectedSubjectName === sub.subjectName;
              const isAll = sub.subjectName === ALL_SUBJECTS;
              const count = isAll ? classStudents.length : (subjectCounts.get(sub.subjectName) ?? 0);
              return (
                <button
                  key={sub.subjectId}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedSubjectName(sub.subjectName)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                    active
                      ? "border-[var(--tc-brand)] bg-[var(--tc-brand)] text-white"
                      : "border-[var(--tc-line)] bg-white text-[var(--tc-muted)] hover:border-[var(--tc-brand)]/30 hover:text-[var(--tc-brand)]",
                  )}
                >
                  {isAll ? "All subjects" : sub.subjectName}
                  <span className={cn("tc-num rounded-full px-1.5 text-[11px]", active ? "bg-white/20" : "bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]")}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedSubject && selectedClassroom && (
            <motion.div
              key={selectedSubject.subjectId}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-wrap items-center gap-2 border-t border-[var(--tc-line)] pt-3"
            >
              <span className="mr-1 text-[12px] text-[var(--tc-subtle)]">{selectedSubject.subjectName}:</span>
              <ShortcutLink
                to={`/teacher/assessment/generate-quiz?classroomId=${selectedClassroom.classroomId}&subjectId=${selectedSubject.subjectId}`}
                icon={ListPlus}
                label="Create quiz"
              />
              <ShortcutLink to="/teacher/module/quiz" icon={FileQuestion} label="Quiz performance" />
              <ShortcutLink to="/teacher/assessment/manage" icon={ClipboardCheck} label="Manage assessments" />
              <ShortcutLink to="/teacher/assessment/view-questions" icon={BookOpen} label="Question bank" />
            </motion.div>
          )}
        </section>
      )}

      {/* ── Students ─────────────────────────────────────────────────────── */}
      <section className="tc-card overflow-hidden" aria-labelledby="tc-students">
        <div className="flex flex-col gap-3 border-b border-[var(--tc-line)] p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div>
            <h2 id="tc-students" className="tc-display text-[15px] font-semibold text-[var(--tc-ink)]">
              Students
            </h2>
            <p className="text-[12px] text-[var(--tc-subtle)]" aria-live="polite">
              {loadingStudents
                ? "Loading…"
                : `Showing ${filteredStudents.length} of ${classStudents.length}${
                    selectedSubject ? ` · ${selectedSubject.subjectName}` : ""
                  }`}
            </p>
          </div>
          <label className="flex h-10 w-full items-center gap-2 rounded-xl border border-[var(--tc-line)] bg-[var(--tc-sunken)] px-3 transition-colors focus-within:border-[var(--tc-brand)]/40 focus-within:bg-white sm:w-72">
            <Search className="size-4 shrink-0 text-[var(--tc-subtle)]" />
            <span className="sr-only">Search students</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, username or email"
              className="w-full bg-transparent text-[13px] text-[var(--tc-ink)] outline-none placeholder:text-[var(--tc-subtle)]"
            />
            {search && (
              <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className="rounded-md p-0.5 text-[var(--tc-subtle)] hover:text-[var(--tc-ink)]">
                <X className="size-3.5" />
              </button>
            )}
          </label>
        </div>

        {loadingStudents ? (
          <ul className="divide-y divide-[var(--tc-line)]">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="flex items-center gap-3 px-4 py-3.5">
                <div className="tc-skeleton size-9 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <div className="tc-skeleton h-3 w-40" />
                  <div className="tc-skeleton h-2.5 w-28" />
                </div>
                <div className="tc-skeleton hidden h-8 w-40 rounded-lg md:block" />
              </li>
            ))}
          </ul>
        ) : studentsError ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <p className="text-sm font-semibold text-[var(--tc-ink)]">Couldn't load your students</p>
            <p className="mt-1 text-[12.5px] text-[var(--tc-muted)]">Check your connection and try again.</p>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="mt-3 inline-flex h-9 items-center rounded-xl bg-[var(--tc-brand)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--tc-brand-hover)]"
            >
              Retry
            </button>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]">
              <Users className="size-6" />
            </span>
            {search ? (
              <>
                <p className="text-sm font-semibold text-[var(--tc-ink)]">No students match “{search}”</p>
                <button type="button" onClick={() => setSearch("")} className="mt-2 text-[13px] font-semibold text-[var(--tc-brand)] hover:underline">
                  Clear search
                </button>
              </>
            ) : selectedSubject ? (
              <>
                <p className="text-sm font-semibold text-[var(--tc-ink)]">No students take {selectedSubject.subjectName} in this class</p>
                <button
                  type="button"
                  onClick={() => setSelectedSubjectName(ALL_SUBJECTS)}
                  className="mt-2 text-[13px] font-semibold text-[var(--tc-brand)] hover:underline"
                >
                  Show all subjects
                </button>
              </>
            ) : (
              <p className="text-sm font-semibold text-[var(--tc-ink)]">No students in this classroom yet</p>
            )}
          </div>
        ) : (
          <>
            <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.6fr)_auto] gap-3 border-b border-[var(--tc-line)] bg-[var(--tc-sunken)] px-4 py-2.5 md:grid">
              <span className="tc-eyebrow">Student</span>
              <span className="tc-eyebrow">Email</span>
              <span className="tc-eyebrow text-right">Actions</span>
            </div>
            <motion.ul variants={stagger(0.02)} initial="hidden" animate="show" className="divide-y divide-[var(--tc-line)]">
              {filteredStudents.map((student) => (
                <motion.li
                  key={student.id}
                  variants={fadeUp}
                  className="grid grid-cols-1 items-center gap-2.5 px-4 py-3 transition-colors hover:bg-[var(--tc-brand-softer)] md:grid-cols-[minmax(0,2fr)_minmax(0,1.6fr)_auto] md:gap-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--tc-brand)] text-[11px] font-bold text-white">
                      {initialsOf(student)}
                      <span
                        title={student.isActive ? "Active account" : "Inactive account"}
                        className={cn(
                          "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-white",
                          student.isActive ? "bg-emerald-500" : "bg-slate-300",
                        )}
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold text-[var(--tc-ink)]">
                        {student.firstName} {student.lastName}
                      </p>
                      <p className="truncate text-[12px] text-[var(--tc-subtle)]">
                        @{student.userName}
                        <span className="md:hidden">{student.emailAddress ? ` · ${student.emailAddress}` : ""}</span>
                      </p>
                    </div>
                  </div>
                  <p className="hidden truncate text-[13px] text-[var(--tc-muted)] md:block">{student.emailAddress || "—"}</p>
                  <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
                    <button
                      type="button"
                      onClick={() => handleViewQuizHistory(student)}
                      className={cn(rowAction, "bg-[var(--tc-brand-soft)] text-[var(--tc-brand)] hover:bg-[var(--tc-brand)] hover:text-white")}
                    >
                      <History className="size-3.5" />
                      Quiz history
                    </button>
                    <Link
                      to="/teacher/assessment/assign-student"
                      className={cn(rowAction, "border border-[var(--tc-line)] bg-white text-[var(--tc-muted)] hover:border-[var(--tc-brand)]/30 hover:text-[var(--tc-brand)]")}
                    >
                      <Send className="size-3.5" />
                      Assign
                    </Link>
                    {canResetPassword && (
                      <button
                        type="button"
                        onClick={() => setConfirmReset(student)}
                        disabled={resettingPasswordId === student.id}
                        className={cn(rowAction, "border border-[var(--tc-line)] bg-white text-[var(--tc-muted)] hover:border-amber-300 hover:text-amber-700")}
                      >
                        {resettingPasswordId === student.id ? <Loader2 className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />}
                        Reset password
                      </button>
                    )}
                  </div>
                </motion.li>
              ))}
            </motion.ul>
          </>
        )}
      </section>

      {/* ── Quiz history ─────────────────────────────────────────────────── */}
      <QuizHistoryDialog
        student={historyStudent}
        attempts={quizHistory}
        loading={loadingQuizHistory}
        onClose={() => setHistoryStudent(null)}
      />

      {/* ── Reset password confirmation ──────────────────────────────────── */}
      <AlertDialog open={!!confirmReset} onOpenChange={(open) => !open && setConfirmReset(null)}>
        <AlertDialogContent className="max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <KeyRound className="size-5" />
            </div>
            <AlertDialogTitle>
              Reset {confirmReset?.firstName} {confirmReset?.lastName}'s password?
            </AlertDialogTitle>
            <AlertDialogDescription>
              A new temporary password will be generated and shown once so you can share it with the student. They'll need it to sign in.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmReset && handleResetPassword(confirmReset)}>Generate password</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ResetPasswordDialog data={resetPasswordResult} onClose={() => setResetPasswordResult(null)} />
    </div>
  );
};

function QuizHistoryDialog({
  student,
  attempts,
  loading,
  onClose,
}: {
  student: ModuleStudent | null;
  attempts: QuizAttempt[];
  loading: boolean;
  onClose: () => void;
}) {
  const scored = attempts.filter((a) => typeof a.finalScorePercent === "number");
  const average = scored.length ? scored.reduce((s, a) => s + (a.finalScorePercent ?? 0), 0) / scored.length : null;
  const passed = attempts.filter((a) => a.isPassed === true).length;

  return (
    <Dialog open={!!student} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg gap-0 overflow-hidden rounded-2xl p-0" showCloseButton={false}>
        <div className="tc-hero relative px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-bold">
              {student ? initialsOf(student) : ""}
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate text-[15px] font-semibold text-white">
                {student?.firstName} {student?.lastName}
              </DialogTitle>
              <DialogDescription className="truncate text-xs text-white/65">Quiz history · {student?.className || "—"}</DialogDescription>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="flex size-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/15">
              <X className="size-4" />
            </button>
          </div>
          {!loading && attempts.length > 0 && (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                { label: "Attempts", value: String(attempts.length) },
                { label: "Average", value: average == null ? "—" : `${average.toFixed(0)}%` },
                { label: "Passed", value: `${passed}/${attempts.length}` },
              ].map((s) => (
                <div key={s.label} className="rounded-xl bg-white/10 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-white/55">{s.label}</p>
                  <p className="tc-num text-base font-semibold">{s.value}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-4">
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="tc-skeleton h-14 rounded-xl" />
              ))}
            </div>
          ) : attempts.length === 0 ? (
            <div className="py-10 text-center">
              <FileQuestion className="mx-auto mb-3 size-9 text-[var(--tc-line-strong)]" />
              <p className="text-sm text-[var(--tc-muted)]">No quiz attempts yet.</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {attempts.map((q, i) => {
                const score = q.finalScorePercent;
                return (
                  <li key={q.attemptId ?? i} className="flex items-center gap-3 rounded-xl border border-[var(--tc-line)] bg-[var(--tc-sunken)] p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-[var(--tc-ink)]">{q.lessonTitle ?? `Quiz #${i + 1}`}</p>
                      <p className="text-[11.5px] text-[var(--tc-subtle)]">
                        Attempt {q.attemptNumber ?? i + 1} · {q.submittedAt ? new Date(q.submittedAt).toLocaleDateString() : "In progress"}
                      </p>
                    </div>
                    <span className={cn("tc-num text-sm font-bold", typeof score === "number" && score >= 50 ? "text-emerald-600" : "text-rose-500")}>
                      {typeof score === "number" ? `${score.toFixed(0)}%` : "—"}
                    </span>
                    {q.isPassed === true && <CheckCircle2 className="size-4 text-emerald-500" aria-label="Passed" />}
                    {q.isPassed === false && <XCircle className="size-4 text-rose-500" aria-label="Not passed" />}
                    {q.isPassed == null && (
                      <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">Pending</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default MyClassroomPage;
