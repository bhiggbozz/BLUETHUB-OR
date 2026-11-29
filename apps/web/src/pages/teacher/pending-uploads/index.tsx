/**
 * Pending Uploads Page
 *
 * Shows sessions with incomplete uploads and allows teachers to:
 * - View upload progress per session
 * - Resume interrupted uploads
 * - Retry failed batches
 * - Delete failed sessions
 */

import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  CloudUpload,
  HardDrive,
  Loader2,
  Music,
  Pencil,
  Play,
  RefreshCw,
  Send,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@bluethub/ui-kit";
import { cn } from "@/lib/utils";
import toast from "react-hot-toast";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { fadeUp, stagger } from "@/utils/motion";
import { usePendingUploads } from "@/layouts/teacher/shell/pending-uploads";
import { TcBadge, TcEmpty, TcSkeletonRows, TcStat, TeacherPageHeader, tcBtn } from "../component/ui/primitives";
import { useAuthContext } from "@/contexts/auth-context";
import {
  getAllSessions,
  getAudioChunksBySession,
  getStrokeBatchesBySession,
  cleanupEntireSession,
} from "@/utils/db";
import type { LocalSession, LocalAudioChunk, LocalStrokeBatch } from "@/utils/constant";
import { useSessionUpload, type UploadResults } from "@/hooks/useSessionUpload";
import { boardSessionService } from "@/services/board-session";
import { manifestBoardDimensions, manifestCoordFields } from "@/utils/board-space";

// ── Types ────────────────────────────────────────────────────────────────────

interface SessionUploadStats {
  session: LocalSession;
  audioChunks: LocalAudioChunk[];
  strokeBatches: LocalStrokeBatch[];
  stats: {
    totalAudio: number;
    audioSent: number;
    audioPending: number;
    audioFailed: number;
    totalStrokes: number;
    strokesSent: number;
    strokesPending: number;
    strokesFailed: number;
    totalSizeBytes: number;
    uploadedSizeBytes: number;
  };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getStatusColor(session: SessionUploadStats): string {
  const { stats } = session;
  if (stats.audioFailed > 0 || stats.strokesFailed > 0) return "red";
  if (stats.audioPending > 0 || stats.strokesPending > 0) return "amber";
  if (stats.audioSent === stats.totalAudio && stats.strokesSent === stats.totalStrokes) return "green";
  return "blue";
}

function getStatusLabel(session: SessionUploadStats): string {
  const { stats } = session;
  if (stats.audioFailed > 0 || stats.strokesFailed > 0) return "Failed";
  if (stats.audioPending === 0 && stats.strokesPending === 0) return "Ready";
  return "Pending";
}

// ── Session Card Component ───────────────────────────────────────────────────

type CardTone = "bad" | "warn" | "good" | "brand";

const TONE_RING: Record<CardTone, string> = {
  bad: "bg-rose-500",
  warn: "bg-amber-500",
  good: "bg-emerald-500",
  brand: "bg-[var(--tc-brand)]",
};

const TONE_ICON: Record<CardTone, string> = {
  bad: "bg-rose-50 text-rose-600",
  warn: "bg-amber-50 text-amber-700",
  good: "bg-emerald-50 text-emerald-700",
  brand: "bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]",
};

function cardTone(session: SessionUploadStats): CardTone {
  const c = getStatusColor(session);
  return c === "red" ? "bad" : c === "amber" ? "warn" : c === "green" ? "good" : "brand";
}

function Meter({
  icon: Icon,
  label,
  sent,
  total,
  failed,
  barClass,
}: {
  icon: LucideIcon;
  label: string;
  sent: number;
  total: number;
  failed: number;
  barClass: string;
}) {
  const pct = total > 0 ? Math.round((sent / total) * 100) : 0;
  return (
    <div className="rounded-xl bg-[var(--tc-sunken)] p-3 ring-1 ring-[var(--tc-line)]">
      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--tc-subtle)]">
        <Icon className="size-3.5" />
        {label}
      </div>
      <p className="tc-num text-lg font-semibold text-[var(--tc-ink)]">
        {sent}
        <span className="text-sm font-medium text-[var(--tc-subtle)]">/{total}</span>
      </p>
      <div
        role="progressbar"
        aria-label={`${label} uploaded`}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--tc-line)]"
      >
        <div className={cn("h-full rounded-full transition-[width] duration-500", barClass)} style={{ width: `${pct}%` }} />
      </div>
      {failed > 0 && <p className="mt-1 text-[11px] font-medium text-rose-600">{failed} failed</p>}
    </div>
  );
}

function Fact({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-[var(--tc-sunken)] p-3 ring-1 ring-[var(--tc-line)]">
      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--tc-subtle)]">
        <Icon className="size-3.5" />
        {label}
      </div>
      <p className="tc-num text-lg font-semibold text-[var(--tc-ink)]">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-[var(--tc-subtle)]">{hint}</p>}
    </div>
  );
}

interface SessionCardProps {
  data: SessionUploadStats;
  isUploading: boolean;
  /** Another session is uploading, so this one has to wait. */
  isBlocked: boolean;
  isOnline: boolean;
  uploadProgress: number;
  onResume: () => void;
  onDelete: () => void;
  onRetryFailed: () => void;
}

function SessionCard({ data, isUploading, isBlocked, isOnline, uploadProgress, onResume, onDelete, onRetryFailed }: SessionCardProps) {
  const { session, stats } = data;
  const tone = cardTone(data);
  const statusLabel = getStatusLabel(data);

  const hasFailed = stats.audioFailed > 0 || stats.strokesFailed > 0;
  const isComplete = stats.audioPending === 0 && stats.strokesPending === 0 && !hasFailed;
  const busy = isUploading || isBlocked;
  const offlineHint = !isOnline ? "Reconnect to upload" : undefined;
  const title = session.lesson.subjectName || "Untitled class";
  const subtitle = [session.lesson.className, session.lesson.topic].filter(Boolean).join(" · ");

  return (
    <motion.article
      layout
      variants={fadeUp}
      className="tc-card relative overflow-hidden"
      aria-busy={isUploading}
    >
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", TONE_RING[tone])} />

      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pb-3 pt-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", TONE_ICON[tone])}>
            {hasFailed ? <XCircle className="size-5" /> : isComplete ? <CheckCircle2 className="size-5" /> : <Upload className="size-5" />}
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-semibold text-[var(--tc-ink)]">{title}</h3>
            <p className="truncate text-xs text-[var(--tc-muted)]">
              {subtitle ? `${subtitle} · ` : ""}
              <time dateTime={session.createdAt}>{formatDate(session.createdAt)}</time>
            </p>
          </div>
        </div>
        <TcBadge tone={tone}>{statusLabel}</TcBadge>
      </div>

      <div className="grid grid-cols-2 gap-2.5 px-5 pb-4 sm:grid-cols-4">
        <Meter icon={Music} label="Audio" sent={stats.audioSent} total={stats.totalAudio} failed={stats.audioFailed} barClass="bg-[var(--tc-brand)]" />
        <Meter icon={Pencil} label="Board" sent={stats.strokesSent} total={stats.totalStrokes} failed={stats.strokesFailed} barClass="bg-violet-500" />
        <Fact icon={Clock} label="Length" value={formatDuration(session.recording.totalDurationMs)} />
        <Fact icon={HardDrive} label="Size" value={formatBytes(stats.totalSizeBytes)} hint={`${formatBytes(stats.uploadedSizeBytes)} uploaded`} />
      </div>

      <AnimatePresence initial={false}>
        {isUploading && (
          <motion.div
            key="progress"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden px-5"
          >
            <div className="pb-4">
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-[var(--tc-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="size-3.5 animate-spin text-[var(--tc-brand)]" />
                  Uploading — keep this tab open
                </span>
                <span className="tc-num" aria-live="polite">{uploadProgress}%</span>
              </div>
              <div
                role="progressbar"
                aria-label="Upload progress"
                aria-valuenow={uploadProgress}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2 overflow-hidden rounded-full bg-[var(--tc-line)]"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[var(--tc-brand)] to-[var(--tc-glow)] transition-[width] duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--tc-line)] bg-[var(--tc-sunken)]/60 px-5 py-3">
        <button
          type="button"
          onClick={onDelete}
          disabled={busy}
          className={cn(tcBtn.ghost, tcBtn.sm, "text-[var(--tc-muted)] hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50")}
        >
          <Trash2 className="size-3.5" />
          Delete
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {offlineHint && !isUploading && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--tc-subtle)]">
              <WifiOff className="size-3.5" />
              {offlineHint}
            </span>
          )}
          {hasFailed && (
            <button
              type="button"
              onClick={onRetryFailed}
              disabled={busy || !isOnline}
              className={cn(tcBtn.secondary, tcBtn.sm, "border-rose-200 text-rose-600 hover:border-rose-300 hover:text-rose-700")}
            >
              <RefreshCw className="size-3.5" />
              Retry failed
            </button>
          )}
          {!hasFailed && (
            <button
              type="button"
              onClick={onResume}
              disabled={busy || !isOnline}
              className={cn(isComplete ? tcBtn.accent : tcBtn.primary, tcBtn.sm, "h-9 px-4")}
            >
              {isUploading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Uploading…
                </>
              ) : isComplete ? (
                <>
                  <Send className="size-3.5" />
                  Publish
                </>
              ) : (
                <>
                  <Play className="size-3.5" />
                  Resume upload
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </motion.article>
  );
}

// ── Main Page Component ──────────────────────────────────────────────────────

const PendingUploads = () => {
  const navigate = useNavigate();
  const { user } = useAuthContext();
  const [sessions, setSessions] = useState<SessionUploadStats[]>([]);
  const [loading, setLoading] = useState(true);
  const isOnline = useOnlineStatus();
  const [uploadingSessionId, setUploadingSessionId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SessionUploadStats | null>(null);
  const { refresh: refreshShellBadge } = usePendingUploads();

  const { uploadSession, state: uploadState, reset: resetUpload } = useSessionUpload();

  // Load sessions with pending uploads
  const loadSessions = useCallback(async () => {
    if (!user?.id && !user?.emailAddress) {
      setSessions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const allSessions = await getAllSessions();

      // Scope sessions to the currently logged-in teacher on shared browsers/devices.
      const userSessions = allSessions.filter((s) => {
        const byId = !!user?.id && s.teacher?.id === user.id;
        const byEmail = !!user?.emailAddress && s.teacher?.email === user.emailAddress;
        return byId || byEmail;
      });

      // Filter sessions that need upload (not published, has data)
      const pendingSessions = userSessions.filter(
        (s) => s.status !== "published" && (s.totalAudioChunks > 0 || s.totalStrokeBatches > 0)
      );

      // Load chunk data for each session
      const sessionsWithStats: SessionUploadStats[] = await Promise.all(
        pendingSessions.map(async (session) => {
          const audioChunks = await getAudioChunksBySession(session.id);
          const strokeBatches = await getStrokeBatchesBySession(session.id);

          const audioSent = audioChunks.filter((c) => c.syncStatus === "sent").length;
          const audioPending = audioChunks.filter((c) => c.syncStatus === "pending").length;
          const audioFailed = audioChunks.filter((c) => c.syncStatus === "failed").length;

          const strokesSent = strokeBatches.filter((b) => b.syncStatus === "sent").length;
          const strokesPending = strokeBatches.filter((b) => b.syncStatus === "pending").length;
          const strokesFailed = strokeBatches.filter((b) => b.syncStatus === "failed").length;

          const totalSizeBytes = audioChunks.reduce((sum, c) => sum + c.sizeBytes, 0) +
            strokeBatches.reduce((sum, b) => sum + b.sizeBytes, 0);

          const uploadedSizeBytes = audioChunks
            .filter((c) => c.syncStatus === "sent")
            .reduce((sum, c) => sum + c.sizeBytes, 0) +
            strokeBatches
              .filter((b) => b.syncStatus === "sent")
              .reduce((sum, b) => sum + b.sizeBytes, 0);

          return {
            session,
            audioChunks,
            strokeBatches,
            stats: {
              totalAudio: audioChunks.length,
              audioSent,
              audioPending,
              audioFailed,
              totalStrokes: strokeBatches.length,
              strokesSent,
              strokesPending,
              strokesFailed,
              totalSizeBytes,
              uploadedSizeBytes,
            },
          };
        })
      );

      // Sort by most recent first
      sessionsWithStats.sort(
        (a, b) => new Date(b.session.createdAt).getTime() - new Date(a.session.createdAt).getTime()
      );

      setSessions(sessionsWithStats);
      void refreshShellBadge();
    } catch (err) {
      console.error("Failed to load sessions:", err);
      toast.error("Failed to load pending uploads");
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.emailAddress, refreshShellBadge]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  // Handle resume upload
  const handleResumeUpload = async (sessionId: string) => {
    if (!isOnline) {
      toast.error("No internet connection");
      return;
    }

    setUploadingSessionId(sessionId);
    resetUpload();

    try {
      const results = await uploadSession(sessionId, { concurrency: 2 });

      if (results.success) {
        // Submit manifest
        const sessionData = sessions.find((s) => s.session.id === sessionId);
        if (sessionData) {
          const manifest = buildManifestFromResults(sessionData.session, results);
          await boardSessionService.submitManifest(sessionId, manifest);
          toast.success("Upload complete! Lesson published.");
        }
      } else {
        toast.error(`Upload incomplete: ${results.errors.length} errors`);
      }

      // Reload sessions to reflect new status
      await loadSessions();
    } catch (err) {
      console.error("Upload failed:", err);
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingSessionId(null);
    }
  };

  // Handle delete session
  const handleDeleteSession = async (sessionId: string) => {
    try {
      await cleanupEntireSession(sessionId);
      toast.success("Recording deleted from this device");
      await loadSessions();
    } catch (err) {
      console.error("Delete failed:", err);
      toast.error("Failed to delete session");
    }
  };

  // Handle retry failed
  const handleRetryFailed = async (sessionId: string) => {
    // The upload hook already handles retrying failed items
    await handleResumeUpload(sessionId);
  };

  // Build manifest from upload results
  // Note: Stroke batches are uploaded to MongoDB separately via submitBatch endpoint
  // The manifest references them by session-scoped batch ID (sessionId_batchIndex)
  const buildManifestFromResults = (session: LocalSession, results: UploadResults) => {
    const { audioUrls, strokeBatches } = results;

    return {
      version: "2.0" as const,
      // Marks normalized-coordinate recordings + their aspect ratio (utils/board-space.ts).
      ...manifestCoordFields(session.recording),
      session: {
        id: session.id,
        lessonId: session.lessonId,
        schoolId: session.schoolId,
        recordedAt: session.recording.startedAt,
        publishedAt: new Date().toISOString(),
        teacher: { id: session.teacher.id, name: session.teacher.name },
      },
      lesson: {
        topic: session.lesson.topic,
        subTopic: session.lesson.subTopic,
        aim: session.lesson.aim,
        subject: { id: session.lesson.subjectId, name: session.lesson.subjectName },
        classroom: { id: session.lesson.classroomId, name: session.lesson.className },
      },
      stats: {
        totalDurationMs: session.recording.totalDurationMs,
        totalDurationFormatted: formatDuration(session.recording.totalDurationMs),
        chunkCount: audioUrls.length,
        chunkDurationMs: 60000,        // Upload batch size (60s)
        seekGranularityMs: 10000,      // Seeking granularity (10s) - for player skip controls
        totalAudioSizeBytes: audioUrls.length * 150000,
        totalStrokeCount: strokeBatches.length,
        boardCount: 1,
        strokeBatchCount: strokeBatches.length,
      },
      // Audio chunks (Cloudinary URLs) - 60s (1-minute) each
      chunks: audioUrls.map((audio, idx) => {
        const chunkStart = idx * 60000;
        const chunkEnd = (idx + 1) * 60000;
        const events: Array<{ type: string; timestampMs: number; mediaAssetId: string }> = [];

        // Show events: chunk where showMs falls
        session.mediaEvents.forEach(e => {
          const ms = e.showMs ?? 0;
          if (ms >= chunkStart && ms < chunkEnd) {
            events.push({ type: 'media:show', timestampMs: ms, mediaAssetId: e.id });
          }
        });

        // Hide events: chunk where closedMs falls (may differ from show chunk)
        session.mediaEvents.forEach(e => {
          const closedMs = e.closedMs;
          if (typeof closedMs === 'number' && closedMs > 0 &&
              closedMs >= chunkStart && closedMs < chunkEnd) {
            events.push({ type: 'media:hide', timestampMs: closedMs, mediaAssetId: e.id });
          }
        });

        events.sort((a, b) => a.timestampMs - b.timestampMs);

        return {
          index: audio.chunkIndex,
          startMs: chunkStart,
          endMs: chunkEnd,
          audio: {
            url: audio.url,
            mediaId: audio.mediaId,
            sizeBytes: 150000,
            durationMs: 60000,
          },
          events,
        };
      }),
      // Stroke batches (stored in MongoDB, referenced by index key)
      strokeBatches: strokeBatches.map((batch) => ({
        id: batch.id,
        batchIndex: batch.batchIndex,
        indexKey: batch.indexKey, // sessionId_batchIndex
        startMs: batch.batchIndex * 60000, // 1-minute batches
        endMs: (batch.batchIndex + 1) * 60000,
        strokeCount: 0, // Will be populated from local data if needed
        sizeBytes: 5000, // Approximate
      })),
      mediaAssets: session.mediaEvents.map((m) => ({
        id: m.id,
        name: m.name,
        type: m.type,
        url: m.url,
      })),
      boards: [{
        index: 1,
        dimensions: manifestBoardDimensions(session.recording),
        strokeCount: strokeBatches.length,
      }],
      chapters: session.adjustments.chapters.map((c) => ({
        title: c.label,
        startMs: c.timestampMs,
        endMs: c.timestampMs,
      })),
    };
  };

  // Calculate totals
  const totalPending = sessions.reduce(
    (sum, s) => sum + s.stats.audioPending + s.stats.strokesPending,
    0
  );
  const totalFailed = sessions.reduce(
    (sum, s) => sum + s.stats.audioFailed + s.stats.strokesFailed,
    0
  );
  const totalSize = sessions.reduce((sum, s) => sum + s.stats.totalSizeBytes, 0);

  const failedSessions = sessions.filter((s) => s.stats.audioFailed + s.stats.strokesFailed > 0).length;

  return (
    <div className="mx-auto max-w-4xl">
      <TeacherPageHeader
        eyebrow="Live class"
        title="Pending uploads"
        icon={CloudUpload}
        description="Recordings saved on this device that still need to reach the server. Upload them to publish the lesson to your students."
        actions={
          <>
            <span
              className={cn(
                "inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold",
                isOnline ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-600"
              )}
              role="status"
            >
              {isOnline ? <Wifi className="size-4" /> : <WifiOff className="size-4" />}
              {isOnline ? "Online" : "Offline"}
            </span>
            <button
              type="button"
              onClick={() => void loadSessions()}
              disabled={loading || !!uploadingSessionId}
              className={tcBtn.secondary}
            >
              <RefreshCw className={cn(loading && "animate-spin")} />
              Refresh
            </button>
          </>
        }
      />

      {!loading && sessions.length > 0 && (
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <TcStat label="Recordings waiting" value={sessions.length} icon={CloudUpload} tone="brand" />
          <TcStat label="Chunks pending" value={totalPending} icon={Upload} tone={totalPending > 0 ? "warn" : "neutral"} />
          <TcStat label="Chunks failed" value={totalFailed} icon={XCircle} tone={totalFailed > 0 ? "bad" : "neutral"} />
          <TcStat label="On this device" value={formatBytes(totalSize)} icon={HardDrive} />
        </div>
      )}

      {!loading && (totalPending > 0 || totalFailed > 0) && (
        <div
          role="status"
          className={cn(
            "mb-5 flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm",
            totalFailed > 0 ? "border-rose-200 bg-rose-50 text-rose-700" : "border-amber-200 bg-amber-50 text-amber-800"
          )}
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p>
            {totalFailed > 0
              ? `${failedSessions} recording${failedSessions === 1 ? " has" : "s have"} failed chunks. Retry when your connection is stable — nothing is lost until you delete it.`
              : "Uploads resume from where they stopped. Keep this tab open while a recording uploads."}
            {!isOnline && " You're offline right now, so uploads are paused."}
          </p>
        </div>
      )}

      {loading ? (
        <div className="tc-card p-5" aria-busy>
          <TcSkeletonRows rows={3} />
        </div>
      ) : sessions.length === 0 ? (
        <div className="tc-card">
          <TcEmpty
            icon={CheckCircle2}
            title="All caught up"
            hint="Every class you recorded on this device has been uploaded. New recordings appear here if the upload is interrupted."
            action={
              <button type="button" onClick={() => navigate("/teacher")} className={tcBtn.primary}>
                Go to dashboard
                <ChevronRight />
              </button>
            }
          />
        </div>
      ) : (
        <motion.div variants={stagger(0.06)} initial="hidden" animate="show" className="space-y-4">
          <AnimatePresence initial={false}>
            {sessions.map((sessionData) => (
              <SessionCard
                key={sessionData.session.id}
                data={sessionData}
                isUploading={uploadingSessionId === sessionData.session.id}
                isBlocked={!!uploadingSessionId && uploadingSessionId !== sessionData.session.id}
                isOnline={isOnline}
                uploadProgress={uploadingSessionId === sessionData.session.id ? uploadState.overallProgress : 0}
                onResume={() => handleResumeUpload(sessionData.session.id)}
                onDelete={() => setDeleteTarget(sessionData)}
                onRetryFailed={() => handleRetryFailed(sessionData.session.id)}
              />
            ))}
          </AnimatePresence>
        </motion.div>
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this recording?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.session.lesson.subjectName || "This class"} ({deleteTarget ? formatBytes(deleteTarget.stats.totalSizeBytes) : ""}) will be
              removed from this device. Anything not yet uploaded is lost, and this can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleteTarget) void handleDeleteSession(deleteTarget.session.id);
                setDeleteTarget(null);
              }}
            >
              Delete recording
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default PendingUploads;
