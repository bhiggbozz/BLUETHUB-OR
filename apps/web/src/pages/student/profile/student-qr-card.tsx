import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import toast from "react-hot-toast";
import { Download, Loader2, Printer, QrCode, RefreshCw } from "lucide-react";
import { useAuthContext } from "@/contexts/auth-context";
import { isStudentRoleData } from "@/contexts/auth-context";
import { attendanceService } from "@/services/attendance";
import { buildQrValue } from "@/utils/attendance";
import { localData } from "@/utils";

const QR_CACHE_PREFIX = "bluethub:attendance-qr:";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function readTokenFromResponse(res: unknown): string {
  const root = res as any;
  const payload = root?.data ?? root?.Data ?? root ?? {};
  if (typeof payload === "string") return payload;
  return String(
    payload?.qrToken ??
    payload?.token ??
    payload?.QrToken ??
    payload?.value ??
    "",
  );
}

const StudentQrCard = () => {
  const { user } = useAuthContext();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [qrToken, setQrToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const studentId = useMemo(() => user?.id ?? "", [user?.id]);
  const fullName = useMemo(
    () => [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "Student",
    [user],
  );
  const className = useMemo(() => {
    const rd = user?.roleData;
    if (rd && isStudentRoleData(rd)) return rd.classroom?.className ?? "";
    return "";
  }, [user]);

  const cacheKey = studentId ? `${QR_CACHE_PREFIX}${studentId}` : null;

  const fetchToken = async (silent = false) => {
    if (!studentId) return;
    if (!silent) setLoading(true);
    try {
      const res = await attendanceService.getMyQrToken();
      const token = readTokenFromResponse(res.data);
      if (token) {
        setQrToken(token);
        if (cacheKey) localData.save(cacheKey, token);
      } else {
        throw new Error("Empty token");
      }
    } catch (error) {
      // Offline or endpoint unavailable — fall back to the student id so the QR
      // stays print-ready. The scanner tolerates a raw id token.
      setQrToken(null);
      toast.error("Could not refresh QR token — using stored identity.");
      console.warn("[StudentQrCard] failed to fetch attendance token", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!studentId || !cacheKey) return;
    const cached = localData.retrieve<string>(cacheKey);
    if (cached) {
      setQrToken(cached);
      return;
    }
    void fetchToken();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  const qrValue = useMemo(
    () => buildQrValue(studentId, qrToken),
    [studentId, qrToken],
  );

  const handleRefresh = () => {
    if (!studentId) return;
    setRefreshing(true);
    void fetchToken(true).catch(() => undefined);
  };

  const openPrintWindow = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const win = window.open("", "_blank", "width=420,height=520");
    if (!win) {
      toast.error("Popup blocked — allow popups to print your QR.");
      return;
    }
    win.document.write(
      `<!doctype html><html><head><title>Attendance QR - ${escapeHtml(fullName)}</title>` +
      `<style>body{font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:24px;color:#0f172a}` +
      `h1{margin:14px 0 4px;font-size:20px}p{margin:4px 0;color:#475569;font-size:12px}` +
      `.qr{margin:0 auto}</style></head><body>` +
      `<div class="qr"><img src="${url}" width="240" height="240" alt="Attendance QR" /></div>` +
      `<h1>${escapeHtml(fullName)}</h1>` +
      `<p>${escapeHtml(className || "Bluethub")}</p>` +
      `<p style="margin-top:16px;font-size:11px;color:#94a3b8">Bluethub attendance QR — scan at your class to be marked present</p>` +
      `</body></html>`,
    );
    win.document.close();
    setTimeout(() => {
      win.focus();
      win.print();
    }, 400);
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `attendance-qr-${studentId || "student"}.png`;
    a.click();
  };

  if (!user || !studentId) {
    return <div className="st-card p-5 text-center text-sm text-[var(--st-subtle)]">Sign in to see your attendance QR code.</div>;
  }

  return (
    <section className="st-card p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]">
          <QrCode className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold text-[var(--st-text)]">Attendance QR</h3>
          <p className="text-xs leading-relaxed text-[var(--st-subtle)]">Print it and keep it in your locker. Your teacher scans it to mark you present.</p>
        </div>
      </div>

      <div className="flex justify-center rounded-2xl border border-dashed border-[var(--st-line-strong)] bg-[var(--st-sunken)] p-4">
        {loading && !qrToken ? (
          <div className="flex size-[180px] items-center justify-center">
            <Loader2 className="size-6 animate-spin text-[var(--st-brand-fg)]" />
          </div>
        ) : (
          <QRCodeCanvas ref={canvasRef} value={qrValue} size={180} level="M" includeMargin marginSize={2} className="rounded-lg bg-white" />
        )}
      </div>

      <div className="mt-3 text-center">
        <p className="text-sm font-semibold capitalize text-[var(--st-text)]">{fullName}</p>
        {className && <p className="text-xs text-[var(--st-subtle)]">{className}</p>}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={openPrintWindow}
          disabled={loading}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--st-line)] bg-white text-sm font-semibold text-[var(--st-text)] transition-colors hover:border-[#4F61E8]/40 hover:text-[var(--st-brand-fg)] disabled:opacity-50"
        >
          <Printer className="size-4" />
          Print
        </button>
        <button
          type="button"
          onClick={handleDownload}
          disabled={loading}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#4F61E8] text-sm font-semibold text-white transition-colors hover:bg-[#3246C5] disabled:opacity-50"
        >
          <Download className="size-4" />
          Save image
        </button>
      </div>
      <button
        type="button"
        onClick={handleRefresh}
        disabled={refreshing}
        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium text-[var(--st-subtle)] transition-colors hover:text-[var(--st-brand-fg)] disabled:opacity-60"
      >
        <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
        {refreshing ? "Refreshing…" : "Refresh code"}
      </button>
    </section>
  );
};

export default StudentQrCard;
