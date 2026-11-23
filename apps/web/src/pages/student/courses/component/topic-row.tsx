import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { quick } from "@/utils/motion";
import type { Topic } from "../interfaces";

/** One curriculum topic; expands to list its subtopics. */
function TopicRow({ topic, index }: { topic: Topic; index: number }) {
  const [open, setOpen] = useState(false);
  const count = topic.subTopics.length;

  return (
    <li className="st-card overflow-hidden">
      <button
        type="button"
        className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-[var(--st-brand-softer)]"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span className="st-num flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--st-brand-soft)] text-sm font-semibold text-[var(--st-brand-ink)]">
          {String(index).padStart(2, "0")}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[var(--st-text)] sm:text-[15px]">{topic.name}</p>
          <p className="text-xs text-[var(--st-subtle)]">
            {count} subtopic{count === 1 ? "" : "s"}
          </p>
        </div>
        <ChevronDown className={cn("size-5 shrink-0 text-[var(--st-faint)] transition-transform", open && "rotate-180")} />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={quick} className="overflow-hidden">
            <div className="border-t border-[var(--st-line)] px-4 py-3 pl-[4.25rem]">
              {count === 0 ? (
                <p className="text-sm text-[var(--st-subtle)]">No subtopics in this topic yet.</p>
              ) : (
                <ul className="relative space-y-2 before:absolute before:left-[3px] before:top-1.5 before:bottom-1.5 before:w-px before:bg-[var(--st-line)]">
                  {topic.subTopics.map((sub) => (
                    <li key={sub.id} className="relative flex items-center gap-3 text-sm text-[var(--st-muted)]">
                      <span className="relative z-10 size-[7px] shrink-0 rounded-full bg-[#4F61E8] ring-2 ring-[var(--st-surface)]" />
                      <span className="truncate">{sub.name}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

export default TopicRow;
