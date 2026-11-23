import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import { ArrowUpRight, Crown, Plus, UsersRound } from "lucide-react";
import { groupService, type MyGroupItem } from "@/services/groups";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/utils/motion";
import { EmptyState, PageHeader, PanelError, SkeletonCards } from "../component/ui/primitives";
import { useLoad } from "../component/ui/use-load";
import CreateGroupDialog from "./create-group-dialog";

const fetchGroups = async () => (await groupService.getMyGroups()).data?.data ?? [];

const STATUS: Record<string, { label: string; chip: string; hint?: string }> = {
  Approved: { label: "Active", chip: "bg-emerald-50 text-emerald-700" },
  PendingApproval: { label: "Waiting for approval", chip: "bg-amber-50 text-amber-700", hint: "Your class teacher needs to approve it first." },
  Rejected: { label: "Not approved", chip: "bg-rose-50 text-rose-600" },
};

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

const StudyGroupsIndex = () => {
  const navigate = useNavigate();
  const groups = useLoad(fetchGroups);
  const [createOpen, setCreateOpen] = useState(false);

  const handleCreated = (groupId: string) => {
    setCreateOpen(false);
    toast.success("Group created. It's waiting for your class teacher's approval.");
    groups.reload();
    navigate(`/student/study-groups/${groupId}`, { state: { isCreator: true } });
  };

  const list = groups.data ?? [];
  const createButton = (
    <button
      type="button"
      onClick={() => setCreateOpen(true)}
      className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#4F61E8] px-4 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(79,97,232,0.9)] transition-colors hover:bg-[#3246C5]"
    >
      <Plus className="size-4" />
      New group
    </button>
  );

  return (
    <div>
      <PageHeader eyebrow="Community" title="Study groups" description="Team up with classmates, share notes and board recordings, and learn together.">
        {list.length > 0 && createButton}
      </PageHeader>

      {groups.loading ? (
        <SkeletonCards count={4} className="lg:grid-cols-2" />
      ) : groups.error ? (
        <div className="st-card p-5">
          <PanelError message="We couldn't load your study groups." onRetry={groups.reload} />
        </div>
      ) : list.length === 0 ? (
        <div className="st-card">
          <EmptyState
            icon={UsersRound}
            title="You're not in a study group yet"
            hint="Start one and invite classmates once your class teacher approves it."
            action={<div className="mt-2">{createButton}</div>}
          />
        </div>
      ) : (
        <motion.ul variants={stagger(0.05)} initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((group: MyGroupItem) => {
            const status = STATUS[group.status] ?? { label: group.status, chip: "bg-slate-100 text-slate-500" };
            return (
              <motion.li key={group.groupId} variants={fadeUp}>
                <Link
                  to={`/student/study-groups/${group.groupId}`}
                  state={{ isCreator: group.isCreator }}
                  className="st-card st-card-interactive group flex h-full flex-col p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="st-display flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4F61E8] to-[#8a97ff] text-base font-semibold text-white shadow-sm">
                      {initialsOf(group.name) || <UsersRound className="size-5" />}
                    </span>
                    <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold", status.chip)}>{status.label}</span>
                  </div>
                  <h3 className="mt-4 truncate text-[15px] font-semibold text-[var(--st-text)]">{group.name}</h3>
                  <div className="mt-1 flex items-center gap-2 text-xs text-[var(--st-subtle)]">
                    <span>
                      {group.memberCount} member{group.memberCount === 1 ? "" : "s"}
                    </span>
                    {group.isCreator && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--st-brand-fg)]">
                        <Crown className="size-3" /> You created this
                      </span>
                    )}
                  </div>
                  {status.hint && <p className="mt-3 rounded-lg bg-amber-50/70 px-3 py-2 text-xs text-amber-800">{status.hint}</p>}
                  <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-[var(--st-brand-fg)]">
                    Open group <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </Link>
              </motion.li>
            );
          })}
        </motion.ul>
      )}

      <CreateGroupDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={handleCreated} />
    </div>
  );
};

export default StudyGroupsIndex;
