import { useState, useEffect, useCallback } from "react";
import {
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import toast from "react-hot-toast";
import { approvalService, getApprovalDisplay, type Approval, type ApprovalPayload } from "@/services/approval";
import { useLocation } from "react-router-dom";
import { TcEmpty, TcSkeletonRows, TcStat, TeacherPageHeader, tcBtn } from "@/pages/teacher/component/ui/primitives";
import { BadgeCheck, Clock3, Inbox, XCircle } from "lucide-react";
import ApprovalReviewModal from "./approval-review-modal";
import {
  Badge,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@bluethub/ui-kit";
import { cn } from "@/lib/utils";

type Tab = "all" | "pending" | "approved" | "rejected";

export const getPayload = (raw: ApprovalPayload | string | null): Record<string, any> => {
  let parsed: Record<string, any> = {};
  if (!raw) return parsed;
  if (typeof raw === "string") {
    try { parsed = JSON.parse(raw); } catch { return {}; }
  } else {
    parsed = raw as Record<string, any>;
  }
  const normalized: Record<string, any> = { ...parsed };
  for (const key of Object.keys(parsed)) {
    const camel = key.charAt(0).toLowerCase() + key.slice(1);
    if (camel !== key && !(camel in normalized)) {
      normalized[camel] = parsed[key];
    }
  }
  return normalized;
};

export const formatDate = (iso: string) => {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const StatusBadge = ({ status }: { status: string }) => {
  const s = status?.toLowerCase();
  if (s === "pending") return <Badge variant="warning">Pending</Badge>;
  if (s === "approved") return <Badge variant="success">Approved</Badge>;
  return <Badge variant="destructive">Rejected</Badge>;
};



const ApprovalsPage = () => {
  const location = useLocation();
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [loading, setLoading] = useState(true);
  const [responding, setResponding] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("all");
  const [selectedApproval, setSelectedApproval] = useState<Approval | null>(null);


  const fetchApprovals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await approvalService.getPendingApprovals();
      const items = (res.data as any)?.data?.items;
      setApprovals(Array.isArray(items) ? items : []);
    } catch {
      toast.error("Could not load approvals");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchApprovals(); }, [fetchApprovals]);

  // Arriving from a link elsewhere (e.g. the dashboard's pending-approvals
  // list) that names a specific item — open its review modal once loaded.
  useEffect(() => {
    const openApprovalId = (location.state as { openApprovalId?: string } | null)?.openApprovalId;
    if (!openApprovalId || approvals.length === 0) return;
    const match = approvals.find((a) => a.id === openApprovalId);
    if (match) setSelectedApproval(match);
  }, [location.state, approvals]);

  const handleRespond = async (id: string, approved: boolean, rejectionReason?: string) => {
    setResponding(id);
    try {
      const res = await approvalService.respondToApproval(id, { approved, rejectionReason });
      const ok = (res.data as any)?.status === "successful" || res.status === 200;
      if (ok) {
        toast.success(approved ? "Approval granted" : "Approval rejected");
        setApprovals((prev) =>
          prev.map((a) =>
            a.id === id
              ? { ...a, status: approved ? "Approved" : "Rejected", respondedAt: new Date().toISOString() }
              : a
          )
        );
      } else {
        toast.error((res.data as any)?.responseMessage || "Response failed");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.responseMessage || "Failed to respond");
    } finally {
      setResponding(null);
    }
  };

  const pending = approvals.filter((a) => a.status?.toLowerCase() === "pending");
  const approved = approvals.filter((a) => a.status?.toLowerCase() === "approved");
  const rejected = approvals.filter((a) => a.status?.toLowerCase() === "rejected");

  const shown =
    activeTab === "all" ? approvals :
      activeTab === "pending" ? pending :
        activeTab === "approved" ? approved :
          rejected;

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "all", label: "All lessons", count: approvals.length },
    { key: "pending", label: "Pending", count: pending.length },
    { key: "approved", label: "Approved", count: approved.length },
    { key: "rejected", label: "Rejected", count: rejected.length },
  ];

  return (
    <div>
      <div>
        <TeacherPageHeader
          eyebrow="Approvals"
          title="Lesson approvals"
          description="Review teacher lesson submissions, then approve them or send them back with feedback."
          icon={BadgeCheck}
          actions={
            <button type="button" onClick={fetchApprovals} disabled={loading} className={tcBtn.secondary}>
              <RefreshCw className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          }
        />

        <div>
          <div>

            {/* Stats */}
            <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <TcStat label="Total submissions" value={approvals.length} tone="brand" icon={Inbox} />
              <TcStat label="Awaiting review" value={pending.length} tone={pending.length > 0 ? "warn" : "neutral"} icon={Clock3} />
              <TcStat label="Approved" value={approved.length} tone="good" icon={CheckCircle2} />
              <TcStat label="Sent back" value={rejected.length} tone="bad" icon={XCircle} />
            </div>

            {/* Tabs */}
            <div className="flex flex-wrap gap-2 mb-5">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    "px-4 py-2 rounded-full text-xs font-medium transition-all",
                    activeTab === tab.key
                      ? "bg-chestnut text-white"
                      : "bg-muted text-muted-foreground hover:text-foreground border border-border"
                  )}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>

            {/* Table */}
            {loading ? (
              <div className="tc-card p-5" aria-busy>
                <TcSkeletonRows rows={5} />
              </div>
            ) : shown.length === 0 ? (
              <div className="tc-card">
                <TcEmpty
                  icon={activeTab === "pending" ? CheckCircle2 : Inbox}
                  title={
                    approvals.length === 0
                      ? "No lesson submissions yet"
                      : activeTab === "pending"
                        ? "Nothing waiting for review"
                        : "No submissions in this view"
                  }
                  hint={
                    approvals.length === 0
                      ? "When teachers submit a lesson for approval it appears here."
                      : "Try another tab to see the rest of the submissions."
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-border bg-card md:h-[70vh]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Lesson title</TableHead>
                      <TableHead>Teacher</TableHead>
                      <TableHead>Class</TableHead>
                      <TableHead>Subject</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.map((approval) => {
                      const payload = getPayload(approval.payload);
                      const display = getApprovalDisplay(approval);
                      const className = display.className || "—";
                      const subjectName = display.subjectName || "—";
                      const s = approval.status?.toLowerCase();
                      const borderColor =
                        s === "pending" ? "border-l-amber-500" :
                          s === "approved" ? "border-l-emerald-400" :
                            "border-l-red-400";
                      return (
                        <TableRow
                          key={approval.id}
                          className={cn("border-l-2", borderColor)}
                        >
                          <TableCell className="whitespace-normal">
                            <p className="text-sm font-semibold text-foreground">
                              {display.title}
                            </p>
                            {payload.Term && (
                              <p className="text-[11px] text-muted-foreground">{payload.Term}</p>
                            )}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">{approval.requestedByName}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{className}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{subjectName}</TableCell>
                          <TableCell><StatusBadge status={approval.status} /></TableCell>
                          <TableCell>
                            <Button variant="outline" size="sm" onClick={() => setSelectedApproval(approval)}>
                              Review
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </div>
      </div>

      {selectedApproval && (
        <ApprovalReviewModal
          approval={selectedApproval as any}
          onClose={() => setSelectedApproval(null)}
          onRespond={async (id, approved, reason, feedback) => {
            if (approved) {
              await handleRespond(id, true);
            } else {
              if (!reason && !feedback) {
                toast.error("Please provide a rejection reason");
                return;
              }
              await handleRespond(id, false, [reason, feedback].filter(Boolean).join(" — "));
            }
          }}
          responding={responding}
        />
      )}
    </div>
  );
};

export default ApprovalsPage;
