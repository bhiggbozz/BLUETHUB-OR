import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowUpRight, BookX, Search } from "lucide-react";
import { performanceService } from "@/services/performance";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/utils/motion";
import { EmptyState, PageHeader, PanelError, SkeletonCards, StatChip } from "../../component/ui/primitives";
import { useLoad } from "../../component/ui/use-load";
import { subjectHue, subjectIcon } from "../../component/ui/subject-visual";

const fetchMyCourses = async () => (await performanceService.getMyCourses()).data?.data ?? [];

const Course = () => {
  const courses = useLoad(fetchMyCourses);
  const [search, setSearch] = useState("");

  const { core, electives, filtered } = useMemo(() => {
    const list = courses.data ?? [];
    const q = search.trim().toLowerCase();
    return {
      core: list.filter((s) => !s.isMinorSubject).length,
      electives: list.filter((s) => s.isMinorSubject).length,
      filtered: q ? list.filter((s) => s.subjectName.toLowerCase().includes(q)) : list,
    };
  }, [courses.data, search]);

  const total = courses.data?.length ?? 0;

  return (
    <div>
      <PageHeader eyebrow="My courses" title="Your subjects" description="Open a subject to see its topics, study materials, quizzes and how you're doing.">
        {total > 0 && (
          <>
            <StatChip label="core" value={core} tone="brand" />
            {electives > 0 && <StatChip label="elective" value={electives} />}
          </>
        )}
      </PageHeader>

      {total > 6 && (
        <label className="relative mb-5 block max-w-md">
          <span className="sr-only">Search subjects</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--st-faint)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subjects"
            className="h-11 w-full rounded-xl border border-[var(--st-line)] bg-white pl-9 pr-3 text-sm text-[var(--st-text)] shadow-[var(--st-shadow-sm)] outline-none placeholder:text-[var(--st-faint)] focus:border-[#4F61E8]/50 focus:ring-2 focus:ring-[#4F61E8]/15"
          />
        </label>
      )}

      {courses.loading ? (
        <SkeletonCards />
      ) : courses.error ? (
        <div className="st-card p-5">
          <PanelError message="We couldn't load your subjects." onRetry={courses.reload} />
        </div>
      ) : total === 0 ? (
        <div className="st-card">
          <EmptyState icon={BookX} title="No subjects yet" hint="Ask your school admin to confirm your class and subject assignment." />
        </div>
      ) : filtered.length === 0 ? (
        <div className="st-card px-5 py-10 text-center text-sm text-[var(--st-subtle)]">No subjects match “{search}”.</div>
      ) : (
        <motion.ul variants={stagger(0.04)} initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((subject) => {
            const Icon = subjectIcon(subject.subjectName);
            return (
              <motion.li key={subject.subjectId} variants={fadeUp}>
                <Link
                  to={`/student/my-course/${subject.subjectId}`}
                  state={{ subjectName: subject.subjectName }}
                  className="st-card st-card-interactive group flex h-full flex-col overflow-hidden"
                >
                  <div className={cn("relative flex h-24 items-end overflow-hidden bg-gradient-to-br p-4 text-white", subjectHue(subject.subjectId))}>
                    <Icon className="absolute -right-4 -top-4 size-28 opacity-15" strokeWidth={1.5} />
                    <span className="flex size-11 items-center justify-center rounded-xl bg-white/20 ring-1 ring-white/35 backdrop-blur-sm">
                      <Icon className="size-5" />
                    </span>
                  </div>
                  <div className="flex flex-1 items-center gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[15px] font-semibold capitalize text-[var(--st-text)]">{subject.subjectName}</h3>
                      <p className="text-xs text-[var(--st-subtle)]">{subject.isMinorSubject ? "Elective" : "Core subject"}</p>
                    </div>
                    <ArrowUpRight className="size-4 shrink-0 text-[var(--st-faint)] transition-colors group-hover:text-[var(--st-brand-fg)]" />
                  </div>
                </Link>
              </motion.li>
            );
          })}
        </motion.ul>
      )}
    </div>
  );
};

export default Course;
