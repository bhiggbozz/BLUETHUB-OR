import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Check, CheckCircle2, ImageIcon, Loader2, Menu, Palette, Upload, X } from 'lucide-react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { AxiosError } from 'axios';
import { Button, Card } from '@bluethub/ui-kit';
import { localData } from '@/utils';
import { schoolService } from '@/services/school';

type UploadState = 'idle' | 'selected' | 'uploading' | 'success' | 'error';

interface PreviewFile {
    file: File;
    preview: string;
    size: string;
    width?: number;
    height?: number;
}

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED = ['image/png', 'image/jpeg', 'image/svg+xml'];

function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type SchoolInfo = { schoolName?: string; logoUrl?: string } | null;

/**
 * School branding: upload the logo shown across every app. An admin whose
 * school has no logo yet is sent here by the admin layout, so this page also
 * acts as first-time setup.
 */
export default function UploadSchoolLogoPage() {
    const navigate = useNavigate();
    const { openMobileNav } = useOutletContext<{ openMobileNav: () => void }>();
    const fileRef = useRef<HTMLInputElement>(null);
    const [state, setState] = useState<UploadState>('idle');
    const [dragging, setDragging] = useState(false);
    const [selected, setSelected] = useState<PreviewFile | null>(null);
    const [progress, setProgress] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [school, setSchool] = useState<SchoolInfo>(() => localData.retrieve('schoolInfo') as SchoolInfo);

    const currentLogo = school?.logoUrl || null;
    const isFirstSetup = !currentLogo;
    const schoolName = school?.schoolName || 'Your school';

    // Release the local preview URL when it's replaced or the page closes.
    useEffect(() => () => { if (selected) URL.revokeObjectURL(selected.preview); }, [selected]);

    const validate = (file: File): string | null => {
        if (!ALLOWED.includes(file.type)) return 'That file type isn’t supported. Use a PNG, JPG or SVG image.';
        if (file.size > MAX_BYTES) return `That file is ${formatBytes(file.size)}. Logos must be 2MB or smaller.`;
        return null;
    };

    const handleFile = (file: File) => {
        const err = validate(file);
        if (err) { setError(err); setState('error'); return; }
        setError(null);
        const preview = URL.createObjectURL(file);
        setSelected({ file, preview, size: formatBytes(file.size) });
        setState('selected');
        // Read the real pixel size so the guidelines can be checked, not just stated.
        const img = new Image();
        img.onload = () => setSelected((s) => (s && s.preview === preview ? { ...s, width: img.naturalWidth, height: img.naturalHeight } : s));
        img.src = preview;
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files[0];
        if (file) handleFile(file);
    };

    const handleUpload = async () => {
        if (!selected) return;
        setState('uploading');
        setProgress(null);
        setError(null);
        try {
            const res = await schoolService.schoolLogo(selected.file, setProgress);
            if (!res.data.status || res.data.status === 'failed') {
                setError(res.data.responseMessage || 'The logo couldn’t be uploaded. Try again.');
                setState('error');
                return;
            }
            const logoUrl = (res.data.data as { logoUrl?: string } | null)?.logoUrl ?? selected.preview;
            const currentSchool = localData.retrieve('school') as SchoolInfo;
            localData.save('school', { ...currentSchool, logoUrl });
            const nextInfo = { ...(localData.retrieve('schoolInfo') as object | null), logoUrl };
            localData.save('schoolInfo', nextInfo);
            setSchool(nextInfo as SchoolInfo);
            setSelected(null);
            setState('success');
        } catch (err) {
            const msg =
                err instanceof AxiosError
                    ? err.response?.data?.responseMessage ?? err.response?.data?.message ?? err.message
                    : (err as Error).message;
            setError(msg || 'The logo couldn’t be uploaded. Try again.');
            setState('error');
        }
    };

    const handleReset = () => {
        setSelected(null);
        setState('idle');
        setProgress(null);
        setError(null);
        if (fileRef.current) fileRef.current.value = '';
    };

    const logoForPreview = selected?.preview ?? currentLogo;
    const notSquare = selected?.width && selected?.height ? Math.abs(selected.width / selected.height - 1) > 0.1 : false;
    const tooSmall = selected?.width && selected?.height ? Math.min(selected.width, selected.height) < 256 : false;

    return (
        <div className="font-poppins">
            <div className="overflow-hidden border border-border/60 bg-background lg:rounded-2xl">
                {/* ── Header ── */}
                <header className="flex items-center gap-3 bg-chestnut px-4 py-4 sm:px-6 sm:py-5 dark:bg-chestnut/20">
                    <button type="button" onClick={openMobileNav} className="shrink-0 text-white lg:hidden" aria-label="Open navigation">
                        <Menu className="h-5 w-5" />
                    </button>
                    <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white lg:flex">
                        <Palette className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0">
                        <h1 className="truncate text-base font-semibold text-white">School branding</h1>
                        <p className="hidden truncate text-xs text-white/70 sm:block">
                            Your logo appears on every dashboard, sidebar and the parent app.
                        </p>
                    </div>
                </header>

                <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
                    {isFirstSetup && state !== 'success' && (
                        <div role="status" className="flex items-start gap-3 rounded-xl border border-chestnut/20 bg-chestnut/5 px-4 py-3">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-chestnut" />
                            <div className="text-sm">
                                <p className="font-semibold text-foreground">Add your school’s logo to finish setting up</p>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                    The admin area opens this page until a logo is uploaded.
                                </p>
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
                        {/* ── Left: current logo + upload ── */}
                        <div className="space-y-4">
                            <Card className="flex-row items-center gap-4 p-4">
                                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-white">
                                    {currentLogo ? (
                                        <img src={currentLogo} alt={`${schoolName} current logo`} className="h-full w-full object-contain p-1" />
                                    ) : (
                                        <ImageIcon className="h-6 w-6 text-muted-foreground/50" />
                                    )}
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Current logo</p>
                                    <p className="truncate text-sm font-semibold text-foreground">{schoolName}</p>
                                    <p className="text-xs text-muted-foreground">
                                        {currentLogo ? 'Live everywhere now. Upload below to replace it.' : 'No logo yet. The Bluethub logo is shown instead.'}
                                    </p>
                                </div>
                            </Card>

                            {(state === 'idle' || state === 'error') && (
                                <div
                                    role="button"
                                    tabIndex={0}
                                    aria-label="Choose a logo file"
                                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileRef.current?.click(); } }}
                                    onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                                    onDragLeave={() => setDragging(false)}
                                    onDrop={handleDrop}
                                    onClick={() => fileRef.current?.click()}
                                    className={`flex cursor-pointer flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-colors focus-visible:outline-2 focus-visible:outline-chestnut ${
                                        dragging ? 'border-chestnut bg-chestnut/5' : 'border-chestnut/25 bg-card hover:border-chestnut/50 hover:bg-chestnut/[0.02]'
                                    }`}
                                >
                                    <span className={`flex h-14 w-14 items-center justify-center rounded-full ${dragging ? 'bg-chestnut/10 text-chestnut' : 'bg-muted text-muted-foreground'}`}>
                                        <Upload className="h-6 w-6" />
                                    </span>
                                    <div>
                                        <p className="text-sm font-semibold text-foreground">
                                            Drag and drop your logo here, or <span className="text-chestnut underline-offset-2 hover:underline">browse files</span>
                                        </p>
                                        <p className="mt-1 text-xs text-muted-foreground">PNG, JPG or SVG · up to 2MB · square works best</p>
                                    </div>
                                    <input
                                        ref={fileRef}
                                        type="file"
                                        accept="image/png,image/jpeg,image/svg+xml"
                                        className="hidden"
                                        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
                                    />
                                </div>
                            )}

                            {state === 'error' && error && (
                                <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                                    <X className="mt-0.5 h-4 w-4 shrink-0" />
                                    {error}
                                </div>
                            )}

                            {(state === 'selected' || state === 'uploading') && selected && (
                                <Card className="gap-4 p-4">
                                    <div className="flex items-center gap-4">
                                        <img src={selected.preview} alt="New logo preview" className="h-16 w-16 shrink-0 rounded-xl border border-border bg-white object-contain p-1" />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-semibold text-foreground">{selected.file.name}</p>
                                            <p className="mt-0.5 text-xs text-muted-foreground">
                                                {selected.size}
                                                {selected.width && selected.height && ` · ${selected.width}×${selected.height}px`}
                                            </p>
                                        </div>
                                        {state === 'selected' && (
                                            <Button variant="ghost" size="icon-sm" onClick={handleReset} aria-label="Remove this file">
                                                <X />
                                            </Button>
                                        )}
                                    </div>

                                    {state === 'uploading' && (
                                        <div>
                                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-chestnut/10">
                                                {progress === null ? (
                                                    <div className="h-full w-1/3 animate-pulse rounded-full bg-chestnut" />
                                                ) : (
                                                    <div className="h-full rounded-full bg-chestnut transition-[width]" style={{ width: `${progress}%` }} />
                                                )}
                                            </div>
                                            <p className="mt-1 text-[11px] text-muted-foreground" aria-live="polite">
                                                Uploading{progress !== null ? `… ${progress}%` : '…'}
                                            </p>
                                        </div>
                                    )}

                                    {state === 'selected' && (notSquare || tooSmall) && (
                                        <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                                            {notSquare && <li>This image isn’t square, so it may be cropped in round avatars.</li>}
                                            {tooSmall && <li>This image is small, so it may look blurry. 512×512px or larger is best.</li>}
                                        </ul>
                                    )}

                                    {state === 'selected' && (
                                        <div className="flex gap-2">
                                            <Button onClick={handleUpload}>
                                                <Upload /> {isFirstSetup ? 'Upload logo' : 'Replace logo'}
                                            </Button>
                                            <Button variant="outline" onClick={handleReset}>
                                                Cancel
                                            </Button>
                                        </div>
                                    )}
                                    {state === 'uploading' && (
                                        <Button disabled className="w-fit">
                                            <Loader2 className="animate-spin" /> Uploading…
                                        </Button>
                                    )}
                                </Card>
                            )}

                            {state === 'success' && (
                                <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center dark:border-emerald-900 dark:bg-emerald-950/60">
                                    <div className="flex items-center gap-3">
                                        <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                        <div>
                                            <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">Logo uploaded</p>
                                            <p className="text-xs text-emerald-700 dark:text-emerald-400">
                                                It now shows across the dashboard. Other users see it next time they sign in or refresh.
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 gap-2">
                                        <Button variant="outline" size="sm" onClick={handleReset}>
                                            Upload another
                                        </Button>
                                        <Button size="sm" onClick={() => navigate('/admin')}>
                                            Go to dashboard <ArrowRight />
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* ── Right: preview + guidelines ── */}
                        <div className="space-y-4">
                            <Card className="gap-4 p-5">
                                <div>
                                    <h2 className="text-sm font-semibold text-foreground">Preview</h2>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        {selected ? 'How the new logo will look.' : currentLogo ? 'How your logo looks now.' : 'Choose a file to preview it.'}
                                    </p>
                                </div>

                                <PreviewRow label="Sidebar, light mode">
                                    <div className="flex items-center gap-2 rounded-lg border border-border bg-white px-2.5 py-2">
                                        <LogoImg src={logoForPreview} className="h-6" />
                                        <span className="truncate text-[11px] font-semibold text-[#292382]">{schoolName}</span>
                                    </div>
                                </PreviewRow>
                                <PreviewRow label="Sidebar, dark mode">
                                    <div className="flex items-center gap-2 rounded-lg bg-[#0a0a0a] px-2.5 py-2">
                                        <span className="rounded-sm bg-white p-0.5">
                                            <LogoImg src={logoForPreview} className="h-5" />
                                        </span>
                                        <span className="truncate text-[11px] font-semibold text-zinc-100">{schoolName}</span>
                                    </div>
                                </PreviewRow>
                                <PreviewRow label="Round avatar">
                                    <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border border-border bg-white">
                                        <LogoImg src={logoForPreview} className="h-full w-full object-cover" />
                                    </span>
                                </PreviewRow>
                            </Card>

                            <Card className="gap-3 p-5">
                                <h2 className="text-sm font-semibold text-foreground">Logo guidelines</h2>
                                <ul className="space-y-2.5">
                                    {[
                                        'A square image, 512×512px or larger, so round avatars don’t crop it oddly.',
                                        'A transparent background (PNG or SVG) looks best on light and dark screens.',
                                        '2MB or smaller, so it loads quickly in the parent and teacher apps.',
                                    ].map((g) => (
                                        <li key={g} className="flex items-start gap-2.5 text-xs leading-relaxed text-muted-foreground">
                                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-chestnut" />
                                            {g}
                                        </li>
                                    ))}
                                </ul>
                            </Card>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function PreviewRow({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">{label}</span>
            <div className="min-w-0 max-w-[60%]">{children}</div>
        </div>
    );
}

function LogoImg({ src, className }: { src: string | null; className?: string }) {
    if (!src) return <ImageIcon className="h-4 w-4 text-muted-foreground/50" />;
    return <img src={src} alt="" className={`w-auto object-contain ${className ?? ''}`} />;
}
