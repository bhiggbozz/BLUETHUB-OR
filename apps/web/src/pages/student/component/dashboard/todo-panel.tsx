import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, ClipboardCheck, ListChecks, MonitorPlay, PartyPopper } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@bluethub/ui-kit";
import type { StudentSummaryDto } from "@/services/performance";
import { EmptyState, Panel, PanelError, SkeletonRows } from "../ui/primitives";
import type { LoadState } from "../ui/use-load";

type TabKey = "assessments" | "quizzes" | "lessons";
const LIMIT = 5;

interface Row {
  key: string;
  title: string;
  meta: string;
  to: string;
}

const TABS: { key: TabKey; label: string; icon: React.ElementType; seeAll: string; tint: string; empty: string }[] = [
  { key: "assessments", label: "Assessments", icon: ClipboardCheck, seeAll: "/student/assessment", tint: "bg-rose-50 text-rose-600", empty: "No assessments waiting for you." },
  { key: "quizzes", label: "Quizzes", icon: ListChecks, seeAll: "/student/Quizzes", tint: "bg-amber-50 text-amber-600", empty: "No lesson quizzes left to take." },
  { key: "lessons", label: "Lessons", icon: MonitorPlay, seeAll: "/student/recorded-class", tint: "bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]", empty: "You've watched every published lesson." },
];

function rowsFor(tab: TabKey, s: StudentSummaryDto): Row[] {
  switch (tab) {
    case "assessments":
      return s.unattemptedAssessments.map((a) => ({ key: a.assessmentId, title: a.title, meta: a.code, to: `/student/assessment/${a.assessmentId}` }));
    case "quizzes":
      return s.unattemptedQuizzes.map((q) => ({ key: q.quizCode, title: q.lessonTitle, meta: q.subjectName, to: `/student/quiz/${q.quizCode}` }));
    case "lessons":
      return s.unwatchedLessons.map((l) => ({ key: l.lessonId, title: l.lessonTitle, meta: l.subjectName, to: "/student/recorded-class" }));
  }
}

const countFor = (tab: TabKey, s: StudentSummaryDto) =>
  tab === "assessments" ? s.counts.unattemptedAssessments : tab === "quizzes" ? s.counts.unattemptedQuizzes : s.counts.unwatchedLessons;

/** Pending work, item by item, straight from /performance/student-summary. */
export function TodoPanel({ summary, className }: { summary: LoadState<StudentSummaryDto>; className?: string }) {
  const data = summary.data;
  // Open on the first tab that actually has something in it.
  const firstNonEmpty = data ? TABS.find((t) => countFor(t.key, data) > 0)?.key : undefined;
  const [picked, setPicked] = useState<TabKey | null>(null);
  const active = picked ?? firstNonEmpty ?? "assessments";

  return (
    <Panel title="Your to-do list" description="Everything waiting on you, most important first." className={className}>
      {summary.loading ? (
        <SkeletonRows rows={4} />
      ) : summary.error || !data ? (
        <PanelError message="We couldn't load your pending work." onRetry={summary.reload} />
      ) : !firstNonEmpty ? (
        <EmptyState
          icon={PartyPopper}
          title="Nothing pending — nice work"
          hint="New assessments, quizzes and lessons from your teachers will appear here."
        />
      ) : (
        <Tabs value={active} onValueChange={(v) => setPicked(v as TabKey)} className="gap-4">
          <TabsList className="h-auto group-data-[orientation=horizontal]/tabs:h-auto w-full rounded-xl bg-[var(--st-sunken)] p-1 sm:w-fit">
            {TABS.map((t) => {
              const n = countFor(t.key, data);
              return (
                <TabsTrigger
                  key={t.key}
                  value={t.key}
                  className="h-8 rounded-lg px-3 text-[12.5px] data-[state=active]:bg-[var(--st-surface)] data-[state=active]:text-[var(--st-brand-ink)] dark:data-[state=active]:bg-[var(--st-surface)] dark:data-[state=active]:text-[var(--st-brand-ink)] dark:data-[state=active]:border-transparent data-[state=active]:shadow-sm"
                >
                  {t.label}
                  <span className="st-num rounded-full bg-[var(--st-brand-soft)] px-1.5 text-[10.5px] font-semibold text-[var(--st-brand-ink)]">{n}</span>
                </TabsTrigger>
              );
            })}
          </TabsList>

          {TABS.map((t) => {
            const rows = rowsFor(t.key, data);
            const total = countFor(t.key, data);
            const Icon = t.icon;
            return (
              <TabsContent key={t.key} value={t.key} className="mt-0">
                {rows.length === 0 ? (
                  <p className="rounded-xl bg-[var(--st-sunken)] px-4 py-6 text-center text-sm text-[var(--st-subtle)]">{t.empty}</p>
                ) : (
                  <ul className="divide-y divide-[var(--st-line)] overflow-hidden rounded-xl border border-[var(--st-line)]">
                    {rows.slice(0, LIMIT).map((r) => (
                      <li key={r.key}>
                        <Link to={r.to} className="group flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-[var(--st-brand-softer)]">
                          <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${t.tint}`}>
                            <Icon className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13.5px] font-medium text-[var(--st-text)]">{r.title}</span>
                            <span className="block truncate text-xs text-[var(--st-subtle)]">{r.meta}</span>
                          </span>
                          <ChevronRight className="size-4 shrink-0 text-[var(--st-faint)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--st-brand-fg)]" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                {total > LIMIT && (
                  <Link to={t.seeAll} className="mt-3 inline-flex text-xs font-semibold text-[var(--st-brand-fg)] hover:underline">
                    See all {total} {t.label.toLowerCase()}
                  </Link>
                )}
              </TabsContent>
            );
          })}
        </Tabs>
      )}
    </Panel>
  );
}
