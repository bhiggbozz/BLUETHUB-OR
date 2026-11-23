import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CirclePlay,
  ClipboardList,
  GraduationCap,
  LibraryBig,
  RefreshCw,
  Trophy,
  Upload,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ClassTeacherNavbarDto, SubjectTeacherNavbarDto } from "@/services/performance";
import { useCountUp } from "@/hooks/useCountUp";
import { PALETTE_SHORTCUT } from "@/hooks/useCommandPaletteHotkey";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/utils/motion";

export type TeacherNavbarDto = SubjectTeacherNavbarDto | ClassTeacherNavbarDto;

interface Kpi {
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
  /** Rendered as a percentage with a meter. */
  percent?: boolean;
}

function scoreTone(v: number) {
  if (v >= 70) return { bar: "bg-emerald-500", text: "text-emerald-600" };
  if (v >= 50) return { bar: "bg-[var(--tc-accent)]", text: "text-amber-600" };
  return { bar: "bg-rose-500", text: "text-rose-600" };
}

function KpiCard({ kpi }: { kpi: Kpi }) {
  const animated = useCountUp(kpi.value);
  const Icon = kpi.icon;
  const tone = kpi.percent ? scoreTone(kpi.value) : null;
  const display = kpi.percent ? `${animated.toFixed(1)}%` : Math.round(animated).toLocaleString();

  return (
    <motion.div variants={fadeUp} className="tc-card group relative overflow-hidden p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="flex size-9 items-center justify-center rounded-xl bg-[var(--tc-brand-soft)] text-[var(--tc-brand)] transition-transform duration-300 group-hover:scale-105">
          <Icon className="size-[18px]" />
        </span>
        {tone && kpi.value > 0 && (
          <span className={cn("text-[11px] font-semibold", tone.text)}>
            {kpi.value >= 70 ? "Strong" : kpi.value >= 50 ? "Fair" : "Needs focus"}
          </span>
        )}
      </div>
      <p className="tc-num mt-3 text-[26px] font-semibold leading-none text-[var(--tc-ink)]">{display}</p>
      <p className="mt-1.5 text-[12.5px] font-medium text-[var(--tc-ink)]/80">{kpi.label}</p>
      <p className="text-[11.5px] text-[var(--tc-subtle)]">{kpi.hint}</p>
      {tone && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--tc-brand-soft)]" role="presentation">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(100, Math.max(0, kpi.value))}%` }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            className={cn("h-full rounded-full", tone.bar)}
          />
        </div>
      )}
    </motion.div>
  );
}

function KpiSkeleton() {
  return (
    <div className="tc-card p-4">
      <div className="tc-skeleton size-9 rounded-xl" />
      <div className="tc-skeleton mt-3 h-6 w-16" />
      <div className="tc-skeleton mt-2 h-3 w-24" />
      <div className="tc-skeleton mt-1.5 h-3 w-20" />
    </div>
  );
}

interface KpiGridProps {
  stats: TeacherNavbarDto | null;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  roleName?: string;
}

/** Headline numbers for the teacher's classes. Action counts live in the focus panel. */
export function KpiGrid({ stats, loading, error, onRetry, roleName }: KpiGridProps) {
  const showSubjects = roleName === "SubjectTeacher";
  const cols = showSubjects ? "lg:grid-cols-5" : "lg:grid-cols-4";

  if (loading) {
    return (
      <div className={cn("grid grid-cols-2 gap-2.5 sm:gap-3", showSubjects ? "sm:grid-cols-3" : "sm:grid-cols-4", cols)}>
        {Array.from({ length: showSubjects ? 5 : 4 }, (_, i) => (
          <KpiSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="tc-card flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--tc-ink)]">Couldn't load your class numbers</p>
          <p className="text-[12.5px] text-[var(--tc-muted)]">Check your connection, then try again.</p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--tc-line-strong)] bg-white px-3 text-[13px] font-semibold text-[var(--tc-brand)] outline-none hover:bg-[var(--tc-brand-softer)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
          <RefreshCw className="size-4" /> Retry
        </button>
      </div>
    );
  }

  const kpis: Kpi[] = [
    { label: "Students", value: stats.totalStudents ?? 0, hint: "Across all your classes", icon: Users },
    { label: "Classes", value: stats.classCount ?? 0, hint: "Assigned to you", icon: GraduationCap },
    ...(showSubjects
      ? [{ label: "Subjects", value: (stats as SubjectTeacherNavbarDto).subjectCount ?? 0, hint: "Currently teaching", icon: LibraryBig }]
      : []),
    { label: "Average score", value: stats.overallAverageScore ?? 0, hint: "Class average", icon: BarChart3, percent: true },
    { label: "Pass rate", value: stats.overallPassRate ?? 0, hint: "Students passing", icon: Trophy, percent: true },
  ];

  return (
    <motion.div
      variants={stagger(0.05)}
      initial="hidden"
      animate="show"
      className={cn("grid grid-cols-2 gap-2.5 sm:gap-3", showSubjects ? "sm:grid-cols-3" : "sm:grid-cols-4", cols)}
    >
      {kpis.map((k) => (
        <KpiCard key={k.label} kpi={k} />
      ))}
    </motion.div>
  );
}

const quickActions: { label: string; description: string; icon: LucideIcon; path: string }[] = [
  { label: "Submit lesson", description: "Send to admin for review", icon: Upload, path: "/teacher/submit-lesson" },
  { label: "Start class", description: "Record on the whiteboard", icon: CirclePlay, path: "/teacher/start-class" },
  { label: "New assessment", description: "Create & assign to class", icon: ClipboardList, path: "/teacher/assessment" },
  { label: "Question bank", description: "Browse & manage questions", icon: BookOpen, path: "/teacher/assessment/view-questions" },
  { label: "Take attendance", description: "Mark today's register", icon: UserCheck, path: "/teacher/attendance" },
  { label: "My lessons", description: "Track submitted lessons", icon: LibraryBig, path: "/teacher/my-lessons" },
];

/** Shortcuts into the most common teacher workflows. */
export function QuickActions() {
  return (
    <section aria-labelledby="tc-quick-actions">
      <div className="mb-2.5 flex items-end justify-between px-0.5">
        <h2 id="tc-quick-actions" className="tc-display text-[15px] font-semibold text-[var(--tc-ink)]">
          Quick actions
        </h2>
        <p className="hidden text-[11.5px] text-[var(--tc-subtle)] lg:block">
          Tip: press <span className="tc-kbd">{PALETTE_SHORTCUT}</span> to jump anywhere
        </p>
      </div>
      <motion.ul variants={stagger(0.04, 0.1)} initial="hidden" animate="show" className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3">
        {quickActions.map((a) => (
          <motion.li key={a.path} variants={fadeUp}>
            <Link
              to={a.path}
              className="tc-card group flex h-full items-center gap-3 p-3 outline-none transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[var(--tc-brand)]/25 hover:shadow-[var(--tc-shadow-lg)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:p-3.5"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--tc-brand-soft)] text-[var(--tc-brand)] transition-colors duration-200 group-hover:bg-[var(--tc-brand)] group-hover:text-white">
                <a.icon className="size-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-[var(--tc-ink)]">{a.label}</span>
                <span className="block truncate text-[11.5px] text-[var(--tc-subtle)]">{a.description}</span>
              </span>
              <ArrowUpRight className="hidden size-4 shrink-0 text-[var(--tc-subtle)] opacity-0 transition-opacity group-hover:opacity-100 sm:block" />
            </Link>
          </motion.li>
        ))}
      </motion.ul>
    </section>
  );
}
