import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import {
  AlertCircle,
  FileText,
  Loader2,
  Mic,
  PenLine,
  Plus,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { groupService, type GroupDetail as GroupDetailDto } from "@/services/groups";
import { useAuthContext } from "@/contexts/auth-context";
import { launchStudentBoardWithStatusCheck } from "@/utils/launch-student-board";
import InviteMembersDialog from "./invite-members-dialog";
import ContentDetailDialog from "./content-detail-dialog";
import { BackLink, EmptyState, PanelError, SkeletonRows } from "../component/ui/primitives";

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    Approved: "bg-emerald-50 text-emerald-700",
    Published: "bg-emerald-50 text-emerald-700",
    PendingApproval: "bg-amber-50 text-amber-700",
    Rejected: "bg-rose-50 text-rose-600",
  };
  const labels: Record<string, string> = {
    Approved: "Approved",
    Published: "Published",
    PendingApproval: "Awaiting approval",
    Rejected: "Not approved",
  };
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${styles[status] ?? "bg-slate-100 text-slate-500"}`}>
      {labels[status] ?? status}
    </span>
  );
}

function extractMsg(err: unknown, fallback: string): string {
  return err instanceof AxiosError
    ? err.response?.data?.responseMessage ?? err.response?.data?.message ?? err.message ?? fallback
    : (err as Error).message ?? fallback;
}

interface GroupDetailLocationState {
  isCreator?: boolean;
}

const GroupDetailPage = () => {
  const { groupId = "" } = useParams<{ groupId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuthContext();
  const stateIsCreator = (location.state as GroupDetailLocationState | null)?.isCreator;

  const [detail, setDetail] = useState<GroupDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [selectedContentId, setSelectedContentId] = useState<string | null>(null);

  const loadDetail = useCallback(() => {
    if (!groupId) return;
    setLoading(true);
    setErrorMsg("");
    groupService
      .getGroupDetail(groupId)
      .then((res) => {
        const raw = res.data?.data;
        // GetGroupDetail can return the same content row more than once for
        // a submission that has a multi-batch board recording (looks like a
        // backend JOIN against the recording's stroke batches without a
        // GROUP BY/DISTINCT — duplicate count matches the batch count).
        // Dedupe by contentId here so the feed doesn't show one card per
        // minute of recording; worth fixing at the source too.
        const dedupedContent = raw?.content
          ? Array.from(new Map(raw.content.map((c) => [c.contentId, c])).values())
          : [];
        setDetail(raw ? { ...raw, members: raw.members ?? [], content: dedupedContent } : null);
      })
      .catch((err) => {
        // GroupController maps every non-success response to HTTP 400, so a
        // plain status check (403/404) never actually distinguishes these —
        // branch on the body's responseCode instead.
        const code = err instanceof AxiosError ? err.response?.data?.responseCode : undefined;
        if (code === "AX1003") setErrorMsg("You're not a member of this group.");
        else if (code === "99134") setErrorMsg("This group couldn't be found.");
        else setErrorMsg(extractMsg(err, "Couldn't load this group."));
      })
      .finally(() => setLoading(false));
  }, [groupId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  // Prefer the flag the my-groups list already resolved server-side (passed
  // through router state) — matching GUIDs client-side is a fallback for
  // direct navigation, and GUIDs can come back in different casing between
  // the JWT-decoded user id and the members list, so compare case-insensitively.
  const membersIsCreator = !!detail?.members?.find(
    (m) => user?.id && m.studentId?.toLowerCase() === user.id.toLowerCase()
  )?.isCreator;
  const isCreator = stateIsCreator ?? membersIsCreator;
  const existingMemberIds = new Set((detail?.members ?? []).map((m) => m.studentId));

  const filteredMembers = useMemo(() => {
    const members = detail?.members ?? [];
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => `${m.firstName} ${m.lastName}`.toLowerCase().includes(q));
  }, [detail?.members, memberSearch]);

  const initials = (firstName: string, lastName: string) =>
    `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.toUpperCase() || "?";

  const handleRemoveMember = async (studentId: string) => {
    if (!detail) return;
    setRemovingId(studentId);
    try {
      await groupService.removeMember(detail.groupId, studentId);
      toast.success("Student removed from group.");
      setConfirmRemoveId(null);
      loadDetail();
    } catch (err) {
      toast.error(extractMsg(err, "Failed to remove student."));
    } finally {
      setRemovingId(null);
    }
  };

  const canAddContent = detail?.status !== "PendingApproval";
  const goNewContent = () => detail && navigate(`/student/study-groups/${detail.groupId}/content/new`);

  return (
    <div className="mx-auto max-w-5xl">
      <BackLink to="/student/study-groups" label="My study groups" />

      {loading ? (
        <div className="space-y-5">
          <div className="st-card st-skeleton h-28" />
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="st-card p-5 lg:col-span-2">
              <SkeletonRows rows={4} />
            </div>
            <div className="st-card p-5">
              <SkeletonRows rows={4} />
            </div>
          </div>
        </div>
      ) : errorMsg || !detail ? (
        <div className="st-card p-5">
          <PanelError message={errorMsg || "Couldn't load this group."} onRetry={loadDetail} />
        </div>
      ) : (
        <>
          <section className="st-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
            <span className="st-display flex size-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4F61E8] to-[#8a97ff] text-lg font-semibold text-white">
              {detail.name
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0])
                .join("")
                .toUpperCase() || <Users className="size-6" />}
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="st-display truncate text-xl font-semibold text-[var(--st-text)]">{detail.name}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--st-subtle)]">
                <StatusBadge status={detail.status} />
                <span>
                  {detail.members.length} member{detail.members.length === 1 ? "" : "s"} · {detail.content.length} post{detail.content.length === 1 ? "" : "s"}
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              {isCreator && detail.status === "Approved" && (
                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--st-line)] bg-white px-3.5 text-sm font-semibold text-[var(--st-text)] transition-colors hover:border-[#4F61E8]/40 hover:text-[var(--st-brand-fg)]"
                >
                  <UserPlus className="size-4" />
                  Invite
                </button>
              )}
              {canAddContent && (
                <button
                  type="button"
                  onClick={goNewContent}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#4F61E8] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#3246C5]"
                >
                  <Plus className="size-4" />
                  Share content
                </button>
              )}
            </div>
          </section>

          {detail.status === "PendingApproval" && (
            <p className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              Waiting for your class teacher to approve this group. You can invite classmates and share content once it's approved.
            </p>
          )}
          {detail.status === "Rejected" && (
            <p className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              Your class teacher didn't approve this group, so classmates can't be added.
            </p>
          )}

          <div className="mt-5 grid items-start gap-5 lg:grid-cols-3">
            {/* Content feed */}
            <section className="lg:col-span-2">
              <h2 className="mb-3 px-1 text-[15px] font-semibold text-[var(--st-text)]">Shared content</h2>
              {detail.content.length === 0 ? (
                <div className="st-card">
                  <EmptyState
                    icon={FileText}
                    title="Nothing shared yet"
                    hint={canAddContent ? "Post notes, files or a board explanation for your group." : "Content can be shared once the group is approved."}
                    action={
                      canAddContent ? (
                        <button type="button" onClick={goNewContent} className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#4F61E8] px-3.5 text-sm font-semibold text-white hover:bg-[#3246C5]">
                          <Plus className="size-4" />
                          Share the first one
                        </button>
                      ) : undefined
                    }
                  />
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {detail.content.map((item) => {
                    const canRecord = !item.hasRecording && user?.id && item.createdBy?.toLowerCase() === user.id.toLowerCase();
                    return (
                      <li key={item.contentId} className="st-card overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setSelectedContentId(item.contentId)}
                          className="flex w-full items-start gap-3 p-4 text-left transition-colors hover:bg-[var(--st-brand-softer)]"
                        >
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]">
                            {item.hasRecording ? <Mic className="size-[18px]" /> : <FileText className="size-[18px]" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-[var(--st-text)]">{item.aim}</span>
                            <span className="mt-0.5 block text-xs text-[var(--st-subtle)]">
                              {item.subjectName} · {item.mediaCount} file{item.mediaCount === 1 ? "" : "s"}
                              {item.hasRecording && " · board recording"}
                            </span>
                          </span>
                          <StatusBadge status={item.status} />
                        </button>
                        {canRecord && (
                          <div className="border-t border-[var(--st-line)] bg-[var(--st-sunken)] px-4 py-2">
                            <button
                              type="button"
                              onClick={() =>
                                launchStudentBoardWithStatusCheck(
                                  navigate,
                                  {
                                    contentId: item.contentId,
                                    groupId: detail.groupId,
                                    aim: item.aim,
                                    subjectName: item.subjectName,
                                    classroomId: detail.classroomId,
                                    groupName: detail.name,
                                  },
                                  `/student/study-groups/${detail.groupId}`,
                                  toast
                                )
                              }
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--st-brand-fg)] hover:underline"
                            >
                              <PenLine className="size-3.5" />
                              Add a board recording
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Members */}
            <section className="st-card p-4">
              <div className="mb-3 flex items-center justify-between px-1">
                <h2 className="text-[15px] font-semibold text-[var(--st-text)]">Members</h2>
                {isCreator && detail.status !== "Approved" && (
                  <span title="You can invite classmates once your class teacher approves this group" className="text-xs text-[var(--st-faint)]">
                    Invites open after approval
                  </span>
                )}
              </div>
              {detail.members.length > 6 && (
                <label className="relative mb-2 block">
                  <span className="sr-only">Search members</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--st-faint)]" />
                  <input
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Search members"
                    className="h-9 w-full rounded-lg border border-[var(--st-line)] bg-[var(--st-sunken)] pl-8 pr-3 text-xs outline-none focus:border-[#4F61E8]/50 focus:bg-white"
                  />
                </label>
              )}
              <ul className="st-scroll max-h-96 space-y-0.5 overflow-y-auto">
                {filteredMembers.length === 0 ? (
                  <li className="py-6 text-center text-xs text-[var(--st-subtle)]">{detail.members.length === 0 ? "No members yet." : "No matches."}</li>
                ) : (
                  filteredMembers.map((m) => {
                    const canRemove = isCreator && !m.isCreator;
                    const isConfirming = confirmRemoveId === m.studentId;
                    const isRemoving = removingId === m.studentId;
                    return (
                      <li key={m.studentId} className="flex items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-[var(--st-sunken)]">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--st-brand-soft)] text-[10.5px] font-semibold text-[var(--st-brand-ink)]">
                          {initials(m.firstName, m.lastName)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium capitalize text-[var(--st-text)]">
                            {m.firstName} {m.lastName}
                          </span>
                          {m.isCreator && <span className="text-[10.5px] font-semibold text-[var(--st-brand-fg)]">Creator</span>}
                        </span>
                        {canRemove &&
                          (isConfirming ? (
                            <span className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                disabled={isRemoving}
                                onClick={() => handleRemoveMember(m.studentId)}
                                className="inline-flex h-7 items-center rounded-md bg-rose-500 px-2 text-[11px] font-semibold text-white hover:bg-rose-600 disabled:opacity-50"
                              >
                                {isRemoving ? <Loader2 className="size-3 animate-spin" /> : "Remove"}
                              </button>
                              <button
                                type="button"
                                disabled={isRemoving}
                                onClick={() => setConfirmRemoveId(null)}
                                className="inline-flex h-7 items-center rounded-md px-2 text-[11px] font-semibold text-[var(--st-muted)] hover:bg-white"
                              >
                                Keep
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(m.studentId)}
                              aria-label={`Remove ${m.firstName} from the group`}
                              className="flex size-7 shrink-0 items-center justify-center rounded-full text-[var(--st-faint)] transition-colors hover:bg-rose-50 hover:text-rose-600"
                            >
                              <X className="size-3.5" strokeWidth={2.5} />
                            </button>
                          ))}
                      </li>
                    );
                  })
                )}
              </ul>
            </section>
          </div>

          <InviteMembersDialog
            open={inviteOpen}
            onOpenChange={setInviteOpen}
            groupId={detail.groupId}
            classroomId={detail.classroomId}
            existingMemberIds={existingMemberIds}
            onInvited={() => {
              toast.success("Classmates invited.");
              loadDetail();
            }}
          />

          <ContentDetailDialog groupId={detail.groupId} contentId={selectedContentId} onClose={() => setSelectedContentId(null)} />
        </>
      )}
    </div>
  );
};

export default GroupDetailPage;
