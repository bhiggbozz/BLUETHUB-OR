import {
    Stage,
    Layer,
    Line,
    Transformer,
    Rect,
    Circle,
    Arrow,
    RegularPolygon,
    Group,
} from "react-konva";
import {
    BOARD_ASPECT,
    BOARD_COORD_SPACE,
    clampAspect,
    publishRecordingAspect,
    shouldSuggestRotate,
    ERASER_WIDTH_UNITS,
    LINE_STROKE_UNITS,
    PEN_WIDTH_UNITS,
    SHAPE_STROKE_UNITS,
    denormalizePoints,
    fitBoard,
    isNormalizedPoints,
    normLength,
    normX,
    normY,
    normalizePoints,
    widthToPx,
} from "@/utils/board-space";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { gzipCompress, gzipDecompress } from "@/utils/gzip";
import { addStrokes, getClassBySessionAndBoard, getSession } from "@/utils/db";
import type { RootState } from "@/store";
import { resetClassRuntime, setEndClass, setSendQueueRefList, setSessionIdRef, setPauseTime } from "@/store/class-action-slice";
import { useDispatch, useSelector } from "react-redux";
import { useGlobalTimer } from "@/hooks/useGlobalTimer";
import { type Position, type CompressedStroke } from "@/utils/constant";
import type Konva from "konva";
import type { Stroke } from "@/utils/constant";
import { ACTIONS, type arrow, type circle, type rectangle, type straightLine, type triangle } from "@/utils/Konva";
import type { KonvaEventObject } from "konva/lib/Node";
import { getCursor } from "@/utils/cursor-display";
import { onSetAction } from "@/store/class-action-slice";
import ClassMenu from "@/layouts/teacher/class/component/class-menu";
import ClassBottom from "@/layouts/teacher/class/component/class-bottom";
import { clampCircle, clampRect, clampToBoard, clampTriangle, makeDragBoundFunc } from "@/utils/clamp";
import type { Box } from "konva/lib/shapes/Transformer";
import MediaFrame from "./media-frame";
import RotateHint from "@/component/rotate-hint";
import { useSession } from "@/contexts/session-context";
import { ZoomIn, ZoomOut, Maximize } from "lucide-react";

// Zoom bounds for finger-writing mode. Strokes are always stored in the
// unzoomed (logical) board space, so replay is unaffected by the zoom level.
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.5;


interface ClassProps {
    // Lets a caller swap in its own bottom bar (start/pause/resume + end +
    // audio) without this shared canvas/toolbar component needing to know
    // who's using it. StudentClassRoom passes StudentClassBottom here so the
    // student flow never touches the teacher's EndClass/upload path — see
    // layouts/student/board/student-class-room.tsx.
    BottomBar?: ComponentType;
}

const Class = ({ BottomBar = ClassBottom }: ClassProps = {}) => {
    const dispatch = useDispatch();
    const pauseTime = useSelector((state: RootState) => state.action.pauseTime);
    const currentBoard = useSelector((state: RootState) => state.action.currentBoard);
    const actionSelect = useSelector((state: RootState) => state.action.value);
    const selectedFillColor = useSelector((state: RootState) => state.action.fillColor);
    const isRecording = useSelector((state: RootState) => state.action.isRecording);
    const sessionIdRef = useSelector((state: RootState) => state.action.sessionIdRef);
    const timerElapsedSeconds = useSelector((state: RootState) => state.action.timerElapsedSeconds);

    // Before recording starts, sessionIdRef is "" — strokes drawn while
    // drafting still need a stable, unique key so switching boards can find
    // them again. A shared null/"" bucket would leak one lesson's pre-recording
    // strokes into a different lesson also drafted before recording (both would
    // match the same sentinel), so this is generated fresh per page visit.
    const draftSessionIdKeyRef = useRef<string | null>(null);
    if (draftSessionIdKeyRef.current === null) {
        draftSessionIdKeyRef.current = `draft-${crypto.randomUUID()}`;
    }

    const [actions, setAction] = useState<string | null>(ACTIONS.SELECT);
    const [strokes, setStrokes] = useState<Stroke[]>([]);
    const [currentStroke, setCurrentStroke] = useState<number[]>([]);
    const [_, setPosition] = useState<Position>({ x: 0, y: 0 });
    const [straightLines, setStraightLines] = useState<straightLine[]>([]);
    const [rectangles, setRectangles] = useState<rectangle[]>([]);
    const [circles, setCircles] = useState<circle[]>([]);
    const [arrows, setArrows] = useState<arrow[]>([]);
    const [triangles, setTriangles] = useState<triangle[]>([]);
    const activeStrokePointsRef = useRef<number[]>([]);
    const activeLineRef = useRef<Konva.Line | null>(null);

    // Stage size = the available container area (measured, never fixed).
    const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
    // Finger-writing zoom: the stage is scaled/panned on screen only.
    // Saved strokes stay in logical board coordinates (dimensions), so
    // live students and replay always see the board at normal size.
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState<Position>({ x: 0, y: 0 });
    const pinchRef = useRef<{ dist: number; center: Position } | null>(null);
    const trRef = useRef<Konva.Transformer | null>(null);
    const parentRef = useRef<HTMLDivElement>(null);
    // startElapsedMs / endElapsedMs are captured from the active lesson timer.
    // This excludes paused time from replay timing.
    const strokeTimesRef = useRef({
        start: "",
        end: "",
        startElapsedMs: 0,
        endElapsedMs: 0,
        startWallMs: 0,
        endWallMs: 0,
    });
    const rectRef = useRef(null);
    const isDrawing = useRef(false);
    const strokeColor = "#000";
    const shapeStartPos = useRef<Position | null>(null);
    const activeShapeId = useRef<string | null>(null);
    const isDraggable = actions === ACTIONS.SELECT;

    const stageW = dimensions.width;
    const stageH = dimensions.height;

    /* ── Board shape: the teacher's own area, locked ─────────────────────────
       The board takes the shape of the space this teacher actually has (kept
       within 4:3..21:9), so there are no empty bars on their screen. The shape
       may follow window resizes only while the board is still empty and not
       recording; after that it is LOCKED, so nothing already drawn can move or
       stretch (a later resize just letterboxes). The locked ratio is published
       for the session, which stores it with the recording for replay. */
    const [lockedAspect, setLockedAspect] = useState<number | null>(null);
    // Set when resuming a saved session: its stored ratio always wins.
    const aspectFixedRef = useRef(false);
    const boardIsEmpty =
        strokes.length === 0 && rectangles.length === 0 && circles.length === 0 &&
        triangles.length === 0 && arrows.length === 0 && straightLines.length === 0;

    useEffect(() => {
        if (stageW <= 0 || stageH <= 0 || aspectFixedRef.current) return;
        if (lockedAspect !== null && (isRecording || !boardIsEmpty)) return;
        const next = clampAspect(stageW, stageH);
        if (next !== lockedAspect) setLockedAspect(next);
    }, [stageW, stageH, isRecording, boardIsEmpty, lockedAspect]);

    useEffect(() => {
        if (lockedAspect !== null) publishRecordingAspect(lockedAspect);
    }, [lockedAspect]);

    const aspect = lockedAspect ?? BOARD_ASPECT;

    /* ── Board rectangle (resolution independence) ──────────────────────────
       The board is the largest rectangle of `aspect` that fits the stage,
       centred; any rest is letterbox. Everything stored is a fraction of THIS
       rectangle (0..1), so corners stay corners and the centre stays the
       centre on every screen. boardW/boardH are its current pixel size, used
       only for on-screen interaction maths and rendering. */
    const board = useMemo(() => fitBoard(stageW, stageH, aspect), [stageW, stageH, aspect]);
    const boardW = board.width;
    const boardH = board.height;

    // Normalize: board pixels → 0..1 fractions (for state/storage).
    const nx = useCallback((px: number) => normX(px, board), [board]);
    const ny = useCallback((px: number) => normY(px, board), [board]);
    const nLen = useCallback((px: number) => normLength(px, board), [board]);

    const { sendStroke, sendShape } = useSession();

    /* ── Finger-writing zoom helpers ────────────────────────────────────────
       Screen space = logical space * zoom + pan. Keeping pan within these
       bounds means the stage always fills the viewport (no blank gutters). */
    const clampPan = useCallback((p: Position, z: number): Position => ({
        x: Math.min(0, Math.max(stageW - stageW * z, p.x)),
        y: Math.min(0, Math.max(stageH - stageH * z, p.y)),
    }), [stageW, stageH]);

    /* Zoom while keeping the board point under `center` (viewport coords) fixed. */
    const applyZoom = useCallback((center: Position, nextZoomRaw: number) => {
        setZoom(prevZoom => {
            const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoomRaw));
            setPan(prevPan => {
                if (nextZoom === MIN_ZOOM) return { x: 0, y: 0 };
                const worldX = (center.x - prevPan.x) / prevZoom;
                const worldY = (center.y - prevPan.y) / prevZoom;
                return clampPan(
                    { x: center.x - worldX * nextZoom, y: center.y - worldY * nextZoom },
                    nextZoom
                );
            });
            return nextZoom;
        });
    }, [clampPan]);

    const zoomBy = useCallback((delta: number) => {
        applyZoom({ x: stageW / 2, y: stageH / 2 }, zoom + delta);
    }, [applyZoom, stageW, stageH, zoom]);

    const resetZoom = useCallback(() => {
        setZoom(1);
        setPan({ x: 0, y: 0 });
    }, []);

    /* Pointer → board pixels: undo zoom/pan, then subtract the letterbox
       offset so (0,0) is the board's top-left corner. `inside` is false when
       the pointer is on the letterbox bars. */
    const toBoardPx = useCallback((pos: Position): { pos: Position; inside: boolean } => {
        const x = (pos.x - pan.x) / zoom - board.x;
        const y = (pos.y - pan.y) / zoom - board.y;
        return { pos: { x, y }, inside: x >= 0 && y >= 0 && x <= board.width && y <= board.height };
    }, [pan, zoom, board]);

    /* Konva drag/transform callbacks speak ABSOLUTE (screen) positions. These
       convert to board pixels and back so the existing clamp helpers keep
       working with the letterbox offset and the zoom applied. */
    const absToBoard = useCallback((p: Position): Position => ({
        x: (p.x - pan.x) / zoom - board.x,
        y: (p.y - pan.y) / zoom - board.y,
    }), [pan, zoom, board]);
    const boardToAbs = useCallback((p: Position): Position => ({
        x: (p.x + board.x) * zoom + pan.x,
        y: (p.y + board.y) * zoom + pan.y,
    }), [pan, zoom, board]);
    const inBoard = useCallback(
        (fn: (p: Position) => Position) => (abs: Position) => boardToAbs(fn(absToBoard(abs))),
        [absToBoard, boardToAbs]
    );

    const touchDistance = (touches: TouchList): number => {
        const a = touches[0];
        const b = touches[1];
        return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    };

    const touchCenter = (touches: TouchList, stage: Konva.Stage): Position => {
        const rect = stage.container().getBoundingClientRect();
        const a = touches[0];
        const b = touches[1];
        return {
            x: (a.clientX + b.clientX) / 2 - rect.left,
            y: (a.clientY + b.clientY) / 2 - rect.top,
        };
    };

    useEffect(() => {
        setAction(actionSelect);
    }, [actionSelect]);

    const timerRunning = useSelector((state: RootState) => state.action.timerRunning);

    const timer = useGlobalTimer({
        onTargetReached: () => {
            isDrawing.current = false;
            dispatch(setEndClass());
        },
    });

    // Track if we're still initializing (for draft continuation)
    const [isInitialized, setIsInitialized] = useState(false);
    // Store the loaded session ID directly (avoids Redux async timing issues)
    const [loadedSessionId, setLoadedSessionId] = useState<string | null>(null);

    useEffect(() => {
        const checkForContinuingSession = async () => {
            const continueSessionId = localStorage.getItem('continueSessionId');

            if (continueSessionId) {
                // We're continuing from a saved draft
                //console.log('[Class] Continuing from saved session:', continueSessionId);

                try {
                    const session = await getSession(continueSessionId);

                    if (session) {
                        // Restore the session state
                        const savedDurationMs = session.recording.totalDurationMs || 0;
                        const savedDurationSeconds = Math.floor(savedDurationMs / 1000);

                        // console.log('[Class] Restoring session state:', {
                        //     sessionId: continueSessionId,
                        //     savedDurationMs,
                        //     savedDurationSeconds,
                        // });

                        // Resume at the board shape this recording was made at, so
                        // its saved strokes line up exactly. (Legacy sessions have
                        // no stored ratio and keep the current measured shape.)
                        if (session.recording.boardAspectRatio) {
                            aspectFixedRef.current = true;
                            setLockedAspect(session.recording.boardAspectRatio);
                        }

                        // Set the session ID in local state (synchronous, immediate)
                        setLoadedSessionId(continueSessionId);

                        // Set the session ID in Redux (for other components)
                        dispatch(setSessionIdRef(continueSessionId));

                        // Set the timer to the saved position
                        timer.setInitialTime(savedDurationSeconds);

                        // Set pause state to true (paused, ready to resume)
                        dispatch(setPauseTime(true));

                        // Restore sessionStartWallMs for timestamp calculations
                        // Calculate what sessionStartWallMs should be based on saved duration
                        const restoredSessionStart = Date.now() - savedDurationMs;
                        localStorage.setItem('sessionStartWallMs', String(restoredSessionStart));
                        localStorage.setItem('sessionStartSessionId', continueSessionId);
                        localStorage.setItem('totalPausedMs', String(session.recording.pausedDurationMs || 0));

                        
                    }
                } catch (err) {
                    console.error('[Class] Failed to restore session:', err);
                }

                // Clear the continue flags so we don't restore again on refresh
                localStorage.removeItem('continueSessionId');
                localStorage.removeItem('continueLessonId');
            } else {
                // Fresh start - reset everything
                timer.reset();
                dispatch(resetClassRuntime());
            }

            // Mark initialization as complete
            setIsInitialized(true);
        };

        checkForContinuingSession();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dispatch]);

    useEffect(() => {
        const element = parentRef.current;
        if (!element) return;

        const updateDimensions = () => {
            const rect = element.getBoundingClientRect();
            // No minimum/fixed size: the board is whatever 16:9 fits here.
            setDimensions({
                width: Math.max(0, rect.width - 14),
                height: Math.max(0, rect.height - 14),
            });
            // Board size changed (e.g. orientation flip) — stale zoom/pan would
            // no longer line up with the new logical space, so reset it.
            setZoom(1);
            setPan({ x: 0, y: 0 });
        };

        updateDimensions();
        const resizeObserver = new ResizeObserver(updateDimensions);

        const handleMouseMove = (e: MouseEvent) => {
            const rect = element.getBoundingClientRect();
            const isOverDrawingArea =
                e.clientX >= rect.left &&
                e.clientX <= rect.right &&
                e.clientY >= rect.top &&
                e.clientY <= rect.bottom;

            if (isOverDrawingArea) {
                setPosition({ x: e.clientX, y: e.clientY });
            }
        };

        if (trRef.current && rectRef.current) {
            trRef.current.nodes([rectRef.current]);
        }

        window.addEventListener("mousemove", handleMouseMove);
        resizeObserver.observe(element);

        return () => {
            resizeObserver.disconnect();
            window.removeEventListener("mousemove", handleMouseMove);
        };
    }, []);

    // Load board strokes on board change (filtered by session if available)
    // Wait for initialization to complete before loading strokes
    useEffect(() => {
        if (!isInitialized) {
            return;
        }

        const clearBoardState = () => {
            setStrokes([]);
            setCurrentStroke([]);
            setStraightLines([]);
            setRectangles([]);
            setCircles([]);
            setArrows([]);
            setTriangles([]);
        };

        const loadBoardStrokes = async () => {
            // Clear immediately so previous board content does not linger while loading.
            clearBoardState();

            try {
                // Use loadedSessionId (from draft continue), sessionIdRef (once
                // recording has started), or this mount's draft key (pre-recording) —
                // always a real, unique value, so switching boards before recording
                // starts can still find strokes drawn on a board just visited.
                // Non-null: draftSessionIdKeyRef.current is assigned synchronously
                // during render, before any effect can run.
                const effectiveSessionId = loadedSessionId || sessionIdRef || draftSessionIdKeyRef.current!;

                // Only load strokes for this specific session — never load by board alone
                // (board-only fallback would show strokes from other lessons on the same board number)
                const boardStrokes: CompressedStroke[] =
                    await getClassBySessionAndBoard(effectiveSessionId, currentBoard);
                const nextStrokes: Stroke[] = [];
                const nextRectangles: rectangle[] = [];
                const nextCircles: circle[] = [];
                const nextArrows: arrow[] = [];
                const nextTriangles: triangle[] = [];
                const nextStraightLines: straightLine[] = [];

                const sortedStrokes = [...boardStrokes].sort((a, b) => a.timestamp - b.timestamp);

                for (const saved of sortedStrokes) {
                    try {
                        const compressedBytes = Uint8Array.from(atob(saved.data), (char) => char.charCodeAt(0));
                        const decompressed = await gzipDecompress(compressedBytes);
                        const parsed = JSON.parse(decompressed);

                        switch (saved.type) {
                            case "stroke":
                            case "eraser": {
                                if (!Array.isArray(parsed)) break;
                                nextStrokes.push({
                                    id: saved.id,
                                    type: saved.type,
                                    points: parsed,
                                    // LEGACY fallback: drafts saved before normalization hold
                                    // pixels. They're flagged and drawn as-is (unscaled, from
                                    // the board's top-left), never rewritten.
                                    coordSpace: isNormalizedPoints(parsed) ? BOARD_COORD_SPACE : "legacy-px",
                                    color: saved.color,
                                    width: saved.width,
                                    timestamp: saved.timestamp,
                                    duration: saved.duration,
                                    startTime: saved.startTime,
                                    endTime: saved.endTime,
                                });
                                break;
                            }
                            case "rectangle": {
                                nextRectangles.push(parsed as rectangle);
                                break;
                            }
                            case "circle": {
                                nextCircles.push(parsed as circle);
                                break;
                            }
                            case "triangle": {
                                nextTriangles.push(parsed as triangle);
                                break;
                            }
                            case "arrow": {
                                nextArrows.push(parsed as arrow);
                                break;
                            }
                            case "line": {
                                nextStraightLines.push(parsed as straightLine);
                                break;
                            }
                        }
                    } catch (decodeErr) {
                        console.error("❌ Failed to decode saved board item:", decodeErr);
                    }
                }

                // console.log('[Class] Setting state - strokes:', nextStrokes.length, 'rectangles:', nextRectangles.length, 'circles:', nextCircles.length);
                setStrokes(nextStrokes);
                setCurrentStroke([]);
                setStraightLines(nextStraightLines);
                setRectangles(nextRectangles);
                setCircles(nextCircles);
                setArrows(nextArrows);
                setTriangles(nextTriangles);
            } catch (err) {
                console.error("❌ Failed to load board strokes:", err);
                // Keep board consistent on load failure by showing empty state.
                clearBoardState();
            }
        };
        loadBoardStrokes();
    }, [currentBoard, sessionIdRef, loadedSessionId, isInitialized]);

    /* ✅ FIX 2: Stable dragBoundFunc factories memoized by board dimensions */
    const boardClamp = useMemo(
        () => inBoard((pos: Position) => clampToBoard(pos, boardW, boardH)),
        [inBoard, boardW, boardH]
    );

    /* ── Denormalize for rendering ──────────────────────────────────────────
       State holds 0..1 fractions; these turn them into pixels for the board's
       CURRENT size. Recomputed on resize, so a resize never touches data.
       Shapes without v === 2 are LEGACY pixel drafts and are drawn as-is. */
    const px = useMemo(() => ({
        x: (n: number) => n * boardW,
        y: (n: number) => n * boardH,
        len: (n: number) => n * boardW,
        width: (units: number) => widthToPx(units, board),
    }), [board, boardW, boardH]);

    const rectPx = useCallback((r: rectangle) => r.v === 2
        ? { x: px.x(r.x), y: px.y(r.y), width: px.x(r.width), height: px.y(r.height) }
        : { x: r.x, y: r.y, width: r.width, height: r.height }, [px]);
    const circlePx = useCallback((c: circle) => c.v === 2
        ? { x: px.x(c.x), y: px.y(c.y), radius: px.len(c.radius) }
        : { x: c.x, y: c.y, radius: c.radius }, [px]);
    const trianglePx = useCallback((t: triangle) => t.v === 2
        ? { x: px.x(t.x), y: px.y(t.y), size: px.len(t.size) }
        : { x: t.x, y: t.y, size: t.size }, [px]);
    const pointsPx = useCallback((pts: number[], v?: 2) => v === 2 ? denormalizePoints(pts, board) : pts, [board]);
    const shapeStrokePx = useCallback((units: number | undefined, v?: 2, legacyPx = 2) =>
        v === 2 ? px.width(units ?? SHAPE_STROKE_UNITS) : legacyPx, [px]);

    const renderedStrokes = useMemo(() => strokes.map((s) => {
        const legacy = s.coordSpace === "legacy-px";
        const isEraser = s.type === "eraser";
        return {
            ...s,
            pxPoints: legacy ? s.points : denormalizePoints(s.points, board),
            pxWidth: legacy ? (isEraser ? 30 : 1) : px.width(s.width || (isEraser ? ERASER_WIDTH_UNITS : PEN_WIDTH_UNITS)),
        };
    }), [strokes, board, px]);

    /* ---------------- DRAWING ---------------- */
    const shapeDownEvent = useCallback(async (shape: {
        id: string;
        type: "rectangle" | "circle" | "triangle" | "arrow" | "line";
        points?: number[];
        x?: number;
        y?: number;
        width?: number;
        height?: number;
        radius?: number;
        size?: number;
        fillColor?: string;
        stroke?: string;
        strokeWidth?: number;
    }) => {
        const startTime = strokeTimesRef.current.start;
        const endTime = strokeTimesRef.current.end;
        // Timestamp = wall clock minus total paused time
        // This keeps strokes aligned with audio after pause/resume
        const totalPausedMs = parseInt(localStorage.getItem('totalPausedMs') || '0', 10);
        const startedAtWallMs = strokeTimesRef.current.startWallMs || Date.now();
        const timestamp = Math.max(0, startedAtWallMs - totalPausedMs);
        const wallDuration = Math.max(0, strokeTimesRef.current.endWallMs - strokeTimesRef.current.startWallMs);
        const timerDuration = Math.max(0, strokeTimesRef.current.endElapsedMs - strokeTimesRef.current.startElapsedMs);
        const duration = Math.max(50, wallDuration || timerDuration);

        // Shapes are already normalized in state; v: 2 marks the stored JSON as
        // board fractions so a reload never mistakes it for legacy pixels.
        const storedShape = { ...shape, v: 2 as const };
        const compressed = await gzipCompress(JSON.stringify(storedShape));
        const base64Data = btoa(String.fromCharCode(...compressed));

        const compressedShape = {
            id: shape.id,
            sessionId: sessionIdRef || draftSessionIdKeyRef.current,
            data: base64Data,
            color: shape.stroke || shape.fillColor || "#df4b26",
            // Width units (1/10000 of board width), see utils/board-space.ts.
            width: shape.strokeWidth || SHAPE_STROKE_UNITS,
            type: shape.type,
            timestamp,
            duration,
            currentBoard,
            startTime,
            endTime,
        };

        dispatch(setSendQueueRefList([compressedShape]));
        try {
            await addStrokes([compressedShape]);
            // Send to session.worker for upload batching
            if (isRecording) {
                sendShape({
                    id: shape.id,
                    shape: storedShape as Record<string, unknown>,
                    color: shape.stroke || shape.fillColor || "#df4b26",
                    strokeWidth: shape.strokeWidth || SHAPE_STROKE_UNITS,
                    shapeType: shape.type,
                    currentBoard,
                    startTime,
                    endTime,
                    timestamp,
                    duration,
                });
            }
        } catch (err) {
            console.error("❌ Failed to save shape to IndexedDB:", err);
        }
    }, [sessionIdRef, currentBoard, dispatch, timerElapsedSeconds, isRecording, sendShape]);

   // ── penDownEvent — commit to state BEFORE compression, not after ──
const penDownEvent = useCallback(async (
    p: Position | null,
    type: "stroke" | "eraser" = "stroke",
    overridePoints?: number[],
) => {
    const updatedStroke = overridePoints ?? (p ? [...currentStroke, p.x, p.y] : currentStroke);

    if (overridePoints) {
        if (updatedStroke.length < 4) return;
    } else if (updatedStroke.length < 4) {
        if (p) setCurrentStroke(updatedStroke);
        return;
    }

    const totalPausedMs = parseInt(localStorage.getItem('totalPausedMs') || '0', 10);
    const startedAtWallMs = strokeTimesRef.current.startWallMs || Date.now();
    const timestamp = Math.max(0, startedAtWallMs - totalPausedMs);
    const wallDuration = Math.max(0, strokeTimesRef.current.endWallMs - strokeTimesRef.current.startWallMs);
    const timerDuration = Math.max(0, strokeTimesRef.current.endElapsedMs - strokeTimesRef.current.startElapsedMs);
    const duration = Math.max(50, wallDuration || timerDuration);
    const startTime = strokeTimesRef.current.start;
    const endTime = strokeTimesRef.current.end;
    const strokeId = sessionIdRef || draftSessionIdKeyRef.current;

    // Normalize: the in-progress stroke is in board pixels; from here on only
    // 0..1 fractions of the board exist (state, IndexedDB, upload).
    const smoothed = normalizePoints(updatedStroke, board);

    const newStroke: Stroke = {
        type,
        id: crypto.randomUUID(),
        points: smoothed,
        coordSpace: BOARD_COORD_SPACE,
        color: type === "eraser" ? "#000" : selectedFillColor || "#df4b26",
        // Width in 1/10000 of board width — scales with the board on replay.
        width: type === "eraser" ? ERASER_WIDTH_UNITS : PEN_WIDTH_UNITS,
        timestamp,
        duration,
        startTime,
        endTime,
    };

    // ✅ Commit to the visible board FIRST, synchronously, in the same tick
    // as finishDrawing clearing the active layer. This is what makes the
    // handoff blink-free — nothing async happens between "erase active
    // preview" and "stroke appears on static layer" anymore.
    setStrokes((prev) => [...prev, newStroke]);
    setCurrentStroke([]);

    // Everything below is now purely persistence — it can take as long as
    // it needs to without affecting what's on screen.
    const compressed = await gzipCompress(JSON.stringify(smoothed));
    const base64Stroke = btoa(String.fromCharCode(...compressed));

    const compressedStroke = {
        id: newStroke.id,
        sessionId: strokeId,
        data: base64Stroke,
        color: newStroke.color,
        width: newStroke.width,
        type,
        timestamp,
        duration,
        currentBoard,
        startTime,
        endTime,
    };

    dispatch(setSendQueueRefList([compressedStroke]));

    try {
        await addStrokes([compressedStroke]);
        if (isRecording) {
            sendStroke({
                id: newStroke.id,
                rawPoints: smoothed,
                color: newStroke.color,
                width: newStroke.width,
                strokeType: type,
                currentBoard,
                startTime,
                endTime,
                timestamp,
                duration,
            });
        }
    } catch (err) {
        // console.error("❌ Failed to save stroke to IndexedDB:", err);
    }
}, [currentStroke, isRecording, sessionIdRef, selectedFillColor, currentBoard, dispatch, timerElapsedSeconds, sendStroke, board]);

    /* ── startDrawing ───────────────────────────────────────────────────────── */
    const startDrawing = useCallback((rawPos: Position) => {
        if (pauseTime || !timerRunning) return;

        const pos = clampToBoard(rawPos, boardW, boardH);

        isDrawing.current = true;
        shapeStartPos.current = pos;
        strokeTimesRef.current.start = timer.timerDisplay;
        strokeTimesRef.current.startElapsedMs = Math.round(timerElapsedSeconds * 1000);
        strokeTimesRef.current.startWallMs = Date.now();

        switch (actions) {
            case ACTIONS.PEN:
                activeStrokePointsRef.current = [pos.x, pos.y];
                activeLineRef.current?.points(activeStrokePointsRef.current);
                activeLineRef.current?.getLayer()?.batchDraw();
                break;
            case ACTIONS.ERASER:
                setCurrentStroke([pos.x, pos.y]); // unchanged
                break;
            // Shapes go into state normalized (v: 2): positions as board fractions,
            // radius/size as a fraction of board width, strokeWidth in width units.
            case ACTIONS.RECTANGLE: {
                const id = crypto.randomUUID();
                activeShapeId.current = id;
                setRectangles(prev => [...prev, {
                    id, v: 2, x: nx(pos.x), y: ny(pos.y),
                    width: 0, height: 0,
                    fillColor: selectedFillColor || "transparent",
                }]);
                break;
            }
            case ACTIONS.CIRCLE: {
                const id = crypto.randomUUID();
                activeShapeId.current = id;
                setCircles(prev => [...prev, {
                    id, v: 2, x: nx(pos.x), y: ny(pos.y),
                    radius: 0,
                    fillColor: selectedFillColor || "transparent",
                }]);
                break;
            }
            case ACTIONS.TRIANGLE: {
                const id = crypto.randomUUID();
                activeShapeId.current = id;
                setTriangles(prev => [...prev, {
                    id, v: 2, x: nx(pos.x), y: ny(pos.y),
                    size: 0,
                    fillColor: selectedFillColor || "#000",
                    stroke: selectedFillColor || "#ffffff",
                    strokeWidth: SHAPE_STROKE_UNITS,
                }]);
                break;
            }
            case ACTIONS.ARROW: {
                const id = crypto.randomUUID();
                activeShapeId.current = id;
                setArrows(prev => [...prev, {
                    id, v: 2,
                    points: [nx(pos.x), ny(pos.y), nx(pos.x), ny(pos.y)],
                    stroke: strokeColor,
                    fillColor: selectedFillColor || "transparent",
                }]);
                break;
            }
            case ACTIONS.LINE: {
                const id = crypto.randomUUID();
                activeShapeId.current = id;
                setStraightLines(prev => [...prev, {
                    id, v: 2,
                    points: [nx(pos.x), ny(pos.y), nx(pos.x), ny(pos.y)],
                    stroke: selectedFillColor || "#000",
                    strokeWidth: LINE_STROKE_UNITS,
                    fillColor: selectedFillColor || "#000",
                }]);
                break;
            }
        }
    }, [pauseTime, boardW, boardH, actions, selectedFillColor, timer.timerDisplay, timerRunning, timerElapsedSeconds, nx, ny]);

    /* ── updateDrawing ──────────────────────────────────────────────────────── */
    const updateDrawing = useCallback((rawPos: Position) => {
        if (pauseTime || !timerRunning) return;
        if (!isDrawing.current || !shapeStartPos.current) return;

        const pos = clampToBoard(rawPos, boardW, boardH);
        const start = shapeStartPos.current;

        switch (actions) {
            case ACTIONS.PEN:
                activeStrokePointsRef.current.push(pos.x, pos.y);
                activeLineRef.current?.points(activeStrokePointsRef.current);
                activeLineRef.current?.getLayer()?.batchDraw();
                break;

            case ACTIONS.ERASER:
                setCurrentStroke(prev => [...prev, pos.x, pos.y]); // unchanged
                break;

            case ACTIONS.RECTANGLE: {
                const x = Math.max(0, Math.min(pos.x, start.x));
                const y = Math.max(0, Math.min(pos.y, start.y));
                const maxX = Math.min(Math.max(pos.x, start.x), boardW);
                const maxY = Math.min(Math.max(pos.y, start.y), boardH);
                // Geometry is worked out in board pixels, then normalized for state.
                setRectangles(prev => prev.map(r =>
                    r.id === activeShapeId.current
                        ? { ...r, x: nx(x), y: ny(y), width: nx(maxX - x), height: ny(maxY - y) }
                        : r
                ));
                break;
            }

            case ACTIONS.CIRCLE: {
                const rawRadius = Math.hypot(pos.x - start.x, pos.y - start.y) / 2;
                const cx = (pos.x + start.x) / 2;
                const cy = (pos.y + start.y) / 2;
                const maxRadius = Math.min(rawRadius, cx, boardW - cx, cy, boardH - cy);
                setCircles(prev => prev.map(c =>
                    c.id === activeShapeId.current
                        ? { ...c, x: nx(cx), y: ny(cy), radius: nLen(Math.max(0, maxRadius)) }
                        : c
                ));
                break;
            }

            case ACTIONS.TRIANGLE: {
                const rawSize = Math.hypot(pos.x - start.x, pos.y - start.y);
                const maxSize = Math.min(rawSize, start.x, boardW - start.x, start.y, boardH - start.y);
                setTriangles(prev => prev.map(t =>
                    t.id === activeShapeId.current
                        ? { ...t, size: nLen(Math.max(0, maxSize)) }
                        : t
                ));
                break;
            }

            case ACTIONS.ARROW:
                setArrows(prev => prev.map(a =>
                    a.id === activeShapeId.current
                        ? { ...a, points: [nx(start.x), ny(start.y), nx(pos.x), ny(pos.y)] }
                        : a
                ));
                break;

            case ACTIONS.LINE:
                setStraightLines(prev => prev.map(l =>
                    l.id === activeShapeId.current
                        ? { ...l, points: [nx(start.x), ny(start.y), nx(pos.x), ny(pos.y)] }
                        : l
                ));
                break;
        }
    }, [pauseTime, boardW, boardH, actions, timerRunning, nx, ny, nLen]);

    /* ── finishDrawing ──────────────────────────────────────────────────────── */
    const finishDrawing = useCallback(async () => {
        if (pauseTime || !timerRunning) return;
        if (!isDrawing.current) return;
        isDrawing.current = false;
        strokeTimesRef.current.end = timer.timerDisplay;
        strokeTimesRef.current.endElapsedMs = Math.round(timerElapsedSeconds * 1000);
        strokeTimesRef.current.endWallMs = Date.now();

        switch (actions) {
            case ACTIONS.PEN: {
                const finishedPoints = activeStrokePointsRef.current;
                activeStrokePointsRef.current = [];
                activeLineRef.current?.points([]);
                activeLineRef.current?.getLayer()?.batchDraw();
                await penDownEvent(null, "stroke", finishedPoints);
                break;
            }
            case ACTIONS.ERASER:
                await penDownEvent(null, "eraser"); // unchanged
                break;
            case ACTIONS.RECTANGLE: {
                const shape = rectangles.find(r => r.id === activeShapeId.current);
                if (shape) await shapeDownEvent({ ...shape, type: "rectangle" });
                break;
            }
            case ACTIONS.CIRCLE: {
                const shape = circles.find(c => c.id === activeShapeId.current);
                if (shape) await shapeDownEvent({ ...shape, type: "circle" });
                break;
            }
            case ACTIONS.TRIANGLE: {
                const shape = triangles.find(t => t.id === activeShapeId.current);
                if (shape) await shapeDownEvent({ ...shape, type: "triangle" });
                break;
            }
            case ACTIONS.ARROW: {
                const shape = arrows.find(a => a.id === activeShapeId.current);
                if (shape) await shapeDownEvent({ ...shape, type: "arrow" });
                break;
            }
            case ACTIONS.LINE: {
                const shape = straightLines.find(l => l.id === activeShapeId.current);
                if (shape) await shapeDownEvent({ ...shape, type: "line" });
                break;
            }
        }

        activeShapeId.current = null;
        shapeStartPos.current = null;
    }, [pauseTime, actions, rectangles, circles, triangles, arrows, straightLines, penDownEvent, shapeDownEvent, timer.timerDisplay, timerRunning, timerElapsedSeconds]);

    /* ── Event handlers ─────────────────────────────────────────────────────── */
    // Strokes may only START on the board; a press on the letterbox bars is
    // ignored. Once drawing, moves past the edge are clamped by updateDrawing.
    const handleMouseDown = useCallback((e: KonvaEventObject<MouseEvent>) => {
        const pos = e.target.getStage()?.getPointerPosition();
        if (!pos) return;
        const hit = toBoardPx(pos);
        if (hit.inside) startDrawing(hit.pos);
    }, [startDrawing, toBoardPx]);

    const handleMouseMove = useCallback((e: KonvaEventObject<MouseEvent>) => {
        const pos = e.target.getStage()?.getPointerPosition();
        if (pos) updateDrawing(toBoardPx(pos).pos);
    }, [updateDrawing, toBoardPx]);

    const handleMouseUp = useCallback(() => finishDrawing(), [finishDrawing]);

    /* Two-finger touch pinches to zoom (for finger-writing when a stylus is
       unavailable); a single finger draws, same as the pen. Pinching never
       touches stroke storage — only screen-space zoom/pan. */
    const handleTouchStart = useCallback((e: KonvaEventObject<TouchEvent>) => {
        e.evt.preventDefault();
        const stage = e.target.getStage();
        const touches = e.evt.touches;

        if (touches.length >= 2 && stage) {
            isDrawing.current = false;
            setCurrentStroke([]);
            pinchRef.current = { dist: touchDistance(touches), center: touchCenter(touches, stage) };
            return;
        }

        const pos = stage?.getPointerPosition();
        if (!pos) return;
        const hit = toBoardPx(pos);
        if (hit.inside) startDrawing(hit.pos);
    }, [startDrawing, toBoardPx]);

    const handleTouchMove = useCallback((e: KonvaEventObject<TouchEvent>) => {
        e.evt.preventDefault();
        const stage = e.target.getStage();
        const touches = e.evt.touches;

        if (touches.length >= 2 && stage) {
            const prevPinch = pinchRef.current;
            const dist = touchDistance(touches);
            const center = touchCenter(touches, stage);
            if (prevPinch && prevPinch.dist > 0) {
                applyZoom(center, zoom * (dist / prevPinch.dist));
            }
            pinchRef.current = { dist, center };
            return;
        }

        const pos = stage?.getPointerPosition();
        if (pos) updateDrawing(toBoardPx(pos).pos);
    }, [updateDrawing, toBoardPx, applyZoom, zoom]);

    const handleTouchEnd = useCallback((e: KonvaEventObject<TouchEvent>) => {
        e.evt.preventDefault();
        if (e.evt.touches.length < 2) pinchRef.current = null;
        if (e.evt.touches.length === 0) finishDrawing();
    }, [finishDrawing]);

    const onClick = useCallback((e: KonvaEventObject<MouseEvent>) => {
        if (actions !== ACTIONS.SELECT) return;
        if (trRef.current) trRef.current.nodes([e.target]);
    }, [actions]);

    const onDblClick = useCallback((e: KonvaEventObject<MouseEvent>) => {
        dispatch(onSetAction(ACTIONS.SELECT));
        onClick(e);
    }, [dispatch, onClick]);

    /* ✅ FIX 3: Pre-compute dragBoundFuncs per rectangle/circle/triangle
       using useMemo so they don't recreate on every render */
    // Drag limits are computed in board pixels (current size) and wrapped by
    // inBoard() so they also respect the letterbox offset and zoom.
    const rectBoundFuncs = useMemo(() =>
        Object.fromEntries(
            rectangles.map(r => {
                const p = rectPx(r);
                return [r.id, inBoard(makeDragBoundFunc(p.width, p.height, boardW, boardH))];
            })
        ),
        [rectangles, boardW, boardH, rectPx, inBoard]
    );

    const circleBoundFuncs = useMemo(() =>
        Object.fromEntries(
            circles.map(c => {
                const { radius } = circlePx(c);
                return [
                    c.id,
                    inBoard((pos: Position) => ({
                        x: Math.max(radius, Math.min(pos.x, boardW - radius)),
                        y: Math.max(radius, Math.min(pos.y, boardH - radius)),
                    })),
                ];
            })
        ),
        [circles, boardW, boardH, circlePx, inBoard]
    );

    const triangleBoundFuncs = useMemo(() =>
        Object.fromEntries(
            triangles.map(t => {
                const { size } = trianglePx(t);
                return [
                    t.id,
                    inBoard((pos: Position) => ({
                        x: Math.max(size, Math.min(pos.x, boardW - size)),
                        y: Math.max(size, Math.min(pos.y, boardH - size)),
                    })),
                ];
            })
        ),
        [triangles, boardW, boardH, trianglePx, inBoard]
    );

    // Transformer boxes are absolute; compare against the board's on-screen rect.
    const transformerBoundBox = useCallback((oldBox: Box, newBox: Box) => {
        const topLeft = boardToAbs({ x: 0, y: 0 });
        const bottomRight = boardToAbs({ x: boardW, y: boardH });
        if (
            newBox.x < topLeft.x ||
            newBox.y < topLeft.y ||
            newBox.x + newBox.width > bottomRight.x ||
            newBox.y + newBox.height > bottomRight.y
        ) {
            return oldBox;
        }
        return newBox;
    }, [boardW, boardH, boardToAbs]);

    return (
        <>
            {/* ── Main whiteboard ─────────────────────────────────── */}
            <div className="h-[90vh] max-h-[94vh] flex  bg-slate-50">
                {/* Left Sidebar - Tools */}
                <div className="hidden relative z-40 shrink-0 md:flex flex-col  gap-2 md:justify-between py-3 px-1.5">
                    <ClassMenu />
                    <BottomBar />
                </div>

                {/* Main Board Area */}
                <div
                    ref={parentRef}
                    className="w-full md:flex-1 h-full relative overflow-hidden my-2 md:mr-2"
                >
                    {/* Board Container with shadow and rounded corners */}
                    <div className="
                    absolute inset-0
                    bg-white
                    md:rounded-xl
                    md:shadow-lg
                    md:border border-gray-200
                    overflow-hidden
                ">
                        <Stage
                            width={stageW}
                            height={stageH}
                            x={pan.x}
                            y={pan.y}
                            scaleX={zoom}
                            scaleY={zoom}
                            style={{ cursor: getCursor(actions ?? "") }}
                            onMouseDown={handleMouseDown}
                            onMouseMove={handleMouseMove}
                            onMouseUp={handleMouseUp}
                            onTouchStart={handleTouchStart}
                            onTouchMove={handleTouchMove}
                            onTouchEnd={handleTouchEnd}
                        >
                            <Layer>
                                {/* Letterbox: stage area outside the 16:9 board. */}
                                <Rect x={0} y={0} width={stageW} height={stageH} fill="#f1f5f9" listening={false} />
                                {/* Board group: (0,0) is the board's top-left, so children use board pixels. */}
                                <Group x={board.x} y={board.y} clipX={0} clipY={0} clipWidth={boardW} clipHeight={boardH}>
                                <Rect x={0} y={0} width={boardW} height={boardH} fill="#ffffff" onClick={() => trRef.current && trRef.current.nodes([])} />

                                {/* Margin guides at 4% of board width (relative, not fixed px). */}
                                <Line points={[boardW * 0.04, 0, boardW * 0.04, boardH]} stroke="#E5E7EB" strokeWidth={1} opacity={0.5} listening={false} />
                                <Line points={[boardW * 0.96, 0, boardW * 0.96, boardH]} stroke="#E5E7EB" strokeWidth={1} opacity={0.5} listening={false} />

                                {renderedStrokes.map((s) => (
                                    <Line
                                        key={s.id}
                                        points={s.pxPoints}
                                        stroke={s.color}
                                        strokeWidth={s.pxWidth}
                                        lineCap="round"
                                        lineJoin="round"
                                        tension={0.4}
                                        draggable={isDraggable}
                                        onClick={onClick}
                                        globalCompositeOperation={s.type === "eraser" ? "destination-out" : "source-over"}
                                        dragBoundFunc={boardClamp}
                                    />
                                ))}

                                {actions === ACTIONS.ERASER && currentStroke.length > 0 && (
                                    <Line
                                        points={currentStroke}
                                        stroke="#fff"
                                        strokeWidth={px.width(ERASER_WIDTH_UNITS)}
                                        lineCap="round"
                                        lineJoin="round"
                                        tension={0.4}
                                        globalCompositeOperation="destination-out"
                                    />
                                )}

                                {rectangles.map((rectangle) => {
                                    const p = rectPx(rectangle);
                                    return (
                                    <Rect
                                        key={rectangle.id}
                                        x={p.x}
                                        y={p.y}
                                        height={p.height}
                                        width={p.width}
                                        fill={rectangle.fillColor}
                                        stroke={strokeColor}
                                        strokeWidth={shapeStrokePx(undefined, rectangle.v)}
                                        draggable={isDraggable}
                                        onClick={onClick}
                                        onDblClick={onDblClick}
                                        // ✅ FIX 3: Use precomputed function from memo
                                        dragBoundFunc={rectBoundFuncs[rectangle.id]}
                                        onDragEnd={(e) => {
                                            // node.x()/y() are board pixels (inside the board Group).
                                            const node = e.target;
                                            const clamped = clampRect({ ...rectangle, ...p, x: node.x(), y: node.y() }, boardW, boardH);
                                            node.position({ x: clamped.x, y: clamped.y });
                                            const next = rectangle.v === 2 ? { x: nx(clamped.x), y: ny(clamped.y) } : { x: clamped.x, y: clamped.y };
                                            setRectangles(prev => prev.map(r => r.id === rectangle.id ? { ...r, ...next } : r));
                                        }}
                                    />
                                    );
                                })}

                                {circles.map((circle) => {
                                    const p = circlePx(circle);
                                    return (
                                    <Circle
                                        key={circle.id}
                                        x={p.x}
                                        y={p.y}
                                        radius={p.radius}
                                        fill={circle.fillColor}
                                        stroke={strokeColor}
                                        strokeWidth={shapeStrokePx(undefined, circle.v)}
                                        draggable={isDraggable}
                                        onClick={onClick}
                                        onDblClick={onDblClick}
                                        // ✅ FIX 3: Use precomputed function from memo
                                        dragBoundFunc={circleBoundFuncs[circle.id]}
                                        onDragEnd={(e) => {
                                            const node = e.target;
                                            const clamped = clampCircle({ ...circle, ...p, x: node.x(), y: node.y() }, boardW, boardH);
                                            node.position({ x: clamped.x, y: clamped.y });
                                            const next = circle.v === 2 ? { x: nx(clamped.x), y: ny(clamped.y) } : { x: clamped.x, y: clamped.y };
                                            setCircles(prev => prev.map(c => c.id === circle.id ? { ...c, ...next } : c));
                                        }}
                                    />
                                    );
                                })}

                                {triangles.map((triangle) => {
                                    const p = trianglePx(triangle);
                                    return (
                                    <RegularPolygon
                                        key={triangle.id}
                                        id={triangle.id}
                                        x={p.x}
                                        y={p.y}
                                        sides={3}
                                        radius={p.size}
                                        fill={triangle.fillColor}
                                        stroke={strokeColor}
                                        strokeWidth={shapeStrokePx(triangle.strokeWidth, triangle.v)}
                                        draggable={isDraggable}
                                        onClick={onClick}
                                        onDblClick={onDblClick}
                                        // ✅ FIX 3: Use precomputed function from memo
                                        dragBoundFunc={triangleBoundFuncs[triangle.id]}
                                        onDragEnd={(e) => {
                                            const node = e.target;
                                            const clamped = clampTriangle({ ...triangle, ...p, x: node.x(), y: node.y() }, boardW, boardH);
                                            node.position({ x: clamped.x, y: clamped.y });
                                            const next = triangle.v === 2 ? { x: nx(clamped.x), y: ny(clamped.y) } : { x: clamped.x, y: clamped.y };
                                            setTriangles(prev => prev.map(t => t.id === triangle.id ? { ...t, ...next } : t));
                                        }}
                                    />
                                    );
                                })}

                                {arrows.map((arrow) => (
                                    <Arrow
                                        key={arrow.id}
                                        points={pointsPx(arrow.points, arrow.v)}
                                        stroke={arrow.stroke}
                                        strokeWidth={shapeStrokePx(undefined, arrow.v)}
                                        fill={arrow.fillColor}
                                        draggable={isDraggable}
                                        onClick={onClick}
                                        onDblClick={onDblClick}
                                        dragBoundFunc={boardClamp}
                                    />
                                ))}

                                {straightLines.map((line) => (
                                    <Line
                                        key={line.id}
                                        id={line.id}
                                        points={pointsPx(line.points, line.v)}
                                        stroke={line.stroke}
                                        strokeWidth={shapeStrokePx(line.strokeWidth ?? LINE_STROKE_UNITS, line.v, line.strokeWidth || 3)}
                                        lineCap="round"
                                        lineJoin="round"
                                        draggable={isDraggable}
                                        onClick={onClick}
                                        onDblClick={onDblClick}
                                        dragBoundFunc={boardClamp}
                                    />
                                ))}


                                </Group>

                                {/* Outside the clipped board group so handles at the edge stay visible. */}
                                <Transformer
                                    ref={trRef}
                                    rotateEnabled={false}
                                    enabledAnchors={[
                                        "top-left", "top-right",
                                        "bottom-left", "bottom-right",
                                        "top-center", "bottom-center",
                                        "middle-left", "middle-right",
                                    ]}
                                    borderStroke="#2563EB"
                                    borderStrokeWidth={1.5}
                                    borderDash={[6, 4]}
                                    anchorFill="#FFFFFF"
                                    anchorStroke="#2563EB"
                                    anchorStrokeWidth={1.5}
                                    anchorSize={8}
                                    anchorCornerRadius={4}
                                    padding={6}
                                    boundBoxFunc={transformerBoundBox}
                                />
                            </Layer>
                            {/* In-progress pen stroke, drawn imperatively in board pixels. */}
                            <Layer listening={false}>
                                <Group x={board.x} y={board.y}>
                                    <Line
                                        ref={activeLineRef}
                                        points={activeStrokePointsRef.current}
                                        stroke={selectedFillColor || "#df4b26"}
                                        strokeWidth={px.width(PEN_WIDTH_UNITS)}
                                        lineCap="round"
                                        lineJoin="round"
                                        tension={0.4}
                                    />
                                </Group>
                            </Layer>
                        </Stage>

                        <MediaFrame />

                        {/* Wide board on an upright phone: suggest rotating for a bigger board. */}
                        <RotateHint show={shouldSuggestRotate(aspect, stageW, stageH)} />

                        {/* Finger-writing zoom controls — enlarges the drawing surface on
                            screen only (pinch-to-zoom works too). Strokes are always saved
                            in the original board coordinates, so replay/live view for
                            students is unaffected. */}
                        <div className="absolute bottom-3 right-3 z-30 flex flex-col gap-1 rounded-lg border border-gray-200 bg-white/95 p-1 shadow-md">
                            <button
                                type="button"
                                title="Zoom in (write with your finger)"
                                onClick={() => zoomBy(ZOOM_STEP)}
                                disabled={zoom >= MAX_ZOOM}
                                className="rounded-md p-1.5 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-transparent"
                            >
                                <ZoomIn className="h-4 w-4" />
                            </button>
                            <button
                                type="button"
                                title="Zoom out"
                                onClick={() => zoomBy(-ZOOM_STEP)}
                                disabled={zoom <= MIN_ZOOM}
                                className="rounded-md p-1.5 text-gray-600 hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-transparent"
                            >
                                <ZoomOut className="h-4 w-4" />
                            </button>
                            {zoom > MIN_ZOOM && (
                                <button
                                    type="button"
                                    title="Reset zoom"
                                    onClick={resetZoom}
                                    className="rounded-md p-1.5 text-gray-600 hover:bg-gray-100"
                                >
                                    <Maximize className="h-4 w-4" />
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                <div className="md:hidden absolute left-0 top-[37%] -translate-y-1/2 z-40 flex flex-col items-center gap-2 py-3 px-1.5">
                    <ClassMenu />
                </div>
            </div>
        </>
    );
};

export default Class;