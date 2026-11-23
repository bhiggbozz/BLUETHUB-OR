import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  ClipboardCheck,
  ClipboardList,
  FileStack,
  FolderTree,
  Library,
  ListChecks,
  PenLine,
  Plus,
  ScanText,
  Settings2,
  Sparkles,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { fadeUp, stagger } from "@/utils/motion";
import AssessmentSelectSubject from "./assessment-select-subject";
import { TeacherPageHeader, tcBtn } from "./ui/primitives";

interface HubAction {
  to: string;
  label: string;
  hint: string;
  icon: LucideIcon;
}

const GROUPS: { title: string; description: string; actions: HubAction[] }[] = [
  {
    title: "Questions",
    description: "Build up the bank your quizzes and assessments draw from.",
    actions: [
      { to: "/teacher/assessment/view-questions", label: "Browse question bank", hint: "Search by class, subject and topic, with previews.", icon: Library },
      { to: "/teacher/assessment/questionlist", label: "Browse by topic", hint: "Walk topic → subtopic → saved questions.", icon: FolderTree },
      { to: "/teacher/assessment/createQuiz", label: "Create questions", hint: "Type questions and options yourself.", icon: PenLine },
      { to: "/teacher/assessment/upload-scan", label: "Extract from a file", hint: "Upload a paper or worksheet and pull its questions out.", icon: ScanText },
      { to: "/teacher/assessments/My-Uploads", label: "My uploads", hint: "Review extracted questions before they join the bank.", icon: FileStack },
    ],
  },
  {
    title: "Quizzes",
    description: "Short checks attached to lessons.",
    actions: [
      { to: "/teacher/assessment/generate-quiz", label: "Generate a quiz", hint: "Pick questions and get a quiz code for a lesson.", icon: Sparkles },
      { to: "/teacher/quiz", label: "My quizzes", hint: "See every quiz you've generated and how it went.", icon: ListChecks },
      { to: "/teacher/module/quiz-grading", label: "Quiz grading", hint: "Mark answers that need a teacher's judgement.", icon: ClipboardCheck },
    ],
  },
  {
    title: "Assessments",
    description: "Formal, timed assessments assigned to students.",
    actions: [
      { to: "/teacher/assessment/config", label: "Create an assessment", hint: "Set questions, pass mark, timing and retakes.", icon: Settings2 },
      { to: "/teacher/assessment/manage", label: "Manage assessments", hint: "Edit, review results and analytics.", icon: ClipboardList },
      { to: "/teacher/assessment/assign-student", label: "Assign to students", hint: "Send an assessment to a class or selected students.", icon: UserPlus },
      { to: "/teacher/assessment/pending-grading", label: "Assessment grading", hint: "Grade theory and board answers.", icon: ClipboardCheck },
    ],
  },
];

const Assessment = () => (
  <div>
    <TeacherPageHeader
      eyebrow="Assessments"
      title="Questions & assessments"
      description="Everything for building questions, running quizzes and setting assessments, in one place."
      icon={ClipboardList}
      actions={
        <Link to="/teacher/assessment/createQuiz" className={tcBtn.primary}>
          <Plus />
          Create questions
        </Link>
      }
    />

    <div className="space-y-8">
      {GROUPS.map((group) => (
        <section key={group.title}>
          <div className="mb-3 px-1">
            <h2 className="text-[15px] font-semibold text-[var(--tc-ink)]">{group.title}</h2>
            <p className="text-xs text-[var(--tc-subtle)]">{group.description}</p>
          </div>
          <motion.ul variants={stagger(0.04)} initial="hidden" animate="show" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {group.actions.map((a) => (
              <motion.li key={a.to} variants={fadeUp}>
                <Link
                  to={a.to}
                  className="tc-card group flex h-full items-start gap-3 p-4 transition-all hover:-translate-y-0.5 hover:border-[var(--tc-brand)]/30 hover:shadow-[var(--tc-shadow-lg)]"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--tc-brand-soft)] text-[var(--tc-brand)] transition-colors group-hover:bg-[var(--tc-brand)] group-hover:text-white">
                    <a.icon className="size-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[var(--tc-ink)]">{a.label}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-[var(--tc-subtle)]">{a.hint}</span>
                  </span>
                  <ArrowUpRight className="size-4 shrink-0 text-[var(--tc-subtle)] transition-colors group-hover:text-[var(--tc-brand)]" />
                </Link>
              </motion.li>
            ))}
          </motion.ul>
        </section>
      ))}

      <section>
        <AssessmentSelectSubject />
      </section>
    </div>
  </div>
);

export default Assessment;
