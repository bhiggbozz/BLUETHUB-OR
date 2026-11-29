import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { approvalService } from "@/services/approval";

interface PendingApprovalsValue {
  /** Items still waiting on a decision (lessons, study groups, group content). */
  pending: number;
  loading: boolean;
  refresh: () => Promise<void>;
}

const PendingApprovalsContext = createContext<PendingApprovalsValue | null>(null);

const isApprovalsPage = (path: string) => /\/admin\/(approvals|lesson-approval)/i.test(path);

/**
 * Pending approval count for the admin shell (top bar chip + ⌘K). Read on
 * mount, when the tab regains focus, and when the admin leaves an approvals
 * page (where decisions change the count) — no polling.
 */
export function PendingApprovalsProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [pending, setPending] = useState(0);
  const [loading, setLoading] = useState(true);
  const prevPath = useRef(pathname);

  const refresh = useCallback(async () => {
    try {
      const res = await approvalService.getPendingApprovals();
      const items = res.data?.data?.items;
      setPending(Array.isArray(items) ? items.filter((a) => !a.status || a.status === "Pending").length : 0);
    } catch {
      // Non-critical chrome — keep the last known count.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (isApprovalsPage(prevPath.current) && !isApprovalsPage(pathname)) void refresh();
    prevPath.current = pathname;
  }, [pathname, refresh]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const value = useMemo(() => ({ pending, loading, refresh }), [pending, loading, refresh]);
  return <PendingApprovalsContext.Provider value={value}>{children}</PendingApprovalsContext.Provider>;
}

export function usePendingApprovals(): PendingApprovalsValue {
  const ctx = useContext(PendingApprovalsContext);
  if (!ctx) throw new Error("usePendingApprovals must be used inside <PendingApprovalsProvider>");
  return ctx;
}
