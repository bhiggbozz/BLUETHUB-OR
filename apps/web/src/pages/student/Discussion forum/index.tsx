import { Link } from "react-router-dom";
import { ArrowUpRight, MessagesSquare, UsersRound } from "lucide-react";
import { PageHeader } from "../component/ui/primitives";

/**
 * The forum UI under ./component and ./group is still wired to hard-coded
 * sample data (fixed student name, groups, teachers and chat) with no backend
 * calls, so it isn't shown to students. Render <Outlet /> here again once
 * those screens are connected to real endpoints.
 */
const DiscussionIndex = () => {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Community" title="Discussion forum" />

      <section className="st-card overflow-hidden">
        <div className="relative flex flex-col items-center gap-3 bg-gradient-to-br from-[var(--st-brand-softer)] to-[var(--st-surface)] px-6 py-12 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-white text-[var(--st-brand-fg)] shadow-[var(--st-shadow)] ring-1 ring-[var(--st-line)]">
            <MessagesSquare className="size-7" />
          </span>
          <span className="rounded-full bg-[var(--st-brand-soft)] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--st-brand-ink)]">Coming soon</span>
          <h2 className="st-display text-xl font-semibold text-[var(--st-text)]">Class-wide discussions are on the way</h2>
          <p className="max-w-md text-sm text-[var(--st-muted)]">
            You'll be able to ask questions, help classmates and bring in a teacher when you're stuck. Until then, study groups are the best place to work together.
          </p>
        </div>
        <Link to="/student/study-groups" className="group flex items-center gap-3 border-t border-[var(--st-line)] p-5 transition-colors hover:bg-[var(--st-brand-softer)]">
          <span className="flex size-10 items-center justify-center rounded-xl bg-[#4F61E8] text-white">
            <UsersRound className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[var(--st-text)]">Go to study groups</span>
            <span className="block text-xs text-[var(--st-subtle)]">Create a group, invite classmates and share notes or board recordings.</span>
          </span>
          <ArrowUpRight className="size-4 text-[var(--st-faint)] group-hover:text-[var(--st-brand-fg)]" />
        </Link>
      </section>
    </div>
  );
};

export default DiscussionIndex;
