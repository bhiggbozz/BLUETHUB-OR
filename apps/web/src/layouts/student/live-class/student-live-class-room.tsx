import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import toast from "react-hot-toast";
import { Button } from "@bluethub/ui-kit";
import {
  ArrowLeft,
  Hand,
  Headphones,
  Loader2,
  LogOut,
  Mic,
  MicOff,
  RefreshCw,
  Video,
  Volume2,
} from "lucide-react";
import { liveClassService, type LiveClassDto, type LiveClassJoinResponse } from "@/services/live-class";
import { useAuthContext } from "@/contexts/auth-context";
import { useLiveBoardHub } from "@/hooks/useLiveBoardHub";
import { useLiveClassAudio } from "@/hooks/useLiveClassAudio";
import LiveBoard from "@/component/live-class/live-board";
import LiveStudentBoard from "@/component/live-class/live-student-board";
import ConnectionPill from "@/component/live-class/connection-pill";
import CountdownBanner from "@/component/live-class/countdown-banner";
import LessonMediaPanel from "@/component/live-class/lesson-media-panel";
import { RaisedHandsPanel } from "@/component/live-class/raised-hands";
import ClassEndedOverlay from "@/component/live-class/class-ended-overlay";
import {
  FloatingBar,
  FloatingLauncher,
  FullscreenButton,
  PresentingBanner,
  PresentingFrame,
  useExitFullscreenOnUnmount,
} from "@/component/live-class/room/floating";
import { decodeMediaMessage } from "@/utils/live-media-data-channel";
import { enterFullscreenOnTouch } from "@/utils/fullscreen";
import { useWakeLock } from "@/hooks/useWakeLock";
import { getErrorMessage } from "@/utils/errors";
import { withTimeout } from "@/utils/with-timeout";
import { warmLiveClassMediaCache } from "@/utils/lesson-media-cache";
import {
  setLiveClass,
  setJoinResponse,
  setSharedStudentId,
  setEnded,
  resetLiveClassRuntime,
} from "@/store/live-class-slice";
import type { BoardSnapshot, HandQueueEntry } from "@/services/live-board-hub";

type RoomStatus = "resolving" | "none" | "priming" | "joining" | "ready" | "ended" | "error";
type BoardTab = "teacher" | "mine" | "shared";

export default function StudentLiveClassRoom() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user } = useAuthContext();
  const { hub, status: hubStatus } = useLiveBoardHub();
  const audio = useLiveClassAudio();

  const [status, setStatus] = useState<RoomStatus>("resolving");
  const [pendingClass, setPendingClass] = useState<LiveClassDto | null>(null);
  const [liveClass, setLiveClassState] = useState<LiveClassDto | null>(null);
  const [join, setJoin] = useState<LiveClassJoinResponse | null>(null);
  const [boardSnapshot, setBoardSnapshot] = useState<BoardSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [endReason, setEndReason] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<BoardTab>("teacher");
  const [sharedStudentId, setSharedStudentIdState] = useState<string | null>(null);
  const [canSpeak, setCanSpeak] = useState(false);
  const [micEnabled, setMicEnabledUi] = useState(false);
  const [handQueue, setHandQueue] = useState<HandQueueEntry[]>([]);
  /** Countdown hit zero — the class is over even before the server's
   * ClassEnded lands, so the student's own board locks right away. */
  const [classOver, setClassOver] = useState(false);
  const joiningRef = useRef(false);
  /** Board numbers on screen — shown in the floating title chip. */
  const [teacherBoard, setTeacherBoard] = useState(1);
  const [myBoard, setMyBoard] = useState(1);
  /** Name of the student whose board the teacher is showing — sent by the
   * teacher over the data channel (the hub event only carries the id). */
  const [presenter, setPresenter] = useState<{ studentId: string; name: string } | null>(null);
  const sharedStudentIdRef = useRef<string | null>(null);
  sharedStudentIdRef.current = sharedStudentId;
  const presenterRef = useRef(presenter);
  presenterRef.current = presenter;

  // Leaving the class page (leave, end, back) drops out of full screen.
  useExitFullscreenOnUnmount();

  // Keep the screen awake from the waiting room onwards — a phone that dims
  // and locks mid-class drops the board and audio connections.
  useWakeLock(status === "priming" || status === "joining" || status === "ready");

  // Memoized against the fixed `join.serverTime`/`liveClass.startedAt`
  // rather than recomputed from `Date.now()` on every re-render of this
  // (frequently re-rendering) room — see the identical note in the
  // teacher's room for why a plain recompute silently freezes instead of
  // tracking real elapsed time.
  const serverOffsetMs = useMemo(
    () => (join ? new Date(join.serverTime).getTime() - Date.now() : 0),
    [join?.serverTime]
  );
  const startedAtMs = useMemo(
    () => (liveClass?.startedAt ? new Date(liveClass.startedAt).getTime() : Date.now()),
    [liveClass?.startedAt]
  );

  const resolveActiveClass = useCallback(async () => {
    try {
      const res = await liveClassService.getMine();
      const classes = res.data.data ?? [];
      const active = classes.find((c) => c.status === "Live") ?? classes.find((c) => c.status === "Scheduled");
      if (!active) {
        setStatus("none");
        return;
      }
      setPendingClass(active);
      setStatus("priming");
    } catch (err) {
      setError(getErrorMessage(err, "Could not check for a live class."));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void resolveActiveClass();
  }, [resolveActiveClass]);

  // While waiting for the teacher to start a Scheduled class, poll quietly
  // so the Join button lights up the moment it goes Live — no manual refresh needed.
  useEffect(() => {
    if (status !== "priming" || pendingClass?.status !== "Scheduled") return;
    const interval = setInterval(() => void resolveActiveClass(), 5000);
    return () => clearInterval(interval);
  }, [status, pendingClass?.status, resolveActiveClass]);

  // Start pulling the lesson's media into the Cache API the moment the
  // class is visible at all — don't wait for the student to join, let alone
  // for the teacher to open a file. `getMine()` already carries `media[]`,
  // so this needs no extra request.
  useEffect(() => {
    if (!pendingClass) return;
    const classMedia = pendingClass.media ?? [];
    if (classMedia.length === 0) return;
    void warmLiveClassMediaCache(
      pendingClass.id,
      classMedia.map((m) => ({ id: m.id, url: m.url }))
    );
  }, [pendingClass]);

  const handleJoin = async () => {
    if (!pendingClass || joiningRef.current) return;
    if (pendingClass.status !== "Live") {
      toast.error("Your teacher hasn't started the class yet.");
      return;
    }
    joiningRef.current = true;
    // Phones/tablets: go full screen now, while we're still inside the Join
    // tap — browsers refuse it once the awaits below have run.
    enterFullscreenOnTouch();
    setStatus("joining");
    setError(null);

    try {
      const joinRes = await liveClassService.join(pendingClass.id);
      const joinData = joinRes.data.data;
      setJoin(joinData);
      setLiveClassState(pendingClass);
      dispatch(setJoinResponse(joinData));
      dispatch(setLiveClass(pendingClass));
      setCanSpeak(joinData.canSpeak);

      const snapshot = await withTimeout(hub.connect(pendingClass.id), 15000, "Connecting to the live board");
      setBoardSnapshot(snapshot);
      setSharedStudentIdState(snapshot.sharedStudentId);
      setHandQueue(snapshot.handQueue ?? []);

      await withTimeout(
        audio.connect(joinData.audio.url, joinData.audio.token, joinData.canSpeak),
        15000,
        "Connecting to the audio room"
      );
      await audio.startAudio(); // user-gesture context from the Join click

      setStatus("ready");
    } catch (err) {
      setError(getErrorMessage(err, "Could not join the live class."));
      setStatus("error");
      joiningRef.current = false;
    }
  };

  const handleTimeUp = useCallback(() => {
    setClassOver(true);
    toast("Time's up — the class has ended.", { id: "class-time-up", icon: "🔒" });
  }, []);

  const handleClassEnded = useCallback(
    (reason: string) => {
      setEndReason(reason);
      dispatch(setEnded({ reason }));
      setStatus("ended");
    },
    [dispatch]
  );

  useEffect(() => {
    if (status !== "ready" && status !== "joining") return;
    const unsubShared = hub.on("BoardShared", ({ studentId }) => {
      const previous = sharedStudentIdRef.current;
      setSharedStudentIdState(studentId);
      dispatch(setSharedStudentId(studentId));
      if (studentId === null) {
        setActiveTab((tab) => (tab === "shared" ? "teacher" : tab));
        toast.dismiss("presenting");
        return;
      }
      if (studentId === previous) return;
      if (studentId === user?.id) {
        // My board is up — look at it, so I see what the class sees.
        setActiveTab("mine");
        toast("Your teacher is showing your board to the class", { id: "presenting", icon: "📣" });
      } else {
        setActiveTab("shared");
        toast(`${presenterNameFor(studentId)} is presenting`, { id: "presenting", icon: "📣" });
      }
    });
    const unsubSpeak = hub.on("SpeakChanged", ({ studentId, canSpeak: allow }) => {
      if (studentId === user?.id) {
        setCanSpeak(allow);
        audio.applySpeakHint(allow);
        if (allow) toast.success("Your teacher let you speak!");
      }
    });
    const unsubWarning = hub.on("Warning", ({ minutesLeft }) => {
      toast(`${minutesLeft} minute${minutesLeft === 1 ? "" : "s"} left in this class.`, { icon: "⏰" });
    });
    const unsubHandQueue = hub.on("HandQueueChanged", ({ queue }) => setHandQueue(queue));
    const unsubEnded = hub.on("ClassEnded", ({ reason }) => handleClassEnded(reason));
    const unsubSnapshot = hub.onSnapshot((snapshot) => setHandQueue(snapshot.handQueue ?? []));

    return () => {
      unsubShared();
      unsubSpeak();
      unsubWarning();
      unsubHandQueue();
      unsubEnded();
      unsubSnapshot();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hub, status, user?.id, activeTab, handleClassEnded]);

  // Who's presenting, by name — straight from the teacher.
  const { onMediaData } = audio;
  const teacherId = liveClass?.teacherId;
  useEffect(() => {
    if (!teacherId) return;
    const off = onMediaData((payload, senderId) => {
      if (senderId !== teacherId) return;
      const msg = decodeMediaMessage(payload);
      if (msg?.t !== "presenter") return;
      const next = msg.studentId && msg.name ? { studentId: msg.studentId, name: msg.name } : null;
      setPresenter(next);
      // The hub's BoardShared may have beaten this here and announced
      // "A classmate" — put the real name on that toast.
      if (next && next.studentId === sharedStudentIdRef.current && next.studentId !== user?.id) {
        toast(`${next.name} is presenting`, { id: "presenting", icon: "📣" });
      }
    });
    return () => {
      off();
    };
  }, [onMediaData, teacherId, user?.id]);

  useEffect(() => {
    if (status !== "ready") return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [status]);

  useEffect(() => {
    return () => {
      dispatch(resetLiveClassRuntime());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleMic = async () => {
    const next = !micEnabled;
    await audio.setMicEnabled(next);
    setMicEnabledUi(next && audio.canPublishMic);
  };

  /** Best name we have for a student: the teacher's message, the class
   * roster, or the raised-hand queue. */
  function presenterNameFor(studentId: string): string {
    if (presenterRef.current?.studentId === studentId) return presenterRef.current.name;
    return (
      liveClass?.students?.find((s) => s.studentId === studentId)?.name ??
      handQueue.find((entry) => entry.studentId === studentId)?.studentName ??
      "A classmate"
    );
  }

  const myHandIndex = handQueue.findIndex((entry) => entry.studentId === user?.id);
  const handRaised = myHandIndex >= 0;

  const handleToggleHand = () => {
    if (handRaised) {
      setHandQueue((prev) => prev.filter((entry) => entry.studentId !== user?.id));
      void hub.lowerHand();
    } else {
      void hub.raiseHand();
    }
  };

  // Just navigating away is enough — `useLiveBoardHub`/`useLiveClassAudio`
  // both disconnect on unmount already; no separate "leave" endpoint exists
  // (the class keeps running for everyone else), and rejoining later just
  // goes through the normal resolve/join flow again.
  const handleLeave = () => navigate("/student");

  // ── Resolving / none / priming / joining / error states ──────────────────

  if (status === "resolving") {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 bg-slate-100 font-poppins">
        <Loader2 className="size-8 animate-spin text-chestnut" />
        <p className="text-sm text-slate-500">Checking for a live class...</p>
      </div>
    );
  }

  if (status === "none") {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-4 bg-slate-100 p-6 text-center font-poppins">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-200">
          <Video className="size-7 text-slate-400" />
        </div>
        <p className="text-sm font-medium text-slate-700">No live class right now</p>
        <p className="max-w-sm text-xs text-slate-400">
          When your teacher starts a live class, it'll show up here and on your dashboard.
        </p>
        <Button onClick={() => navigate("/student")}>
          <ArrowLeft className="mr-1.5 size-4" /> Back to dashboard
        </Button>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-4 bg-slate-100 p-6 text-center font-poppins">
        <p className="text-sm text-slate-600">{error}</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void resolveActiveClass()}>
            <RefreshCw className="mr-1.5 size-4" /> Try again
          </Button>
          <Button onClick={() => navigate("/student")}>Back to dashboard</Button>
        </div>
      </div>
    );
  }

  if (status === "ended") {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-4 bg-slate-100 p-6 text-center font-poppins">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50">
          <Video className="size-7 text-emerald-500" />
        </div>
        <p className="text-sm font-medium text-slate-700">
          Class ended{endReason === "TimeUp" ? " — time's up!" : "."}
        </p>
        <p className="max-w-sm text-xs text-slate-400">
          Nice work today. The replay will appear once your teacher publishes the lesson.
        </p>
        <Button onClick={() => navigate("/student")}>Back to dashboard</Button>
      </div>
    );
  }

  if (status === "priming" && pendingClass) {
    const isLive = pendingClass.status === "Live";
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-5 bg-slate-100 p-6 text-center font-poppins">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-chestnut/10">
          <Video className="size-7 text-chestnut" />
        </div>
        <div>
          <p className="text-base font-semibold text-slate-800">
            {pendingClass.title || `${pendingClass.subjectName} class`}
          </p>
          <p className="mt-1 text-xs text-slate-400">with {pendingClass.teacherName}</p>
        </div>

        {isLive ? (
          <p className="text-sm text-emerald-600">Your teacher is ready — join whenever you are!</p>
        ) : (
          <p className="flex items-center gap-1.5 text-sm text-amber-600">
            <Loader2 className="size-3.5 animate-spin" /> Waiting for your teacher to start...
          </p>
        )}

        <div className="flex max-w-xs items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-left text-xs text-slate-500">
          <Headphones className="size-4 shrink-0 text-slate-400" />
          Use headphones if you can — it helps everyone hear each other clearly.
        </div>

        <Button onClick={handleJoin} disabled={!isLive} className="gap-2 bg-chestnut text-white hover:bg-chestnut/90">
          <Video className="size-4" />
          Join class
        </Button>
      </div>
    );
  }

  if (status === "joining" || !liveClass || !join) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 bg-slate-100 font-poppins">
        <Loader2 className="size-8 animate-spin text-chestnut" />
        <p className="text-sm text-slate-500">Joining the class...</p>
      </div>
    );
  }

  // ── Ready — the actual room ───────────────────────────────────────────────

  const hasSharedBoard = !!sharedStudentId && sharedStudentId !== user?.id;
  const iAmPresenting = !!sharedStudentId && sharedStudentId === user?.id;
  const tabs: { key: BoardTab; label: string; shortLabel: string }[] = [
    { key: "teacher", label: "Teacher's board", shortLabel: "Teacher" },
    { key: "mine", label: "My board", shortLabel: "Mine" },
    ...(hasSharedBoard
      ? [{ key: "shared" as const, label: `${presenterNameFor(sharedStudentId)}'s board`, shortLabel: "Presenting" }]
      : []),
  ];

  const boardLabel =
    activeTab === "teacher"
      ? `Teacher's board · B${teacherBoard}`
      : activeTab === "mine"
        ? `My board · B${myBoard}`
        : `${sharedStudentId ? presenterNameFor(sharedStudentId) : "A classmate"} is presenting`;

  return (
    // Full-viewport classroom: the board fills the screen and every control
    // floats above it — no header rows, no page padding.
    <div className="fixed inset-0 overflow-hidden bg-slate-100 font-poppins">
      <main className="absolute inset-0">
        {/* Kept mounted (just hidden) across tab switches rather than conditionally
            rendered in/out — each board owns its own live stroke cache and "current
            board" state fed by the data channel/hub in real time, so unmounting on
            every tab switch would reset it back to the stale join-time snapshot and
            silently miss whatever the teacher did while the student was on another tab. */}
        <div className={activeTab === "teacher" ? "h-full" : "hidden"}>
          <LiveBoard
            hub={hub}
            canDraw={false}
            initialSnapshot={boardSnapshot}
            className="h-full"
            dataChannel={audio}
            teacherId={liveClass.teacherId}
            startedAtMs={startedAtMs}
            serverOffsetMs={serverOffsetMs}
            showBoardLabel={false}
            onCurrentBoardChange={setTeacherBoard}
          />
        </div>
        {user && (
          <div className={activeTab === "mine" ? "relative h-full" : "hidden"}>
            {iAmPresenting && <PresentingFrame />}
            <LiveStudentBoard
              hub={hub}
              studentId={user.id}
              canDraw
              locked={classOver}
              isOwnBoard
              initialSnapshot={boardSnapshot?.myBoard ?? null}
              className="h-full"
              onCurrentBoardChange={setMyBoard}
            />
          </div>
        )}
        {hasSharedBoard && sharedStudentId && (
          <div className={activeTab === "shared" ? "relative h-full" : "hidden"}>
            <PresentingFrame />
            <LiveStudentBoard
              hub={hub}
              studentId={sharedStudentId}
              canDraw={false}
              isOwnBoard={false}
              className="h-full"
            />
          </div>
        )}

        {classOver && (
          <ClassEndedOverlay
            message="Your board is locked — anything you draw now won't be saved."
            actionLabel="Leave class"
            onAction={handleLeave}
          />
        )}
      </main>

      {/* ── Top: title chip (left) + class controls (right) ── */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-40 flex items-start justify-between gap-2 p-2 sm:p-3 short:p-1.5">
        <FloatingBar className="min-w-0 pr-3">
          <ConnectionPill board={hubStatus === "connected"} audio={audio.status === "connected"} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-slate-800">
              {liveClass.title || "Live class"}
            </p>
            <p className="truncate text-[11px] leading-tight text-slate-400">
              {boardLabel}
              <span className="hidden md:inline"> · with {liveClass.teacherName}</span>
            </p>
          </div>
          {audio.activeSpeakerIds.size > 0 && (
            <span title="Someone's talking" aria-label="Someone's talking" className="shrink-0 text-forestBlue-strong">
              <Volume2 className="size-4" />
            </span>
          )}
        </FloatingBar>

        <FloatingBar className="shrink-0">
          <RaisedHandsPanel queue={handQueue} selfId={user?.id} isTeacher={false} onLowerSelf={handleToggleHand} />
          <CountdownBanner endsAt={join.endsAt} serverOffsetMs={serverOffsetMs} onEnded={handleTimeUp} />
          <Button
            variant="outline"
            size="sm"
            onClick={handleLeave}
            className="h-8 shrink-0 gap-1.5 px-2.5 text-slate-600"
            title="Leave class"
            aria-label="Leave class"
          >
            <LogOut className="size-3.5" />
            <span className="hidden lg:inline">Leave</span>
          </Button>
        </FloatingBar>
      </div>

      {/* Media the teacher is showing — view only: no button, opens and closes
          with the teacher. */}
      <LessonMediaPanel
        media={join.media}
        liveClassId={liveClass.id}
        teacherId={liveClass.teacherId}
        mediaChannel={audio}
      />

      {/* ── Someone's board is being shown to the class ── */}
      {sharedStudentId && (
        <div className="pointer-events-none absolute inset-x-0 top-14 z-30 flex justify-center px-2 sm:top-16 short:top-12">
          <PresentingBanner className={iAmPresenting || activeTab === "shared" ? "pr-3" : ""}>
            <span className="min-w-0 truncate">
              {iAmPresenting ? "Your board is being shown to the class" : `${presenterNameFor(sharedStudentId)} is presenting`}
            </span>
            {!iAmPresenting && activeTab !== "shared" && (
              <button
                type="button"
                onClick={() => setActiveTab("shared")}
                className="shrink-0 rounded-full bg-amber-500 px-2.5 py-1 text-white hover:bg-amber-600"
              >
                View
              </button>
            )}
            {iAmPresenting && activeTab !== "mine" && (
              <button
                type="button"
                onClick={() => setActiveTab("mine")}
                className="shrink-0 rounded-full bg-amber-500 px-2.5 py-1 text-white hover:bg-amber-600"
              >
                View
              </button>
            )}
          </PresentingBanner>
        </div>
      )}

      {/* ── Bottom-left: raise hand (chat-widget style) + mic ── */}
      <div className="pointer-events-none absolute bottom-0 left-0 z-40 flex items-center gap-2 p-3 short:p-2">
        <FloatingLauncher
          onClick={handleToggleHand}
          active={handRaised}
          aria-pressed={handRaised}
          aria-label={handRaised ? "Lower your hand" : "Raise your hand"}
          title={handRaised ? `Hand raised (#${myHandIndex + 1}) — tap to lower` : "Raise your hand"}
          badge={handRaised ? `#${myHandIndex + 1}` : undefined}
        >
          <Hand className="size-5" />
        </FloatingLauncher>
        {!canSpeak ? (
          <span
            title="Waiting for your teacher to let you speak"
            aria-label="Mic locked — waiting for your teacher to let you speak"
            className="pointer-events-auto flex size-10 shrink-0 items-center justify-center rounded-full border border-slate-200/80 bg-white/95 text-slate-400 shadow-[0_6px_24px_-8px_rgba(15,23,42,0.25)] backdrop-blur short:size-9"
          >
            <MicOff className="size-4" />
          </span>
        ) : (
          <button
            type="button"
            onClick={handleToggleMic}
            aria-pressed={micEnabled}
            title={micEnabled ? "Speaking — tap to mute" : "Tap to speak"}
            aria-label={micEnabled ? "Mute your mic" : "Tap to speak"}
            className={`pointer-events-auto flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold shadow-[0_6px_24px_-8px_rgba(15,23,42,0.25)] transition-colors short:h-9 ${
              micEnabled ? "bg-green-100 text-green-700" : "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
            }`}
          >
            {micEnabled ? <Mic className="size-4" /> : <MicOff className="size-4" />}
            <span className="hidden sm:inline">{micEnabled ? "Speaking" : "Tap to speak"}</span>
          </button>
        )}
      </div>

      {/* ── Bottom-centre: which board am I looking at ── */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center p-3 short:p-2">
        <div
          role="tablist"
          aria-label="Boards"
          className="pointer-events-auto flex items-center rounded-full border border-slate-200/80 bg-white/95 p-1 shadow-[0_6px_24px_-8px_rgba(15,23,42,0.25)] backdrop-blur"
        >
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`h-8 rounded-full px-3 text-xs font-semibold transition-colors short:h-7 ${
                activeTab === tab.key ? "bg-chestnut text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span className="sm:hidden short:inline!">{tab.shortLabel}</span>
              <span className="hidden sm:inline short:hidden!">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Bottom-right: full screen ── */}
      <div className="pointer-events-none absolute bottom-0 right-0 z-40 p-3 short:p-2">
        <FullscreenButton />
      </div>
    </div>
  );
}
