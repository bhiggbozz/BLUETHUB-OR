import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { BookMarked } from "lucide-react";
import type { Subject } from "@/contexts/auth-context";
import { fadeUp, stagger } from "@/utils/motion";
import { EmptyState, Panel } from "../ui/primitives";
import { subjectHue, subjectIcon } from "../ui/subject-visual";

const LIMIT = 6;

/** The student's subjects (from their role data), each linking to its course page. */
export function SubjectsPanel({ subjects }: { subjects: Subject[] }) {
  return (
    <Panel
      title="My subjects"
      description={subjects.length > 0 ? `${subjects.length} subject${subjects.length === 1 ? "" : "s"} this term` : undefined}
      action={subjects.length > LIMIT ? { label: "View all", to: "/student/my-course" } : undefined}
    >
      {subjects.length === 0 ? (
        <EmptyState icon={BookMarked} title="No subjects yet" hint="Your subjects will appear here once your school assigns them." />
      ) : (
        <motion.ul variants={stagger(0.04)} initial="hidden" animate="show" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {subjects.slice(0, LIMIT).map((s) => {
            const Icon = subjectIcon(s.subjectName, s.subjectCategory);
            return (
              <motion.li key={s.subjectId} variants={fadeUp}>
                <Link
                  to={`/student/my-course/${s.subjectId}`}
                  className="group flex items-center gap-3 rounded-2xl border border-[var(--st-line)] bg-white p-3 transition-all hover:-translate-y-0.5 hover:border-[#4F61E8]/35 hover:shadow-[var(--st-shadow)]"
                >
                  <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm ${subjectHue(s.subjectId)}`}>
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold text-[var(--st-text)]">{s.subjectName}</span>
                    <span className="block text-[11px] text-[var(--st-subtle)]">
                      {s.subjectCategory === "1" ? "Major subject" : "Minor subject"}
                    </span>
                  </span>
                </Link>
              </motion.li>
            );
          })}
        </motion.ul>
      )}
    </Panel>
  );
}
