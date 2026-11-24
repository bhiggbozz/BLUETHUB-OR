import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { BadgeCheck, Settings, UserPlus } from "lucide-react";
import { useAdminIdentity } from "@/layouts/admin/shell/admin-shell-config";
import { usePendingApprovals } from "@/layouts/admin/shell/pending-approvals";
import { ease } from "@/utils/motion";

function greeting(date: Date): string {
  const h = date.getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

const glassBtn =
  "inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 text-[13px] font-semibold text-white outline-none backdrop-blur transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/70";

/**
 * Dashboard hero: who/when, which school, and what's waiting — every number
 * and button here is real (pending count comes from the approvals endpoint).
 */
const AdminAppbar = () => {
  const me = useAdminIdentity();
  const { pending, loading } = usePendingApprovals();
  const now = new Date();
  const dateLabel = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  const summary = loading
    ? "Here's how your school is doing today."
    : pending > 0
      ? `${pending} item${pending === 1 ? " is" : "s are"} waiting for your approval.`
      : "Nothing is waiting for your approval — here's how your school is doing.";

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease }}
      className="tc-hero relative overflow-hidden rounded-[var(--tc-radius)] p-4 text-white sm:p-6"
    >
      <div aria-hidden className="tc-hero-grid pointer-events-none absolute inset-0" />
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full border border-white/10" />
      <div aria-hidden className="pointer-events-none absolute -right-4 -top-8 size-32 rounded-full border border-white/10" />

      <div className="relative flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="hidden size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#fff] p-1.5 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.6)] sm:flex">
            {me.schoolLogo ? (
              <img src={me.schoolLogo} alt="" className="size-full object-contain" />
            ) : (
              <span className="text-lg font-bold text-[#292382]">{me.schoolName[0]}</span>
            )}
          </span>
          <div className="min-w-0 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">{dateLabel}</p>
            <h1 className="tc-display text-[22px] font-semibold leading-tight sm:text-[28px]">
              {greeting(now)}, {me.firstName}
            </h1>
            <p className="max-w-xl text-[13px] leading-relaxed text-white/75 sm:text-sm">{summary}</p>
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="rounded-full bg-[var(--tc-accent)] px-2.5 py-0.5 text-[11px] font-bold text-[#19145a]">{me.roleLabel}</span>
              <span className="truncate rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/90">
                {me.schoolName}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link to="/admin/approvals" className={glassBtn}>
            <BadgeCheck className="size-4" />
            Approvals
            {pending > 0 && (
              <span className="tc-num rounded-full bg-[var(--tc-accent)] px-1.5 text-[11px] font-bold text-[#19145a]">{pending}</span>
            )}
          </Link>
          <Link
            to="/admin/registration/student/enrollment"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#fff] px-3.5 text-[13px] font-semibold text-[#292382] shadow-[0_10px_30px_-12px_rgba(0,0,0,0.6)] outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <UserPlus className="size-4" />
            Register student
          </Link>
          {me.isSuper && (
            <Link to="/admin/settings" aria-label="School settings" title="School settings" className={`${glassBtn} w-10 justify-center px-0`}>
              <Settings className="size-4" />
            </Link>
          )}
        </div>
      </div>
    </motion.section>
  );
};

export default AdminAppbar;
