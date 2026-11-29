import { Stage, Layer, Line, Group, Rect } from "react-konva";
import { useCallback, useImperativeHandle, useMemo, useRef, useState, forwardRef } from "react";
import type Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";
import type { Position } from "@/utils/constant";
import { useResponsiveStage } from "@/hooks/useResponsiveStage";
import { StrokeSegmenter, type StrokeSegment } from "@/utils/stroke-segmentation";
import type { HubStroke } from "@/services/live-board-hub";
import {
  BOARD_ASPECT,
  BOARD_COORD_SPACE,
  ERASER_WIDTH_UNITS,
  WIDTH_UNITS,
  clampAspect,
  fitBoard,
  normX,
  normY,
  shouldSuggestRotate,
  widthToPx,
} from "@/utils/board-space";
import RotateHint from "@/component/rotate-hint";
import { Eye } from "lucide-react";

// Finger-drawing zoom, same bounds/behaviour as the recorder's note-board —
// strokes always stay in logical (unzoomed) board coordinates.
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

/**
 * The pen-width picker offers pixel sizes (2/4/8). Stored widths are in
 * 1/10000 of board width, so a picked size keeps its look on a ~1000px board
 * and scales with the board everywhere else.
 */
const PX_TO_WIDTH_UNITS = WIDTH_UNITS / 1000;

/** Normalized points keep 4 decimals (≈0.4px on a 4000px board). */
const NORMALIZED_DECIMALS = 4;

/** Gap (px) kept between the board sheet and the stage edge, room for its shadow. */
const BOARD_MARGIN = 4;

export interface BoardCanvasHandle {
  /** Removes the local user's most recently completed stroke (all of its
   * live-transport segments) and reports the removed ids via `onUndoSegments`. */
  undoLastStroke: () => void;
}

interface BoardCanvasProps {
  strokes: HubStroke[];
  canDraw: boolean;
  color: string;
  /** Pen width as picked in the toolbar, in pixels on a ~1000px-wide board. */
  width: number;
  /** "eraser" ignores `color`, uses a fixed width, and punches through
   * existing strokes (destination-out) instead of drawing on top of them.
   * Defaults to "pen". */
  tool?: "pen" | "eraser";
  currentBoard: number;
  /** Fired as the in-progress stroke is segmented for live transport. */
  onSegment: (segment: StrokeSegment) => void;
  /** Fired once with every segment id belonging to a stroke that's being undone. */
  onUndoSegments: (segmentIds: string[]) => void;
  viewOnlyLabel?: string;
  minWidth?: number;
  minHeight?: number;
}

/**
 * Normalized when marked, or — if a relay ever dropped the marker — when every
 * point sits inside 0..1 (a real pixel stroke can't). Anything else is a
 * LEGACY pixel stroke from before this change.
 */
const isNormalizedStroke = (s: HubStroke) =>
  s.cs === BOARD_COORD_SPACE ||
  (s.cs === undefined && s.pts.length > 0 && s.pts.every(([x, y]) => x >= 0 && x <= 1 && y >= 0 && y <= 1));

/**
 * Live board, used by both the teacher's and the students' views.
 *
 * Resolution independence (same scheme as the recorded board, see
 * utils/board-space.ts): points travel as 0..1 fractions of the board and
 * widths as fractions of board width, so every viewer sees each stroke at the
 * same relative place and thickness whatever their screen.
 *
 * Board shape: whoever owns the board (`canDraw`) uses their own area's shape
 * while the board is empty, then it is locked by the strokes themselves —
 * each carries the ratio (`ar`) it was drawn at. Viewers, late joiners and a
 * reconnecting owner all take the shape from the strokes, so everyone agrees.
 */
const BoardCanvas = forwardRef<BoardCanvasHandle, BoardCanvasProps>(function BoardCanvas(
  {
    strokes,
    canDraw,
    color,
    width,
    tool = "pen",
    currentBoard,
    onSegment,
    onUndoSegments,
    viewOnlyLabel,
    // No fixed minimum: the board is whatever fits the container.
    minWidth = 0,
    minHeight = 0,
  },
  ref
) {
  const widthUnits = tool === "eraser" ? ERASER_WIDTH_UNITS : Math.round(width * PX_TO_WIDTH_UNITS);
  // The stage fills its container exactly; the board sheet inside it keeps a
  // small margin (BOARD_MARGIN) so its shadow isn't clipped.
  const { parentRef, dimensions } = useResponsiveStage(minWidth, minHeight, 0);
  const stageW = dimensions.width;
  const stageH = dimensions.height;

  // ── Board shape ───────────────────────────────────────────────────────────
  // 1. The newest normalized stroke's ratio wins (locks the board for everyone).
  // 2. An empty board: the owner uses their own area's shape; a viewer has
  //    nothing to show yet, so the default.
  // 3. Strokes but none carrying a ratio (legacy pixel strokes): keep whatever
  //    shape was last used so nothing jumps.
  const strokesAspect = useMemo(() => {
    for (let i = strokes.length - 1; i >= 0; i--) {
      const s = strokes[i];
      if (isNormalizedStroke(s) && s.ar && s.ar > 0) return s.ar;
    }
    return null;
  }, [strokes]);
  const lastAspectRef = useRef<number | null>(null);
  const aspect =
    strokesAspect ??
    (strokes.length === 0
      ? canDraw
        ? clampAspect(stageW, stageH)
        : BOARD_ASPECT
      : (lastAspectRef.current ?? BOARD_ASPECT));
  lastAspectRef.current = aspect;

  // Largest rectangle of `aspect` that fits, centred; the rest is letterbox
  // (left transparent, so the page background shows and the board reads as a
  // sheet floating on the page rather than a small box inside a big card).
  const board = useMemo(() => {
    const fit = fitBoard(stageW - BOARD_MARGIN * 2, stageH - BOARD_MARGIN * 2, aspect);
    return { ...fit, x: fit.x + BOARD_MARGIN, y: fit.y + BOARD_MARGIN };
  }, [stageW, stageH, aspect]);

  // A board on a hidden tab (display:none — e.g. a student's "My board" while
  // they watch the teacher's, or every student board the teacher isn't
  // focused on) measures 0×0. Konva can't draw into a zero-size canvas:
  // drawImage throws InvalidStateError and the whole room drops into the
  // error boundary. So no stage is rendered until the board has a real size;
  // strokes live in props, so nothing is lost while it's hidden.
  const hasSize = stageW >= 1 && stageH >= 1 && board.width >= 1 && board.height >= 1;

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Position>({ x: 0, y: 0 });
  const pinchRef = useRef<{ dist: number; center: Position } | null>(null);

  const activePointsRef = useRef<number[]>([]);
  const activeLineRef = useRef<Konva.Line | null>(null);
  const segmenterRef = useRef<StrokeSegmenter | null>(null);
  const ownStrokeHistory = useRef<string[][]>([]);

  const clampPan = useCallback(
    (p: Position, z: number): Position => ({
      x: Math.min(0, Math.max(stageW - stageW * z, p.x)),
      y: Math.min(0, Math.max(stageH - stageH * z, p.y)),
    }),
    [stageW, stageH]
  );

  const applyZoom = useCallback(
    (center: Position, nextZoomRaw: number) => {
      setZoom((prevZoom) => {
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoomRaw));
        setPan((prevPan) => {
          if (nextZoom === MIN_ZOOM) return { x: 0, y: 0 };
          const worldX = (center.x - prevPan.x) / prevZoom;
          const worldY = (center.y - prevPan.y) / prevZoom;
          return clampPan({ x: center.x - worldX * nextZoom, y: center.y - worldY * nextZoom }, nextZoom);
        });
        return nextZoom;
      });
    },
    [clampPan]
  );

  /* Pointer → board pixels: undo zoom/pan, subtract the letterbox offset so
     (0,0) is the board's top-left, and clamp to the board. `inside` is false
     on the letterbox bars. */
  const toBoardPx = useCallback(
    (pos: Position): { pos: Position; inside: boolean } => {
      const x = (pos.x - pan.x) / zoom - board.x;
      const y = (pos.y - pan.y) / zoom - board.y;
      const inside = x >= 0 && y >= 0 && x <= board.width && y <= board.height;
      return {
        pos: { x: Math.max(0, Math.min(board.width, x)), y: Math.max(0, Math.min(board.height, y)) },
        inside,
      };
    },
    [pan, zoom, board]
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
    return { x: (a.clientX + b.clientX) / 2 - rect.left, y: (a.clientY + b.clientY) / 2 - rect.top };
  };

  // The live preview line is drawn in board pixels; what's sent is normalized.
  const startDrawing = useCallback(
    (pos: Position) => {
      activePointsRef.current = [pos.x, pos.y];
      activeLineRef.current?.points(activePointsRef.current);
      activeLineRef.current?.getLayer()?.batchDraw();

      const penId = crypto.randomUUID();
      segmenterRef.current = new StrokeSegmenter({
        penId,
        color,
        width: widthUnits,
        currentBoard,
        strokeType: tool === "eraser" ? "eraser" : "stroke",
        // Every segment carries the marker and the board's ratio, which is
        // what locks the shape for every viewer.
        coordSpace: BOARD_COORD_SPACE,
        aspect,
        decimals: NORMALIZED_DECIMALS,
        onSegment: (segment) => onSegment(segment),
      });
      // Normalize: board pixels → 0..1 fractions before anything is sent.
      segmenterRef.current.addPoint(normX(pos.x, board), normY(pos.y, board));
    },
    [color, widthUnits, tool, currentBoard, onSegment, aspect, board]
  );

  const updateDrawing = useCallback(
    (pos: Position) => {
      activePointsRef.current.push(pos.x, pos.y);
      activeLineRef.current?.points(activePointsRef.current);
      activeLineRef.current?.getLayer()?.batchDraw();
      segmenterRef.current?.addPoint(normX(pos.x, board), normY(pos.y, board));
    },
    [board]
  );

  const finishDrawing = useCallback(() => {
    activePointsRef.current = [];
    activeLineRef.current?.points([]);
    activeLineRef.current?.getLayer()?.batchDraw();

    const segmenter = segmenterRef.current;
    segmenterRef.current = null;
    if (!segmenter) return;
    const ids = segmenter.finish();
    if (ids.length > 0) ownStrokeHistory.current.push(ids);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      undoLastStroke: () => {
        const ids = ownStrokeHistory.current.pop();
        if (ids && ids.length > 0) onUndoSegments(ids);
      },
    }),
    [onUndoSegments]
  );

  // Strokes may only START on the board (not on the letterbox bars); once
  // drawing, moves past the edge are clamped to it.
  const handleMouseDown = useCallback(
    (e: KonvaEventObject<MouseEvent>) => {
      if (!canDraw) return;
      const pos = e.target.getStage()?.getPointerPosition();
      if (!pos) return;
      const hit = toBoardPx(pos);
      if (hit.inside) startDrawing(hit.pos);
    },
    [canDraw, startDrawing, toBoardPx]
  );

  const handleMouseMove = useCallback(
    (e: KonvaEventObject<MouseEvent>) => {
      if (!canDraw || !segmenterRef.current) return;
      const pos = e.target.getStage()?.getPointerPosition();
      if (pos) updateDrawing(toBoardPx(pos).pos);
    },
    [canDraw, updateDrawing, toBoardPx]
  );

  const handleMouseUp = useCallback(() => {
    if (segmenterRef.current) finishDrawing();
  }, [finishDrawing]);

  const handleWheel = useCallback(
    (e: KonvaEventObject<WheelEvent>) => {
      e.evt.preventDefault();
      const stage = e.target.getStage();
      const pos = stage?.getPointerPosition();
      if (!pos) return;
      applyZoom(pos, zoom - e.evt.deltaY * 0.001);
    },
    [applyZoom, zoom]
  );

  const handleTouchStart = useCallback(
    (e: KonvaEventObject<TouchEvent>) => {
      const stage = e.target.getStage();
      if (!stage) return;
      if (e.evt.touches.length === 2) {
        pinchRef.current = { dist: touchDistance(e.evt.touches), center: touchCenter(e.evt.touches, stage) };
        if (segmenterRef.current) finishDrawing();
        return;
      }
      if (!canDraw) return;
      const pos = stage.getPointerPosition();
      if (!pos) return;
      const hit = toBoardPx(pos);
      if (hit.inside) startDrawing(hit.pos);
    },
    [canDraw, startDrawing, toBoardPx, finishDrawing]
  );

  const handleTouchMove = useCallback(
    (e: KonvaEventObject<TouchEvent>) => {
      const stage = e.target.getStage();
      if (!stage) return;
      if (e.evt.touches.length === 2 && pinchRef.current) {
        const dist = touchDistance(e.evt.touches);
        const center = touchCenter(e.evt.touches, stage);
        applyZoom(center, zoom * (dist / pinchRef.current.dist));
        pinchRef.current = { dist, center };
        return;
      }
      if (!canDraw || !segmenterRef.current) return;
      const pos = stage.getPointerPosition();
      if (pos) updateDrawing(toBoardPx(pos).pos);
    },
    [canDraw, updateDrawing, toBoardPx, applyZoom, zoom]
  );

  const handleTouchEnd = useCallback(
    (e: KonvaEventObject<TouchEvent>) => {
      pinchRef.current = null;
      if (e.evt.touches.length === 0 && segmenterRef.current) finishDrawing();
    },
    [finishDrawing]
  );

  // Denormalize for rendering: 0..1 fractions × the board's CURRENT size, so a
  // resize or rotation only changes pixels, never data. LEGACY pixel strokes
  // (no `cs`, from before this change) are drawn as-is from the top-left.
  const rendered = useMemo(
    () =>
      strokes.map((s) => {
        const normalized = isNormalizedStroke(s);
        const points: number[] = [];
        for (const [x, y] of s.pts) {
          points.push(normalized ? x * board.width : x, normalized ? y * board.height : y);
        }
        return {
          id: s.id,
          points,
          color: s.c,
          strokeWidth: normalized ? widthToPx(s.w, board) : s.w,
          eraser: s.strokeType === "eraser",
        };
      }),
    [strokes, board]
  );

  return (
    <div ref={parentRef} className="relative h-full w-full overflow-hidden">
      {/* Anchored to the board's own bottom-left corner, not the container's —
          otherwise it floats out in the letterbox beside a narrow board. The
          top is left to the room's floating title/controls. */}
      {viewOnlyLabel && board.width > 0 && (
        <div
          className="pointer-events-none absolute z-10 flex max-w-[calc(100%-1rem)] -translate-y-full items-center gap-1.5 rounded-full bg-slate-900/65 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm sm:text-xs"
          style={{ left: board.x + 8, top: board.y + board.height - 8, maxWidth: Math.max(120, board.width - 16) }}
        >
          <Eye className="size-3.5 shrink-0" />
          <span className="truncate">{viewOnlyLabel}</span>
        </div>
      )}
      {/* Wide board on an upright phone: suggest rotating for a bigger board. */}
      <RotateHint show={shouldSuggestRotate(aspect, stageW, stageH)} placement="bottom" />
      {hasSize && (
        <Stage
          width={stageW}
          height={stageH}
          scaleX={zoom}
          scaleY={zoom}
          x={pan.x}
          y={pan.y}
          style={{ cursor: canDraw ? "crosshair" : "default", touchAction: "none" }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {/* White board on its own layer, so the eraser's destination-out only
              clears ink and never punches through to the letterbox colour. */}
          <Layer listening={false}>
            <Rect
              x={board.x}
              y={board.y}
              width={board.width}
              height={board.height}
              fill="#ffffff"
              stroke="#e2e8f0"
              strokeWidth={1}
              cornerRadius={6}
              shadowColor="#0f172a"
              shadowOpacity={0.12}
              shadowBlur={12}
              shadowOffsetY={3}
              // Fill + stroke + shadow would otherwise be composited through a
              // stage-sized buffer canvas (the drawImage that crashed at 0×0);
              // a plain white sheet doesn't need that precision.
              perfectDrawEnabled={false}
            />
          </Layer>
          <Layer>
            {/* Board group: (0,0) is the board's top-left, children use board pixels. */}
            <Group x={board.x} y={board.y} clipX={0} clipY={0} clipWidth={board.width} clipHeight={board.height}>
              {rendered.map((stroke) => (
                <Line
                  key={stroke.id}
                  points={stroke.points}
                  stroke={stroke.color}
                  strokeWidth={stroke.strokeWidth}
                  lineCap="round"
                  lineJoin="round"
                  tension={0.4}
                  listening={false}
                  globalCompositeOperation={stroke.eraser ? "destination-out" : "source-over"}
                />
              ))}
              {/* Live preview while still drawing — rendered as a faint line,
               * not a real erase, until the segment actually commits into the
               * strokes above (every ~130ms) and punches through via
               * destination-out. No preview at all for the eraser, by request —
               * the erased result just appears in short bursts as it commits. */}
              <Line
                ref={activeLineRef}
                points={[]}
                stroke={color}
                strokeWidth={widthToPx(widthUnits, board)}
                lineCap="round"
                lineJoin="round"
                tension={0.4}
                opacity={tool === "eraser" ? 0 : 1}
              />
            </Group>
          </Layer>
        </Stage>
      )}
    </div>
  );
});

export default BoardCanvas;
