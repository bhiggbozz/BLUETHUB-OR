import { useCallback, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Download, Loader2, PlayCircle, Wifi, Zap } from "lucide-react";
import type { StudentPublishedLesson } from "@/services/student";
import { cn } from "@/lib/utils";
import { subjectHue } from "../component/ui/subject-visual";
import toast from "react-hot-toast";
import { markLessonWatched } from "@/utils/watched-lessons";
import boardSessionService from "@/services/board-session";
import { addAudio, addStrokes, getAudioBySession, getClassBySession, deleteBluethubClassroomDb } from "@/utils/db";
import type { AudioBatch, IActions, IBatch } from "@/utils/constant";
import type { MediaType } from "@/utils/constant";
import { LESSON_MEDIA_CACHE, buildLessonScopedCacheKey } from "@/utils/lesson-media-cache";

interface ReplayCheckpoint {
  sessionId: string;
  lessonId: string;
  totalStrokeBatches: number;
  totalAudioChunks: number;
  totalMediaAssets: number;
  downloadedStrokeBatchKeys: string[];
  downloadedAudioChunkIndexes: number[];
  downloadedMediaIds: string[];
  manifestSaved: boolean;
  completed: boolean;
  updatedAt: string;
}

interface WatchLocationState {
  sessionId?: string;
  lessonId?: string;
  /** Passed by the lesson card so this page can show what's being prepared. */
  lesson?: StudentPublishedLesson;
}

const replayCheckpointKey = (sessionId: string) => `replay.download.checkpoint.${sessionId}`;

const toMmSs = (ms: number): string => {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mm = Math.floor(totalSec / 60)
    .toString()
    .padStart(2, "0");
  const ss = (totalSec % 60).toString().padStart(2, "0");
  return `${mm}:${ss}`;
};

const clockToMs = (value: string | null | undefined): number => {
  if (!value) return NaN;
  const parts = String(value)
    .trim()
    .split(":")
    .map((part) => Number(part));

  if (!parts.every((part) => Number.isFinite(part))) return NaN;

  if (parts.length === 2) {
    return Math.max(0, (parts[0] * 60 + parts[1]) * 1000);
  }

  if (parts.length === 3) {
    return Math.max(0, (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000);
  }

  return NaN;
};

interface ManifestChunkEvent {
  type: string;
  timestampMs: number;
  mediaAssetId?: string;
  frameIndex?: 0 | 1;
}

const buildReplayBatches = (
  manifest: NonNullable<Awaited<ReturnType<typeof boardSessionService.getManifest>>>
): IActions => {
  type ManifestMediaAsset = (typeof manifest.mediaAssets)[number];
  type ReplayMedia = {
    id: string;
    name: string;
    url: string;
    type: MediaType;
    show: string;
    showMs: number;
    frameIndex?: 0 | 1;
    pdfPages?: ManifestMediaAsset["pdfPages"];
    pdfScrollEvents?: ManifestMediaAsset["pdfScrollEvents"];
    playbackEvents?: ManifestMediaAsset["playbackEvents"];
  };
  const sortedChunks = [...manifest.chunks].sort((a, b) => a.startMs - b.startMs);
  const batches: IBatch[] = sortedChunks.map((chunk, idx) => ({
    id: `batch-${idx}`,
    startTime: toMmSs(chunk.startMs),
    endTime: toMmSs(chunk.endMs),
    hasAudio: true,
    hasBoard: true,
    mediaAction: [],
  }));

  const assetById = new Map(manifest.mediaAssets.map((asset) => [asset.id, asset] as const));
  const openMedia = new Map<string, ReplayMedia>();

  const attachMediaToBatch = (media: ReplayMedia & {
    closed: string;
    closedMs: number;
  }) => {
    const idx = sortedChunks.findIndex(
      (chunk) => media.showMs >= chunk.startMs && media.showMs < chunk.endMs
    );
    const batchIndex = idx >= 0 ? idx : Math.max(0, sortedChunks.length - 1);
    batches[batchIndex].mediaAction = [...(batches[batchIndex].mediaAction ?? []), media];
  };

  // If the manifest stores event timestamps as absolute wall-clock ms (same
  // format as stroke.timestamp), convert them to session-relative ms before use.
  const sessionStartWallMs = manifest.session?.recordedAt
    ? new Date(manifest.session.recordedAt).getTime()
    : 0;
  // Timestamps above this threshold (year 2001+) are treated as absolute.
  const ABSOLUTE_TS_THRESHOLD_MS = 1_000_000_000_000;
  const toRelativeMs = (rawMs: number): number => {
    if (sessionStartWallMs > 0 && rawMs > ABSOLUTE_TS_THRESHOLD_MS) {
      return Math.max(0, rawMs - sessionStartWallMs);
    }
    return Math.max(0, rawMs);
  };

  for (const chunk of sortedChunks) {
    const events = ((chunk.events as ManifestChunkEvent[] | undefined) ?? [])
      .filter((event) => Number.isFinite(event.timestampMs))
      .sort((a, b) => a.timestampMs - b.timestampMs);

    for (const event of events) {
      if (!event.mediaAssetId) continue;
      const asset = assetById.get(event.mediaAssetId);
      if (!asset) continue;

      const relativeMs = toRelativeMs(event.timestampMs);

      if (event.type === "media:show") {
        openMedia.set(event.mediaAssetId, {
          id: asset.id,
          name: asset.name,
          url: asset.url,
          type: asset.type as MediaType,
          show: toMmSs(relativeMs),
          showMs: relativeMs,
          frameIndex: event.frameIndex,
          // Without these, a PDF/video shows but never advances its page,
          // scroll position, or play state during replay — it just sits
          // static wherever it opens (see resolvePdfPage/resolvePdfScrollRatio
          // in reply.tsx, which need this data on the media object itself).
          pdfPages: asset.pdfPages,
          pdfScrollEvents: asset.pdfScrollEvents,
          playbackEvents: asset.playbackEvents,
        });
        continue;
      }

      if (event.type === "media:hide") {
        const active = openMedia.get(event.mediaAssetId);
        if (!active) continue;

        attachMediaToBatch({
          ...active,
          closed: toMmSs(relativeMs),
          closedMs: relativeMs,
        });

        openMedia.delete(event.mediaAssetId);
      }
    }
  }

  const totalDurationMs = Math.max(
    manifest.stats.totalDurationMs,
    sortedChunks.length > 0 ? sortedChunks[sortedChunks.length - 1].endMs : 0
  );

  for (const active of openMedia.values()) {
    attachMediaToBatch({
      ...active,
      closed: toMmSs(totalDurationMs),
      closedMs: totalDurationMs,
    });
  }

  // Fallback: if the server didn't return any media:show events but the session
  // has media assets, show them from the session midpoint. This avoids blocking
  // the board at t=0 while still making media visible during replay.
  const hasAnyMediaEvents = batches.some((b) => (b.mediaAction?.length ?? 0) > 0);
  if (!hasAnyMediaEvents && manifest.mediaAssets.length > 0 && sortedChunks.length > 0) {
    const fallbackShowMs = Math.floor(totalDurationMs / 2);
    for (const asset of manifest.mediaAssets) {
      attachMediaToBatch({
        id: asset.id,
        name: asset.name,
        url: asset.url,
        type: asset.type as MediaType,
        show: toMmSs(fallbackShowMs),
        closed: toMmSs(totalDurationMs),
        showMs: fallbackShowMs,
        closedMs: totalDurationMs,
      });
    }
  }

  return {
    totalDuration: totalDurationMs,
    totalBatches: batches.length,
    batches,
    // Same board-scaling info student-replay passes, so this player sizes boards the same way.
    recordedBoardDimensions: manifest.boards?.find(
      (b) => (b.dimensions?.width ?? 0) > 0 && (b.dimensions?.height ?? 0) > 0
    )?.dimensions,
    coordSpace: manifest.coordSpace,
    boardAspectRatio: manifest.boardAspectRatio,
  };
};

const WatchClass = () => {
  const navigate = useNavigate();
  const { classId } = useParams();
  const location = useLocation();
  const locationState = (location.state as WatchLocationState | null) ?? null;

  const lessonId = locationState?.lessonId ?? classId ?? "";
  const sessionId = locationState?.sessionId ?? classId ?? "";

  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  // React state isn't visible synchronously across closures, so a second
  // near-simultaneous call (e.g. a rapid double-click before the button
  // re-renders to hidden) could otherwise start a second concurrent
  // download+IndexedDB-write pass for the same session.
  const isRunningRef = useRef(false);

  const checkpoint = useMemo<ReplayCheckpoint | null>(() => {
    if (!sessionId) return null;
    try {
      const raw = localStorage.getItem(replayCheckpointKey(sessionId));
      return raw ? (JSON.parse(raw) as ReplayCheckpoint) : null;
    } catch {
      return null;
    }
  }, [sessionId]);

  const writeCheckpoint = useCallback((cp: ReplayCheckpoint) => {
    localStorage.setItem(replayCheckpointKey(cp.sessionId), JSON.stringify(cp));
  }, []);

  const ensureReplayData = useCallback(async () => {
    if (!sessionId || !lessonId) {
      throw new Error("Missing lesson/session id for replay.");
    }
    if (isRunningRef.current) return;
    isRunningRef.current = true;

    setIsRunning(true);
    setProgress(0);
    setErrorMessage(null);

    // Keep previously downloaded data so repeat watch runs reuse the local
    // cache instead of re-downloading everything.
    const cachedAudio = await getAudioBySession(sessionId);
    const cachedStrokes = await getClassBySession(sessionId);

    setProgress(5);

    const manifest = await boardSessionService.getStudentManifest(sessionId);
    if (!manifest) {
      throw new Error("Replay manifest not found for this class.");
    }

    // Derive session start from the manifest's recorded-at timestamp so that
    // stroke timestamps (real wall-clock ms from the server) and audio batch
    // timestamps all share the same reference frame. Falls back to a FIXED
    // 0, not Date.now() — the manifest currently never includes session.recordedAt,
    // so a Date.now() fallback would anchor each download run to a different
    // arbitrary wall-clock moment. If a download is ever interrupted and
    // resumed later (or re-run after a partial failure), chunks fetched in
    // different runs would end up anchored to different references, scrambling
    // their relative scheduling once combined for playback. 0 is stable and
    // matches buildReplayBatches' own (already-correct) fallback above.
    const sessionStartWallMs = manifest.session?.recordedAt
      ? new Date(manifest.session.recordedAt).getTime()
      : 0;

    const replayManifest = buildReplayBatches(manifest);
    localStorage.setItem("currentBatches", JSON.stringify(replayManifest));
    localStorage.setItem("replaySessionId", sessionId);
    localStorage.setItem("sessionStartWallMs", String(sessionStartWallMs));
    localStorage.setItem("sessionStartSessionId", sessionId);
    localStorage.setItem("recordingStartTimerMs", "0");
    localStorage.setItem("recordingStartSessionId", sessionId);

    const totalItems =
      manifest.strokeBatches.length + manifest.chunks.length + manifest.mediaAssets.length + 1;

    let cp: ReplayCheckpoint = checkpoint ?? {
      sessionId,
      lessonId,
      totalStrokeBatches: manifest.strokeBatches.length,
      totalAudioChunks: manifest.chunks.length,
      totalMediaAssets: manifest.mediaAssets.length,
      downloadedStrokeBatchKeys: [],
      downloadedAudioChunkIndexes: [],
      downloadedMediaIds: [],
      manifestSaved: false,
      completed: false,
      updatedAt: new Date().toISOString(),
    };

    cp.totalStrokeBatches = manifest.strokeBatches.length;
    cp.totalAudioChunks = manifest.chunks.length;
    cp.totalMediaAssets = manifest.mediaAssets.length;
    cp.manifestSaved = true;
    cp.updatedAt = new Date().toISOString();
    writeCheckpoint(cp);

    const cachedAudioIndexes = new Set(cachedAudio.map((a) => a.batchId));
    const cachedStrokeIds = new Set(cachedStrokes.map((s) => s.id));

    let completedItems =
      (cp.manifestSaved ? 1 : 0) +
      cp.downloadedStrokeBatchKeys.length +
      cp.downloadedAudioChunkIndexes.length +
      cp.downloadedMediaIds.length;

    const updateProgress = () => {
      const pct = Math.min(100, Math.round((completedItems / Math.max(1, totalItems)) * 100));
      setProgress(pct);
    };

    updateProgress();

    // Checkpoint can become stale (for example after DB clear), so do not use
    // it as the source of truth for skipping stroke batch fetches.
    // We always fetch stroke batches and then dedupe by stroke id locally.

    for (const strokeBatchRef of manifest.strokeBatches) {
      const batch = await boardSessionService.getBatchByIndexKey(sessionId, strokeBatchRef.indexKey);
      if (!batch) continue;

      // Student payloads can occasionally contain stroke start/end clocks that
      // drift outside the batch window. Re-anchor strokes to their batch window
      // so board rendering advances with replay time and audio progression.
      const batchStartMs = Math.max(0, strokeBatchRef.startMs ?? batch.startMs ?? 0);
      const batchEndMs = Math.max(batchStartMs + 1000, strokeBatchRef.endMs ?? batch.endMs ?? batchStartMs + 60000);
      const batchWindowMs = Math.max(1000, batchEndMs - batchStartMs);

      const strokesByTimestamp = [...batch.strokes].sort(
        (a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0)
      );

      const validTimestamps = strokesByTimestamp
        .map((stroke) => stroke.timestamp)
        .filter((ts): ts is number => typeof ts === "number" && Number.isFinite(ts));

      const minTimestamp = validTimestamps.length > 0 ? Math.min(...validTimestamps) : null;
      const maxTimestamp = validTimestamps.length > 0 ? Math.max(...validTimestamps) : null;

      const normalized = strokesByTimestamp.map((stroke, index) => {
        const duration = Math.max(50, stroke.duration ?? 0);
        const providedStartMs = clockToMs(stroke.startTime);
        const startWithinBatch =
          Number.isFinite(providedStartMs) &&
          providedStartMs >= batchStartMs - 2000 &&
          providedStartMs <= batchEndMs + 2000;

        let alignedStartMs: number;
        if (startWithinBatch) {
          alignedStartMs = providedStartMs;
        } else if (
          minTimestamp !== null &&
          maxTimestamp !== null &&
          maxTimestamp > minTimestamp &&
          typeof stroke.timestamp === "number" &&
          Number.isFinite(stroke.timestamp)
        ) {
          const ratio = (stroke.timestamp - minTimestamp) / (maxTimestamp - minTimestamp);
          alignedStartMs = batchStartMs + Math.round(ratio * Math.max(0, batchWindowMs - duration));
        } else {
          const spreadRatio = index / Math.max(1, strokesByTimestamp.length - 1);
          alignedStartMs = batchStartMs + Math.round(spreadRatio * Math.max(0, batchWindowMs - duration));
        }

        alignedStartMs = Math.max(batchStartMs, Math.min(alignedStartMs, Math.max(batchStartMs, batchEndMs - duration)));

        const providedEndMs = clockToMs(stroke.endTime);
        const endFromProvided =
          Number.isFinite(providedEndMs) && providedEndMs >= alignedStartMs
            ? providedEndMs
            : alignedStartMs + duration;

        const alignedEndMs = Math.max(alignedStartMs + 50, Math.min(batchEndMs, endFromProvided));

        return {
          ...stroke,
          sessionId,
          timestamp: sessionStartWallMs + alignedStartMs,
          startTime: toMmSs(alignedStartMs),
          endTime: toMmSs(alignedEndMs),
          duration: Math.max(50, alignedEndMs - alignedStartMs),
        };
      });

      const missing = normalized.filter((stroke) => !cachedStrokeIds.has(stroke.id));
      if (missing.length > 0) {
        await addStrokes(missing);
        missing.forEach((stroke) => cachedStrokeIds.add(stroke.id));
      }

      if (!cp.downloadedStrokeBatchKeys.includes(strokeBatchRef.indexKey)) {
        cp.downloadedStrokeBatchKeys.push(strokeBatchRef.indexKey);
      }
      cp.updatedAt = new Date().toISOString();
      writeCheckpoint(cp);

      completedItems += 1;
      updateProgress();
    }


    for (const chunk of manifest.chunks) {
      // Skip only when the chunk is truly present in IndexedDB for this session.
      // Checkpoint flags alone are not reliable after local cache resets.
      if (cachedAudioIndexes.has(chunk.index)) {
        if (!cp.downloadedAudioChunkIndexes.includes(chunk.index)) {
          cp.downloadedAudioChunkIndexes.push(chunk.index);
          cp.updatedAt = new Date().toISOString();
          writeCheckpoint(cp);
        }
        continue;
      }

      // Skip chunks with no audio content (sizeBytes=0 means the server
      // uploaded nothing for this sub-segment). Without this, the player
      // would create a phantom audio batch that fails immediately in
      // onError, causing playedSessionMsRef to jump the full chunk window
      // in one frame — producing the "board rushes to 1 min" effect.
      if (chunk.audio.sizeBytes === 0) {
        cachedAudioIndexes.add(chunk.index);
        completedItems += 1;
        updateProgress();
        continue;
      }

      const audioResponse = await fetch(chunk.audio.url);
      if (!audioResponse.ok) {
        throw new Error(`Failed to download audio chunk ${chunk.index}.`);
      }

      const blob = await audioResponse.blob();
      const chunkWindowDurationMs = Math.max(1000, chunk.endMs - chunk.startMs);
      // Use the actual audio blob duration (mirrors useAudioRecorder approach).
      // Anchoring to the chunk window end causes plannedEndMs to jump to the window
      // end even when the audio file is shorter, triggering a spurious gap-fill that
      // races the timer to 1 minute.
      const actualDurationMs = Math.max(1000, chunk.audio.durationMs > 0 ? chunk.audio.durationMs : chunkWindowDurationMs);
      const audioBatch: AudioBatch = {
        id: `${sessionId}_audio_${chunk.index}`,
        type: "audio",
        sessionId,
        batchId: chunk.index,
        timestamp: sessionStartWallMs + chunk.startMs + actualDurationMs,
        blob,
        duration: actualDurationMs / 1000,
        size: chunk.audio.sizeBytes,
      };

      await addAudio(audioBatch);
      cachedAudioIndexes.add(chunk.index);

      cp.downloadedAudioChunkIndexes.push(chunk.index);
      cp.updatedAt = new Date().toISOString();
      writeCheckpoint(cp);

      completedItems += 1;
      updateProgress();
    }


    if (typeof window !== "undefined" && "caches" in window) {
      const cache = await caches.open(LESSON_MEDIA_CACHE);

      for (const media of manifest.mediaAssets) {
        if (cp.downloadedMediaIds.includes(media.id)) continue;

        const lessonScopedKey = buildLessonScopedCacheKey(lessonId, media.url);
        let response = await cache.match(lessonScopedKey);
        if (!response) {
          response = await cache.match(media.url);
        }

        if (!response) {
          const fetched = await fetch(media.url);
          if (!fetched.ok) {
            throw new Error(`Failed to download media ${media.name}.`);
          }
          await cache.put(media.url, fetched.clone());
          await cache.put(lessonScopedKey, fetched.clone());
        }

        cp.downloadedMediaIds.push(media.id);
        cp.updatedAt = new Date().toISOString();
        writeCheckpoint(cp);

        completedItems += 1;
        updateProgress();
      }
    }

    cp.completed = true;
    cp.updatedAt = new Date().toISOString();
    writeCheckpoint(cp);

    setProgress(100);
    localStorage.setItem("replaySessionId", sessionId);
  }, [checkpoint, lessonId, sessionId, writeCheckpoint]);

  const handlePrepareAndWatch = useCallback(async () => {
    try {
      await ensureReplayData();
      if (lessonId) markLessonWatched(lessonId);
      toast.success("Your class is ready.");
      navigate(`/student/recorded-class/${lessonId}/replay`, {
        state: { sessionId, lessonId },
      });
    } catch (error) {
      // Keep the real reason in the console for support; show only a friendly
      // message in the UI.
      console.error(error);

      // A missing-object-store error means the local database's schema
      // itself is incomplete (created by an old/inconsistent app version) —
      // no per-session data clear can fix that, only a full delete+recreate.
      // Do it automatically so the next tap of this same button just works,
      // instead of leaving the student permanently stuck.
      const isMissingStore =
        error instanceof Error &&
        (error.name === 'NotFoundError' || error.message.toLowerCase().includes('object store'));
      if (isMissingStore) {
        await deleteBluethubClassroomDb();
      }

      setErrorMessage(
        isMissingStore
          ? "We had to reset some local storage. Please tap \"Download & Watch\" again."
          : "We couldn't prepare this class just now. Please check your internet connection and try again."
      );
      toast.error("Couldn't prepare this class. Please try again.");
    } finally {
      isRunningRef.current = false;
      setIsRunning(false);
    }
  }, [ensureReplayData, lessonId, navigate, sessionId]);

  const lesson = locationState?.lesson;
  const title = lesson ? lesson.subTopic || lesson.topicName : "Recorded class";

  return (
    <div className="mx-auto max-w-3xl">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="mb-4 inline-flex items-center gap-1.5 rounded-full py-1 pr-2 text-sm font-medium text-[var(--st-muted)] transition-colors hover:text-[var(--st-brand-fg)]"
      >
        <ArrowLeft className="size-4" />
        Back to lessons
      </button>

      <section className="st-card overflow-hidden">
        {/* Stage */}
        <div className={cn("relative flex aspect-[16/8] items-center justify-center overflow-hidden bg-gradient-to-br text-white", lesson ? subjectHue(lesson.subjectId) : "from-[#2a36a8] to-[#4F61E8]")}>
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.25),transparent_55%)]" />
          {isRunning ? (
            <div className="relative flex flex-col items-center gap-3">
              <div className="relative size-24">
                <svg viewBox="0 0 100 100" className="size-24 -rotate-90">
                  <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="8" />
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    fill="none"
                    stroke="white"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 44}
                    strokeDashoffset={2 * Math.PI * 44 * (1 - progress / 100)}
                    style={{ transition: "stroke-dashoffset 0.3s ease" }}
                  />
                </svg>
                <span className="st-num absolute inset-0 flex items-center justify-center text-xl font-semibold">{progress}%</span>
              </div>
              <p className="text-sm font-medium text-white/90">Preparing your class…</p>
            </div>
          ) : (
            <button
              type="button"
              onClick={handlePrepareAndWatch}
              disabled={!sessionId || !lessonId}
              aria-label="Download and watch"
              className="group relative flex size-20 items-center justify-center rounded-full bg-white/25 ring-1 ring-white/50 backdrop-blur-sm transition-transform hover:scale-105 disabled:opacity-60"
            >
              <PlayCircle className="size-10" />
            </button>
          )}
        </div>

        {/* Details + action */}
        <div className="p-5 sm:p-6">
          {lesson && <p className="text-xs font-semibold text-[var(--st-brand-fg)]">{[lesson.subjectName, lesson.topicName].filter(Boolean).join(" · ")}</p>}
          <h1 className="st-display mt-0.5 text-xl font-semibold text-[var(--st-text)] first-letter:uppercase sm:text-2xl">{title}</h1>
          {lesson?.teacherName && <p className="mt-0.5 text-sm text-[var(--st-subtle)]">with {lesson.teacherName}</p>}

          {isRunning ? (
            <div className="mt-5 space-y-2" role="status" aria-live="polite">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-[var(--st-muted)]">
                  <Loader2 className="size-4 animate-spin text-[var(--st-brand-fg)]" />
                  Downloading board, audio and media
                </span>
                <span className="st-num font-semibold text-[var(--st-text)]">{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--st-brand-soft)]">
                <div className="h-full rounded-full bg-[#4F61E8] transition-all duration-300" style={{ width: `${progress}%` }} />
              </div>
              <p className="text-xs text-[var(--st-subtle)]">Keep this page open. The replay starts automatically when it's ready.</p>
            </div>
          ) : (
            <button
              type="button"
              onClick={handlePrepareAndWatch}
              disabled={!sessionId || !lessonId}
              className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#4F61E8] text-sm font-semibold text-white shadow-[0_12px_28px_-12px_rgba(79,97,232,0.9)] transition-all hover:-translate-y-0.5 hover:bg-[#3246C5] disabled:translate-y-0 disabled:opacity-60 sm:w-auto sm:px-8"
            >
              <Download className="size-4" />
              Download &amp; watch
            </button>
          )}

          {errorMessage && (
            <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <ul className="mt-6 grid gap-3 border-t border-[var(--st-line)] pt-5 text-sm sm:grid-cols-2">
            <li className="flex items-start gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]">
                <Wifi className="size-4" />
              </span>
              <span className="text-[var(--st-muted)]">The first time you watch, the class downloads to this device. A stable connection helps.</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]">
                <Zap className="size-4" />
              </span>
              <span className="text-[var(--st-muted)]">After that it opens instantly, even when you're offline.</span>
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
};

export default WatchClass;
