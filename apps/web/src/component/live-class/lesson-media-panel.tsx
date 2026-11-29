import { useCallback, useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { Popover, PopoverContent, PopoverTrigger, PopoverClose, Button, Dialog, DialogContent, DialogTitle } from "@bluethub/ui-kit";
import { Image as ImageIcon, FileText, Video, X, FolderOpen, Loader2, Radio, RefreshCw, AlertTriangle, Volume2 } from "lucide-react";
import { lessonService, type LessonMediaDto } from "@/services/lesson";
import type { LiveClassMedia } from "@/services/live-class";
import { encodeMediaMessage, decodeMediaMessage, type MediaDataMessage } from "@/utils/live-media-data-channel";
import { warmLiveClassMediaCache, type MediaDownloadState } from "@/utils/lesson-media-cache";
import PdfScrollViewer from "@/component/pdf-scroll-viewer";

/** The LiveKit "media" topic surface this panel needs — structurally
 * satisfied by `useLiveClassAudio()`'s return value, passed straight
 * through like `BoardDataChannel` is for the board. Independent of that
 * channel; sharing the one `Room` connection is just a convenience. */
export interface MediaDataChannel {
  sendMediaData: (bytes: Uint8Array, destinationIdentities?: string[]) => void;
  onMediaData: (handler: (payload: Uint8Array, senderId: string) => void) => () => void;
  onParticipantConnected: (handler: (identity: string) => void) => () => void;
}

/** Internal shape both media sources get normalized into — `LessonMediaDto`
 * (teacher-only `GET api/lessons/{id}/class`) and `LiveClassMedia` (off the
 * live class itself) use different field names for the same things. */
interface PanelMediaItem {
  id: string;
  fileName: string;
  mediaType: string;
  fileExtension: string;
  url: string;
  displayOrder: number;
}

const fromLessonMedia = (m: LessonMediaDto): PanelMediaItem => ({
  id: m.id,
  fileName: m.originalFileName,
  mediaType: m.mediaType,
  fileExtension: m.fileExtension,
  url: m.cloudinaryUrl,
  displayOrder: m.displayOrder,
});

const fromLiveClassMedia = (m: LiveClassMedia): PanelMediaItem => ({
  id: m.id,
  fileName: m.name,
  mediaType: m.mediaType,
  fileExtension: m.fileExtension,
  url: m.url,
  displayOrder: m.displayOrder,
});

interface LessonMediaPanelProps {
  /** Teacher fallback only: fetches `GET api/lessons/{id}/class` when no
   * `media` list was supplied. That endpoint is teacher-only and returns 403
   * for a student token by design — never pass this for a student. */
  lessonId?: string;
  /** The live class's own media list (join response / `GET api/live-class`),
   * used by both sides so the teacher and students always see the exact
   * same files and ids. Every file is pre-downloaded into the Cache API as
   * soon as this is supplied. The backend sends `null`, not `[]`, when
   * nothing's attached. */
  media?: LiveClassMedia[] | null;
  /** Required whenever `media` is supplied — scopes the local Cache API
   * entries so files from different classes never collide. */
  liveClassId?: string;
  /** Teacher: a "Media" button to browse and show files to the class.
   * Student: no button at all — files appear only while the teacher is
   * showing one, and close when the teacher closes them. */
  isTeacher?: boolean;
  /** The teacher's LiveKit identity — students only trust media-sync
   * messages from this sender, same rule `LiveBoard` applies to strokes. */
  teacherId?: string;
  /** LiveKit data-channel surface for the "media" topic. */
  mediaChannel?: MediaDataChannel;
}

type MediaKind = "image" | "video" | "pdf";

const resolveKind = (mediaType: string, ext: string): MediaKind => {
  const mt = (mediaType ?? "").toLowerCase();
  const e = (ext ?? "").toLowerCase().replace(/^\./, "");
  if (mt.includes("video") || ["mp4", "webm", "mov", "m4v"].includes(e)) return "video";
  if (mt.includes("image") || ["jpg", "jpeg", "png", "gif", "webp", "svg"].includes(e)) return "image";
  return "pdf";
};

/** How often the teacher re-sends video position while playing, so students
 * that drifted (slow network, a stall) snap back. */
const VIDEO_HEARTBEAT_MS = 4000;

// ── Media list + background download (shared by both sides) ─────────────────

function useMediaList(lessonId: string | undefined, mediaProp: LiveClassMedia[] | null | undefined, liveClassId?: string) {
  const fetchFromLesson = !mediaProp && !!lessonId;
  const [media, setMedia] = useState<PanelMediaItem[]>([]);
  const [loading, setLoading] = useState(fetchFromLesson);
  const [mediaError, setMediaError] = useState(false);
  /** Per-file Cache API warm-up state, keyed by media id. Absent === still in
   * flight (or, for a lesson-fetched list, never attempted). */
  const [downloadState, setDownloadState] = useState<Record<string, MediaDownloadState>>({});
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const blobUrlsRef = useRef<Record<string, string>>({});

  const loadFromLesson = useCallback(() => {
    if (!fetchFromLesson || !lessonId) return () => {};
    let cancelled = false;
    setLoading(true);
    setMediaError(false);
    lessonService
      .getLessonForClass(lessonId)
      .then((res) => {
        if (!cancelled) setMedia((res.data.data?.media ?? []).map(fromLessonMedia));
      })
      .catch(() => {
        if (cancelled) return;
        setMedia([]);
        setMediaError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchFromLesson, lessonId]);

  useEffect(() => loadFromLesson(), [loadFromLesson]);

  useEffect(() => {
    if (!mediaProp) return;
    const items = mediaProp.slice().sort((a, b) => a.displayOrder - b.displayOrder).map(fromLiveClassMedia);
    setMedia(items);
    setLoading(false);
    setDownloadState({});

    if (!liveClassId || items.length === 0) return;
    void warmLiveClassMediaCache(
      liveClassId,
      items.map((m) => ({ id: m.id, url: m.url })),
      (mediaId, state, blobUrl) => {
        setDownloadState((prev) => ({ ...prev, [mediaId]: state }));
        if (blobUrl) {
          blobUrlsRef.current[mediaId] = blobUrl;
          setBlobUrls((prev) => ({ ...prev, [mediaId]: blobUrl }));
        }
      }
    );
  }, [mediaProp, liveClassId]);

  // Blob URLs only live for this one room session.
  useEffect(() => {
    return () => {
      Object.values(blobUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  return {
    media,
    loading,
    mediaError,
    reload: loadFromLesson,
    downloadState,
    blobUrls,
    blobUrlsRef,
    prefetched: !!mediaProp,
  };
}

// ── Entry point ─────────────────────────────────────────────────────────────

export default function LessonMediaPanel(props: LessonMediaPanelProps) {
  return props.isTeacher ? <TeacherMediaPanel {...props} /> : <StudentMediaViewer {...props} />;
}

// ── Teacher: browse + show to class ─────────────────────────────────────────

function TeacherMediaPanel({ lessonId, media: mediaProp, liveClassId, mediaChannel }: LessonMediaPanelProps) {
  const { media, loading, mediaError, reload, downloadState, blobUrlsRef, prefetched } = useMediaList(
    lessonId,
    mediaProp,
    liveClassId
  );
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<PanelMediaItem | null>(null);
  /** Source picked once when a file opens — the cached copy if it's already
   * downloaded, else the remote URL — and never swapped mid-view (swapping a
   * playing video's src would restart it). */
  const [activeSrc, setActiveSrc] = useState("");
  const [pdfPage, setPdfPage] = useState(1);

  const channelRef = useRef(mediaChannel);
  channelRef.current = mediaChannel;
  const send = useCallback((msg: MediaDataMessage, to?: string[]) => {
    channelRef.current?.sendMediaData(encodeMediaMessage(msg), to);
  }, []);

  /** Latest broadcast state, for late joiners. */
  const stateRef = useRef<{
    activeId: string | null;
    page: number;
    video: { playing: boolean; time: number; at: number } | null;
  }>({ activeId: null, page: 1, video: null });

  const openItem = (item: PanelMediaItem) => {
    setActiveSrc(blobUrlsRef.current[item.id] ?? item.url);
    setPdfPage(1);
    setActive(item);
    setOpen(false);
  };

  // Viewing a file in this panel === showing it to the class; closing it
  // closes it for everyone.
  const activeId = active?.id ?? null;
  useEffect(() => {
    stateRef.current = { activeId, page: 1, video: null };
    send(activeId ? { t: "open", mediaId: activeId } : { t: "close" });
  }, [activeId, send]);

  useEffect(() => {
    if (!activeId) return;
    if (stateRef.current.page === pdfPage) return;
    stateRef.current.page = pdfPage;
    send({ t: "page", mediaId: activeId, page: pdfPage });
  }, [activeId, pdfPage, send]);

  // Someone joined mid-class — tell just them what's on screen right now.
  const onParticipantConnected = mediaChannel?.onParticipantConnected;
  useEffect(() => {
    if (!onParticipantConnected) return;
    return onParticipantConnected((identity) => {
      const { activeId: id, page, video } = stateRef.current;
      if (!id) {
        send({ t: "close" }, [identity]);
        return;
      }
      send({ t: "open", mediaId: id }, [identity]);
      if (page > 1) send({ t: "page", mediaId: id, page }, [identity]);
      if (video) {
        const time = video.playing ? video.time + (Date.now() - video.at) / 1000 : video.time;
        send({ t: "video", mediaId: id, playing: video.playing, time }, [identity]);
      }
    });
  }, [onParticipantConnected, send]);

  const reportVideo = useCallback(
    (el: HTMLVideoElement) => {
      if (!activeId) return;
      const playing = !el.paused && !el.ended;
      stateRef.current.video = { playing, time: el.currentTime, at: Date.now() };
      send({ t: "video", mediaId: activeId, playing, time: el.currentTime });
    },
    [activeId, send]
  );

  const kind = active ? resolveKind(active.mediaType, active.fileExtension) : null;

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            size="sm"
            variant="outline"
            title="Lesson media"
            aria-label="Lesson media"
            className="relative h-8 shrink-0 gap-1.5 px-2.5"
          >
            <FolderOpen className="size-4" />
            <span className="hidden sm:inline">Media{media.length > 0 ? ` (${media.length})` : ""}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="bottom"
          align="end"
          className="w-[min(20rem,calc(100vw-1.5rem))] overflow-hidden rounded-lg border border-gray-200 p-0 shadow-lg"
        >
          <div className="flex items-center justify-between bg-gradient-to-r from-blue-500 to-blue-600 p-3">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
              <FolderOpen className="size-4" /> Lesson media
            </h4>
            <PopoverClose className="rounded-full p-1 text-white/90 hover:bg-white/20">
              <X className="size-4" />
            </PopoverClose>
          </div>

          {loading ? (
            <div className="p-6 text-center text-xs text-gray-400">Loading…</div>
          ) : mediaError ? (
            <div className="p-6 text-center text-xs text-gray-400">
              <p className="mb-2">Couldn't load this lesson's media.</p>
              <Button size="sm" variant="outline" onClick={reload} className="gap-1.5">
                <RefreshCw className="size-3.5" /> Retry
              </Button>
            </div>
          ) : media.length === 0 ? (
            <div className="p-6 text-center text-xs text-gray-400">No media attached to this lesson yet.</div>
          ) : (
            <div className="max-h-80 space-y-1 overflow-y-auto p-2">
              <p className="px-2 pb-1 text-[11px] text-gray-400">Tap a file to show it to the class.</p>
              {media.map((m) => {
                const Icon = { image: ImageIcon, video: Video, pdf: FileText }[resolveKind(m.mediaType, m.fileExtension)];
                const state = downloadState[m.id];
                return (
                  <button
                    key={m.id}
                    onClick={() => openItem(m)}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-xs hover:bg-gray-50"
                  >
                    <Icon className="size-4 shrink-0 text-gray-400" />
                    <span className="truncate">{m.fileName}</span>
                    {state === "error" && <AlertTriangle className="ml-auto size-3.5 shrink-0 text-amber-500" />}
                    {prefetched && state === undefined && (
                      <Loader2 className="ml-auto size-3.5 shrink-0 animate-spin text-gray-300" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </PopoverContent>
      </Popover>

      <Dialog open={!!active} onOpenChange={(next) => !next && setActive(null)}>
        <MediaDialogContent
          fileName={active?.fileName ?? ""}
          badge={
            mediaChannel ? (
              <>
                <Radio className="size-3" /> Showing to class
              </>
            ) : null
          }
          closable
        >
          {active && kind === "image" && <MediaImage src={activeSrc} alt={active.fileName} />}
          {active && kind === "video" && (
            <TeacherVideo key={active.id} src={activeSrc} remoteUrl={active.url} onReport={reportVideo} />
          )}
          {active && kind === "pdf" && (
            <div className="h-full overflow-hidden rounded border border-gray-200 bg-white">
              <PdfScrollViewer fileUrl={activeSrc} mode="live" onPageChange={setPdfPage} />
            </div>
          )}
        </MediaDialogContent>
      </Dialog>
    </>
  );
}

function TeacherVideo({
  src: initialSrc,
  remoteUrl,
  onReport,
}: {
  src: string;
  remoteUrl: string;
  onReport: (el: HTMLVideoElement) => void;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [src, setSrc] = useState(initialSrc);
  const [failed, setFailed] = useState(false);

  // A local copy that won't play gets one retry straight from the server;
  // if that fails too, say so instead of leaving an empty black box.
  const handleError = () => {
    if (src !== remoteUrl) setSrc(remoteUrl);
    else setFailed(true);
  };

  // Heartbeat while playing so students that drifted snap back in line.
  useEffect(() => {
    const id = setInterval(() => {
      const el = ref.current;
      if (el && !el.paused && !el.ended) onReport(el);
    }, VIDEO_HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [onReport]);

  const report = (e: SyntheticEvent<HTMLVideoElement>) => onReport(e.currentTarget);

  if (failed) {
    return (
      <CenteredNote>
        <AlertTriangle className="size-6 text-amber-500" />
        This video couldn't be played here.
        <a href={remoteUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-blue-600 underline">
          Open it in a new tab
        </a>
      </CenteredNote>
    );
  }

  return (
    <video
      ref={ref}
      src={src}
      controls
      playsInline
      preload="auto"
      onError={handleError}
      onPlay={report}
      onPause={report}
      onSeeked={report}
      onEnded={report}
      className="mx-auto h-full max-h-full w-auto max-w-full rounded bg-black"
    />
  );
}

// ── Student: view-only, driven entirely by the teacher ──────────────────────

interface VideoSync {
  playing: boolean;
  time: number;
  receivedAt: number;
}

function StudentMediaViewer({ media: mediaProp, liveClassId, teacherId, mediaChannel }: LessonMediaPanelProps) {
  const { media, blobUrlsRef } = useMediaList(undefined, mediaProp, liveClassId);
  /** The file the teacher is showing, or null once they close it. */
  const [presentedId, setPresentedId] = useState<string | null>(null);
  const presentedIdRef = useRef<string | null>(null);
  const [page, setPage] = useState(1);
  const [videoSync, setVideoSync] = useState<VideoSync | null>(null);

  const onMediaData = mediaChannel?.onMediaData;
  useEffect(() => {
    if (!onMediaData || !teacherId) return;
    return onMediaData((payload, senderId) => {
      if (senderId !== teacherId) return; // the actual security rule — LiveKit doesn't enforce this
      const msg = decodeMediaMessage(payload);
      if (!msg) return;
      switch (msg.t) {
        case "close":
          presentedIdRef.current = null;
          setPresentedId(null);
          setVideoSync(null);
          return;
        case "open":
          if (presentedIdRef.current === msg.mediaId) return; // repeat / catch-up for what's already up
          presentedIdRef.current = msg.mediaId;
          setPresentedId(msg.mediaId);
          setPage(1);
          setVideoSync(null);
          return;
        case "page":
          if (msg.mediaId === presentedIdRef.current) setPage(msg.page);
          return;
        case "video":
          if (msg.mediaId === presentedIdRef.current) {
            setVideoSync({ playing: msg.playing, time: msg.time, receivedAt: Date.now() });
          }
          return;
        default:
          return; // "presenter" is handled by the room, not here
      }
    });
  }, [onMediaData, teacherId]);

  const active = presentedId ? (media.find((m) => m.id === presentedId) ?? null) : null;
  // Never wait for the background download: use the local copy if it has
  // already finished, otherwise stream the file from the server (like the
  // teacher does). Waiting on a whole video to download first is what kept
  // big videos stuck on "Preparing…" for students on mobile data. Picked
  // once per file and never swapped — swapping a playing video's src or an
  // open PDF's file would restart it.
  const srcRef = useRef<{ id: string; src: string } | null>(null);
  if (active && srcRef.current?.id !== active.id) {
    srcRef.current = { id: active.id, src: blobUrlsRef.current[active.id] ?? active.url };
  }
  const src = active ? (srcRef.current?.src ?? active.url) : "";
  const kind = active ? resolveKind(active.mediaType, active.fileExtension) : null;

  return (
    // Students can't open or close anything: no trigger, no close button,
    // and Escape / tapping outside do nothing. It goes away when the teacher
    // closes it.
    <Dialog open={!!presentedId}>
      <MediaDialogContent
        fileName={active?.fileName ?? "Lesson media"}
        badge={
          <>
            <Radio className="size-3" /> Teacher is showing this
          </>
        }
      >
        {!active ? (
          <CenteredNote>
            <Loader2 className="size-6 animate-spin" />
            Your teacher is showing a file that isn't in this class's media list.
          </CenteredNote>
        ) : kind === "image" ? (
          <MediaImage src={src} alt={active.fileName} />
        ) : kind === "video" ? (
          <FollowerVideo key={active.id} src={src} sync={videoSync} />
        ) : (
          <div className="h-full overflow-hidden rounded border border-gray-200 bg-white">
            <PdfScrollViewer fileUrl={src} mode="replay" controlledPage={page} />
          </div>
        )}
      </MediaDialogContent>
    </Dialog>
  );
}

/** Mirrors the teacher's player: no controls of its own. Starts with sound
 * when the browser allows it, else muted with a "tap for sound" button. */
function FollowerVideo({ src, sync }: { src: string; sync: VideoSync | null }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [needsSoundTap, setNeedsSoundTap] = useState(false);

  const apply = useCallback(() => {
    const el = ref.current;
    if (!el || !sync) return;
    const target = sync.playing ? sync.time + (Date.now() - sync.receivedAt) / 1000 : sync.time;
    if (Math.abs(el.currentTime - target) > (sync.playing ? 1 : 0.25)) {
      try {
        el.currentTime = target;
      } catch {
        // not seekable yet — `loadedmetadata` re-applies
      }
    }
    if (sync.playing && el.paused) {
      el.play().catch(() => {
        el.muted = true;
        setNeedsSoundTap(true);
        void el.play().catch(() => {});
      });
    } else if (!sync.playing && !el.paused) {
      el.pause();
    }
  }, [sync]);

  useEffect(() => apply(), [apply]);

  return (
    <div className="relative flex h-full items-center justify-center">
      <video
        ref={ref}
        src={src}
        playsInline
        preload="auto"
        disablePictureInPicture
        onLoadedMetadata={apply}
        className="pointer-events-none mx-auto h-full max-h-full w-auto max-w-full rounded bg-black"
      />
      {needsSoundTap && (
        <button
          type="button"
          onClick={() => {
            const el = ref.current;
            if (el) el.muted = false;
            setNeedsSoundTap(false);
          }}
          className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow"
        >
          <Volume2 className="size-4" /> Tap for sound
        </button>
      )}
    </div>
  );
}

// ── Shared viewer chrome ────────────────────────────────────────────────────

function MediaDialogContent({
  fileName,
  badge,
  closable = false,
  children,
}: {
  fileName: string;
  badge: ReactNode;
  closable?: boolean;
  children: ReactNode;
}) {
  const block = closable ? undefined : (e: Event) => e.preventDefault();
  return (
    <DialogContent
      showCloseButton={closable}
      onEscapeKeyDown={block}
      onPointerDownOutside={block}
      onInteractOutside={block}
      aria-describedby={undefined}
      className="flex h-[92dvh] w-[96vw] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
    >
      <div
        className={`flex items-center justify-between gap-3 border-b bg-gray-50 px-4 py-2.5 ${closable ? "pr-12" : ""}`}
      >
        <DialogTitle className="truncate text-sm font-medium text-gray-700">{fileName}</DialogTitle>
        {badge && (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600">
            {badge}
          </span>
        )}
      </div>
      {/* overflow-hidden: the PDF viewer owns its own scroll container, which
          the page-sync code drives directly via scrollTop — a second
          scrollable ancestor here would swallow that. */}
      <div className="min-h-0 flex-1 overflow-hidden bg-gray-100 p-2 sm:p-3">{children}</div>
    </DialogContent>
  );
}

function MediaImage({ src, alt }: { src: string; alt: string }) {
  return <img src={src} alt={alt} className="mx-auto h-full max-h-full w-auto max-w-full rounded object-contain" />;
}

function CenteredNote({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-gray-500">
      {children}
    </div>
  );
}
