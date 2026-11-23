import { useMemo } from "react";
import { AxiosError } from "axios";
import { BookOpen, FileText, ListChecks, MonitorPlay, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SubjectData } from "../use-subject-data";
import { subjectHue, subjectIcon } from "../../component/ui/subject-visual";

export function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof AxiosError) {
    return error.response?.data?.responseMessage ?? error.response?.data?.message ?? error.message ?? fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

/** Subject hero: name, teacher(s) and real counts from the subject's lessons and quizzes. */
function CourseHeader({ subjectId, subjectName, data }: { subjectId: string; subjectName?: string; data: SubjectData }) {
  const { lessons, quizzes, loading } = data;

  const stats = useMemo(() => {
    const teachers = Array.from(new Set(lessons.map((l) => l.teacherName).filter(Boolean)));
    return {
      teachers,
      topics: new Set(lessons.map((l) => l.topicId)).size,
      files: lessons.reduce((n, l) => n + (l.media?.length ?? 0), 0),
    };
  }, [lessons]);

  const name = lessons[0]?.subjectName ?? subjectName ?? "Subject";
  const Icon = subjectIcon(name);

  const pills = [
    { icon: BookOpen, label: `${stats.topics} topic${stats.topics === 1 ? "" : "s"}` },
    { icon: MonitorPlay, label: `${lessons.length} lesson${lessons.length === 1 ? "" : "s"}` },
    { icon: FileText, label: `${stats.files} file${stats.files === 1 ? "" : "s"}` },
    { icon: ListChecks, label: `${quizzes.length} quiz${quizzes.length === 1 ? "" : "zes"}` },
  ];

  return (
    <section className={cn("relative overflow-hidden rounded-[22px] bg-gradient-to-br p-6 text-white shadow-[var(--st-shadow-lg)] sm:p-7", subjectHue(subjectId))}>
      <Icon aria-hidden className="absolute -right-6 -bottom-8 size-48 opacity-10" strokeWidth={1.25} />
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgba(255,255,255,0.22),transparent_55%)]" />
      <div className="relative">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">Subject</p>
        <h1 className="st-display mt-1 text-[26px] font-semibold capitalize leading-tight sm:text-[32px]">{name}</h1>
        {loading ? (
          <div className="mt-2 h-4 w-40 animate-pulse rounded bg-white/25" />
        ) : (
          stats.teachers.length > 0 && (
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm text-white/85">
              <UserRound className="size-4" />
              {stats.teachers.join(", ")}
            </p>
          )
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          {pills.map((p) => (
            <span key={p.label} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium ring-1 ring-white/20 backdrop-blur-sm">
              <p.icon className="size-3.5" />
              {loading ? <span className="inline-block h-3 w-12 animate-pulse rounded bg-white/25" /> : p.label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

export default CourseHeader;
