/**
 * Resolution-independent board space for every board that stores strokes:
 * the recorded board (note-board), the live-class board (teacher and student
 * views) and the replay player. (The student answer board already draws in a
 * fixed logical space, and the quiz/snapshot boards export images.)
 *
 * Coordinates: points are fractions of the board, 0..1 on each axis, measured
 * from the board's top-left corner, so a corner stays a corner and the centre
 * stays the centre on every screen.
 *
 * Widths: whole numbers in ten-thousandths of the board's WIDTH (pen 15 =
 * 0.15% of the width). Whole numbers so the existing numeric `width` / `w`
 * fields keep the type the backend already accepts.
 *
 * The only fixed thing is the aspect ratio; there is no fixed board size.
 */

/**
 * The shared board shape (a ratio, never a size). Every new board — recorded
 * and live — is 16:9 whatever device the teacher uses, so viewers' screens are
 * filled; the teacher's device only changes how big the board is drawn.
 * Older recordings made at another ratio keep their stored one.
 */
export const BOARD_ASPECT = 16 / 9;
/**
 * Narrowest / widest board shape a recording may lock to. 9:16 lets a class
 * started on an upright phone use a full-screen portrait board; 21:9 covers
 * ultra-wide displays.
 */
export const MIN_ASPECT = 9 / 16;
export const MAX_ASPECT = 21 / 9;

/**
 * True when a landscape board is shown on a portrait screen, where turning
 * the device sideways would make the board much bigger.
 */
export function shouldSuggestRotate(boardAspect: number, areaW: number, areaH: number): boolean {
  return areaW > 0 && areaH > areaW * 1.15 && boardAspect >= 1.2;
}

/** Shape of a w×h area, clamped to the allowed range (fallback when unmeasured). */
export function clampAspect(w: number, h: number): number {
  if (!(w > 0 && h > 0)) return BOARD_ASPECT;
  const ratio = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, w / h));
  return Math.round(ratio * 10_000) / 10_000;
}

/**
 * Hand-off between the board (which measures its area) and the session that
 * records it (which stores the ratio in the recording). The board publishes
 * the ratio it is drawing at; the session reads it when recording starts.
 * Main-thread only (sessionStorage), never called from the workers.
 */
const ASPECT_KEY = "boardAspectRatio";
export function publishRecordingAspect(aspect: number): void {
  try {
    sessionStorage.setItem(ASPECT_KEY, String(aspect));
  } catch {
    /* storage unavailable: readRecordingAspect falls back to BOARD_ASPECT */
  }
}
export function readRecordingAspect(): number {
  try {
    const n = Number(sessionStorage.getItem(ASPECT_KEY));
    if (n >= MIN_ASPECT && n <= MAX_ASPECT) return n;
  } catch {
    /* fall through */
  }
  return BOARD_ASPECT;
}

/** Marker for recordings whose points are normalized (see file header). */
export const BOARD_COORD_SPACE = "board-normalized-v1" as const;
export type BoardCoordSpace = typeof BOARD_COORD_SPACE;

/** Widths are stored in 1/WIDTH_UNITS of the board width. */
export const WIDTH_UNITS = 10_000;
/** Pen and eraser widths in width units (≈1.5px / 30px on a 1000px-wide board). */
export const PEN_WIDTH_UNITS = 15;
export const ERASER_WIDTH_UNITS = 300;
export const SHAPE_STROKE_UNITS = 20;
export const LINE_STROKE_UNITS = 30;

/** Never render a stroke thinner than this, so phones still show faint lines. */
const MIN_RENDER_PX = 0.75;

/** Decimal places kept for normalized points: 1e-5 of a 4000px board ≈ 0.04px. */
const PRECISION = 1e5;

export interface BoardRect {
  /** Offset of the board inside its container (the letterbox bars). */
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Largest rectangle of `aspect` that fits the container, centred. Whatever is
 * left over becomes empty bars (letterbox / pillarbox).
 */
export function fitBoard(containerW: number, containerH: number, aspect = BOARD_ASPECT): BoardRect {
  const w = Math.max(0, containerW);
  const h = Math.max(0, containerH);
  const ratio = aspect > 0 && Number.isFinite(aspect) ? aspect : BOARD_ASPECT;
  const width = Math.min(w, h * ratio);
  const height = width / ratio;
  return { x: (w - width) / 2, y: (h - height) / 2, width, height };
}

const round = (n: number) => Math.round(n * PRECISION) / PRECISION;
const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);

/** Board-relative pixels → 0..1 fraction (clamped to the board). */
export const normX = (px: number, board: BoardRect) => round(clamp01(board.width ? px / board.width : 0));
export const normY = (px: number, board: BoardRect) => round(clamp01(board.height ? px / board.height : 0));

/** Flat [x1,y1,x2,y2,...] in board pixels → normalized. */
export function normalizePoints(points: number[], board: BoardRect): number[] {
  const out = new Array<number>(points.length);
  for (let i = 0; i < points.length; i += 2) {
    out[i] = normX(points[i], board);
    if (i + 1 < points.length) out[i + 1] = normY(points[i + 1], board);
  }
  return out;
}

/** Normalized flat points → board pixels at the current board size. */
export function denormalizePoints(points: number[], board: BoardRect): number[] {
  const out = new Array<number>(points.length);
  for (let i = 0; i < points.length; i += 2) {
    out[i] = points[i] * board.width;
    if (i + 1 < points.length) out[i + 1] = points[i + 1] * board.height;
  }
  return out;
}

/** A length relative to board width (radius, size) → fraction, and back. */
export const normLength = (px: number, board: BoardRect) => round(board.width ? Math.max(0, px) / board.width : 0);
export const denormLength = (n: number, board: BoardRect) => n * board.width;

/** Width units → on-screen pixels for the current board. */
export const widthToPx = (units: number, board: BoardRect) =>
  Math.max(MIN_RENDER_PX, (units / WIDTH_UNITS) * board.width);

/**
 * ── LEGACY DETECTION (backward compatibility) ──────────────────────────────
 * Recordings made before this change stored raw pixels. A recording-level
 * marker (manifest `coordSpace`) is authoritative when present. When it is
 * missing (old recordings, or a backend that drops unknown manifest fields)
 * each stroke is classified on its own: every coordinate inside 0..1 means
 * normalized; anything larger means legacy pixels. A real pixel stroke can't
 * fit inside a 1×1 pixel box, so the check is safe in practice.
 */
export function isNormalizedPoints(points: number[]): boolean {
  if (points.length === 0) return true;
  for (const v of points) {
    if (!(v >= 0 && v <= 1)) return false;
  }
  return true;
}

/**
 * Manifest board dimensions for a recording. New (normalized) recordings
 * report a size with the board's aspect ratio so the ratio survives even if
 * the backend ignores the extra `boardAspectRatio` field. Legacy sessions keep
 * reporting the window size they always did.
 */
export function manifestBoardDimensions(recording: {
  screenWidth: number;
  screenHeight: number;
  coordSpace?: BoardCoordSpace;
  boardAspectRatio?: number;
}): { width: number; height: number } {
  if (recording.coordSpace === BOARD_COORD_SPACE) {
    const aspect = recording.boardAspectRatio || BOARD_ASPECT;
    return { width: 1600, height: Math.round(1600 / aspect) };
  }
  return { width: recording.screenWidth, height: recording.screenHeight };
}

/** Extra manifest fields for a normalized recording (empty for legacy). */
export function manifestCoordFields(recording: { coordSpace?: BoardCoordSpace; boardAspectRatio?: number }) {
  return recording.coordSpace === BOARD_COORD_SPACE
    ? { coordSpace: BOARD_COORD_SPACE, boardAspectRatio: recording.boardAspectRatio || BOARD_ASPECT }
    : {};
}
