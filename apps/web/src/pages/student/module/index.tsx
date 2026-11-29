import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowUpRight, BookOpen, CheckCircle2, ClipboardCheck, GraduationCap, LineChart, ListChecks, Target, Trophy, XCircle } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@bluethub/ui-kit";
import { isStudentRoleData, useAuthContext } from "@/contexts/auth-context";
import { performanceService, type StudentNavbarDto, type StudentPerformanceDetailDto } from "@/services/performance";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/utils/motion";
import { EmptyState, PageHeader, Panel, PanelError, SkeletonRows, scoreTone } from "../component/ui/primitives";
import { useLoad } from "../component/ui/use-load";
import { subjectHue } from "../component/ui/subject-visual";
import { useStudentIdentity } from "../component/shell/use-student-identity";

const fetchNavbar = async () => ((await performanceService.getNavbar()).data?.data as StudentNavbarDto | undefined) ?? null;
const fetchDashboard = async () => {
  const data = (await performanceService.getDashboard()).data?.data;
  return Array.isArray(data) ? (data as StudentPerformanceDetailDto[]) : null;
};

const ALL = "__all__";

const StudentMyClassroom = () => {
  const { user } = useAuthContext();
  const me = useStudentIdentity();
  const stats = useLoad(fetchNavbar);
  const dash = useLoad(fetchDashboard);
  const [subject, setSubject] = useState(ALL);

  const attempts = useMemo(() => {
    const mine = dash.data?.find((d) => d.studentId === user?.id) ?? dash.data?.[0];
    return mine?.recentAttempts ?? [];
  }, [dash.data, user?.id]);

  // Only offer subjects that actually appear in the attempts list.
  const attemptSubjects = useMemo(() => Array.from(new Set(attempts.map((a) => a.subjectName).filter(Boolean))).sort(), [attempts]);
  const visibleAttempts = subject === ALL ? attempts : attempts.filter((a) => a.subjectName === subject);

  const hasClassroom = !!(user?.roleData && isStudentRoleData(user.roleData) && user.roleData.classroom);
  if (!hasClassroom) {
    return (
      <div>
        <PageHeader eyebrow="My classroom" title="My classroom" />
        <div className="st-card">
          <EmptyState icon={GraduationCap} title="No classroom assigned yet" hint="Ask your school administrator to add you to a class." />
        </div>
      </div>
    );
  }

  const s = stats.data;
  const tiles = [
    { label: "Average score", value: s ? `${s.averageScorePercent.toFixed(0)}%` : "—", icon: Target, tint: "bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]", tone: s ? scoreTone(s.averageScorePercent).text : "" },
    { label: "Pass rate", value: s ? `${s.passRate.toFixed(0)}%` : "—", icon: Trophy, tint: "bg-amber-50 text-amber-600", tone: "" },
    { label: "Attempts completed", value: s ? `${s.completedAttempts}/${s.totalAttempts}` : "—", icon: ClipboardCheck, tint: "bg-emerald-50 text-emerald-600", tone: "" },
    { label: "Quizzes pending", value: s ? `${s.pendingQuizzes}` : "—", icon: ListChecks, tint: "bg-violet-50 text-violet-600", tone: "" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="My classroom" title={me.className ?? "My classroom"} description="Your class, your subjects, and how you're doing across all of them." />

      {/* Identity + subjects */}
      <section className="st-card flex flex-col gap-5 p-5 lg:flex-row lg:items-center">
        <div className="flex items-center gap-3.5">
          <Avatar className="size-14 ring-4 ring-[var(--st-brand-soft)]">
            {me.profileImage && <AvatarImage src={me.profileImage} alt="" className="object-cover" />}
            <AvatarFallback className="bg-[#4F61E8] text-base font-semibold text-white">{me.initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold capitalize text-[var(--st-text)]">{me.fullName}</p>
            <p className="text-sm text-[var(--st-subtle)]">
              {me.className ?? "Your class"} · {me.subjects.length} subject{me.subjects.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>
        {me.subjects.length > 0 && (
          <div className="flex flex-wrap gap-1.5 lg:ml-auto lg:max-w-[60%] lg:justify-end">
            {me.subjects.map((sub) => (
              <Link
                key={sub.subjectId}
                to={`/student/my-course/${sub.subjectId}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--st-sunken)] px-2.5 text-xs font-medium text-[var(--st-muted)] ring-1 ring-[var(--st-line)] transition-colors hover:text-[var(--st-brand-fg)] hover:ring-[#4F61E8]/40"
              >
                <span className={cn("size-2 rounded-full bg-gradient-to-br", subjectHue(sub.subjectId))} />
                {sub.subjectName}
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Overall stats */}
      <section>
        <div className="mb-3 flex items-baseline justify-between px-1">
          <h2 className="text-[15px] font-semibold text-[var(--st-text)]">Overall performance</h2>
          <span className="text-xs text-[var(--st-subtle)]">Across all subjects</span>
        </div>
        {stats.error ? (
          <div className="st-card p-5">
            <PanelError message="We couldn't load your performance summary." onRetry={stats.reload} />
          </div>
        ) : (
          <motion.div variants={stagger(0.05)} initial="hidden" animate="show" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tiles.map((t) => (
              <motion.div key={t.label} variants={fadeUp} className="st-card p-4">
                <span className={cn("flex size-9 items-center justify-center rounded-xl", t.tint)}>
                  <t.icon className="size-[18px]" />
                </span>
                {stats.loading ? (
                  <span className="st-skeleton mt-3 block h-7 w-14" />
                ) : (
                  <span className={cn("st-num mt-3 block text-2xl font-semibold text-[var(--st-text)]", t.tone)}>{t.value}</span>
                )}
                <span className="mt-0.5 block text-xs text-[var(--st-muted)]">{t.label}</span>
              </motion.div>
            ))}
          </motion.div>
        )}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Panel title="Recent quiz attempts" description="Your latest results, newest first." className="lg:col-span-2" action={{ label: "All grades", to: "/student/Grades-Progress" }}>
          {dash.loading ? (
            <SkeletonRows rows={4} />
          ) : dash.error ? (
            <PanelError message="We couldn't load your recent attempts." onRetry={dash.reload} />
          ) : attempts.length === 0 ? (
            <EmptyState icon={ListChecks} title="No attempts yet" hint="Take a lesson quiz and your results will show up here." />
          ) : (
            <>
              {attemptSubjects.length > 1 && (
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {[ALL, ...attemptSubjects].map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setSubject(name)}
                      aria-pressed={subject === name}
                      className={cn(
                        "h-8 rounded-lg px-3 text-xs font-semibold transition-colors",
                        subject === name ? "bg-[#4F61E8] text-white" : "bg-[var(--st-sunken)] text-[var(--st-muted)] hover:text-[var(--st-text)]"
                      )}
                    >
                      {name === ALL ? "All subjects" : name}
                    </button>
                  ))}
                </div>
              )}
              <ul className="divide-y divide-[var(--st-line)]">
                {visibleAttempts.slice(0, 6).map((a, i) => (
                  <li key={a.attemptId ?? i} className="flex items-center gap-3 py-3">
                    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", a.isPassed ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-500")}>
                      {a.isPassed ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium text-[var(--st-text)]">{a.lessonTitle || `Quiz ${i + 1}`}</p>
                      <p className="truncate text-xs text-[var(--st-subtle)]">
                        {a.subjectName} · attempt {a.attemptNumber}
                        {a.submittedAt && ` · ${new Date(a.submittedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`}
                      </p>
                    </div>
                    <span className={cn("st-num shrink-0 text-sm font-semibold", scoreTone(a.finalScorePercent ?? 0).text)}>{a.finalScorePercent?.toFixed(0) ?? "—"}%</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>

        <section className="space-y-3">
          <h2 className="px-1 text-[15px] font-semibold text-[var(--st-text)]">Jump to</h2>
          {[
            { to: "/student/my-course", label: "My courses", hint: "Topics, materials and quizzes per subject", icon: BookOpen },
            { to: "/student/assessment", label: "Assessments", hint: "Start or review assigned assessments", icon: ClipboardCheck },
            { to: "/student/Grades-Progress", label: "Grades & progress", hint: "Your full performance history", icon: LineChart },
          ].map((l) => (
            <Link key={l.to} to={l.to} className="st-card st-card-interactive group flex items-center gap-3 p-4">
              <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]">
                <l.icon className="size-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-[var(--st-text)]">{l.label}</span>
                <span className="block truncate text-xs text-[var(--st-subtle)]">{l.hint}</span>
              </span>
              <ArrowUpRight className="size-4 text-[var(--st-faint)] group-hover:text-[var(--st-brand-fg)]" />
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
};

export default StudentMyClassroom;
