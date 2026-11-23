import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { getAllSessions, getAudioChunksBySession, getStrokeBatchesBySession } from "@/utils/db";

export interface PendingUploadStats {
  /** Recorded sessions on this device that still have something to upload. */
  sessions: number;
  /** Chunks/batches not yet confirmed by the server (pending + uploading). */
  pending: number;
  failed: number;
  sent: number;
  total: number;
  /** Bytes still waiting to reach the server. */
  bytesWaiting: number;
}

interface PendingUploadsValue {
  stats: PendingUploadStats;
  loading: boolean;
  refresh: () => Promise<void>;
}

const EMPTY: PendingUploadStats = { sessions: 0, pending: 0, failed: 0, sent: 0, total: 0, bytesWaiting: 0 };

const PendingUploadsContext = createContext<PendingUploadsValue | null>(null);

async function readStats(): Promise<PendingUploadStats> {
  const sessions = (await getAllSessions()).filter(
    (s) => s.status !== "published" && (s.totalAudioChunks > 0 || s.totalStrokeBatches > 0),
  );

  const perSession = await Promise.all(
    sessions.map(async (s) => {
      const [audio, strokes] = await Promise.all([getAudioChunksBySession(s.id), getStrokeBatchesBySession(s.id)]);
      return [...audio, ...strokes];
    }),
  );

  const stats = { ...EMPTY, sessions: sessions.length };
  for (const items of perSession) {
    for (const item of items) {
      stats.total += 1;
      if (item.syncStatus === "sent") stats.sent += 1;
      else {
        if (item.syncStatus === "failed") stats.failed += 1;
        else stats.pending += 1;
        stats.bytesWaiting += item.sizeBytes ?? 0;
      }
    }
  }
  return stats;
}

/**
 * Local (IndexedDB) recording upload state for the whole teacher shell — read
 * once and re-read on navigation / tab focus, so the top bar, dashboard and
 * logout warning all agree without each scanning IndexedDB themselves.
 */
export function PendingUploadsProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [stats, setStats] = useState<PendingUploadStats>(EMPTY);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setStats(await readStats());
    } catch (err) {
      console.error("Failed to read pending uploads:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh, pathname]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const value = useMemo(() => ({ stats, loading, refresh }), [stats, loading, refresh]);
  return <PendingUploadsContext.Provider value={value}>{children}</PendingUploadsContext.Provider>;
}

export function usePendingUploads(): PendingUploadsValue {
  const ctx = useContext(PendingUploadsContext);
  if (!ctx) throw new Error("usePendingUploads must be used inside <PendingUploadsProvider>");
  return ctx;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}
