import { motion } from "framer-motion";
import { ClipboardCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { fadeUp } from "@/utils/motion";
import { RankBadge, ScoreBar, scoreTone } from "../component/ui/primitives";

interface ScoreCardProps {
  title: string;
  subtitle?: string;
  averageScore: number;
  quizCount: number;
  position: number;
  totalStudents: number;
  highlight?: "strongest" | "focus";
}

/** One subject or subtopic: average score, class position, and how many quizzes it's based on. */
export function ScoreCard({ title, subtitle, averageScore, quizCount, position, totalStudents, highlight }: ScoreCardProps) {
  const tone = scoreTone(averageScore);
  return (
    <motion.li variants={fadeUp} className="st-card flex flex-col gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {highlight && (
            <p className={cn("mb-1 text-[10.5px] font-semibold uppercase tracking-[0.14em]", highlight === "strongest" ? "text-emerald-600" : "text-amber-600")}>
              {highlight === "strongest" ? "Your strongest" : "Needs attention"}
            </p>
          )}
          <h3 className="truncate text-[15px] font-semibold text-[var(--st-text)]">{title}</h3>
          {subtitle && <p className="truncate text-xs text-[var(--st-subtle)]">{subtitle}</p>}
        </div>
        {position > 0 && <RankBadge position={position} of={totalStudents || undefined} />}
      </div>

      <div>
        <div className="mb-1.5 flex items-baseline justify-between">
          <span className="text-xs text-[var(--st-subtle)]">Average score</span>
          <span className={cn("st-num text-2xl font-semibold", tone.text)}>{averageScore.toFixed(1)}%</span>
        </div>
        <ScoreBar value={averageScore} />
      </div>

      <p className="flex items-center gap-1.5 border-t border-[var(--st-line)] pt-3 text-xs text-[var(--st-subtle)]">
        <ClipboardCheck className="size-3.5" />
        Based on {quizCount} quiz{quizCount === 1 ? "" : "zes"}
        {totalStudents > 0 && <span className="ml-auto">{totalStudents} in class</span>}
      </p>
    </motion.li>
  );
}
