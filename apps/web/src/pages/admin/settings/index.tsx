import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import toast from "react-hot-toast";
import { AlertCircle, ArrowRight, ImageIcon, Loader2, Palette, RotateCw, Settings, ShieldCheck, Sparkles, Video } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Card,
  Skeleton,
  Switch,
} from "@bluethub/ui-kit";
import PageHeader from "@/component/page-header";
import { schoolFeaturesService, LIVE_CLASS_FEATURE_KEY, type SchoolFeatureDto } from "@/services/school-features";
import { AI_IMAGE_FEATURE_KEY } from "@/services/image-generation";
import { getErrorMessage } from "@/utils/errors";
import { localData } from "@/utils";

interface KnownFeature {
  key: string;
  label: string;
  description: string;
  /** Where teachers meet it, and what changes when it's off. */
  whereOn: string;
  whenOff: string;
  icon: typeof Video;
}

const KNOWN_FEATURES: KnownFeature[] = [
  {
    key: LIVE_CLASS_FEATURE_KEY,
    label: "Live classes",
    description: "Teachers run real-time video classes with up to 3 students, from an approved lesson.",
    whereOn: "Teachers see Live class in their app.",
    whenOff: "Teachers can’t start live classes. Recorded lessons are not affected.",
    icon: Video,
  },
  {
    key: AI_IMAGE_FEATURE_KEY,
    label: "AI image generation",
    description: "Teachers generate illustrative images for a lesson using AI.",
    whereOn: "Shown when teachers submit a lesson.",
    whenOff: "Teachers can still upload their own images, but can’t generate new ones.",
    icon: Sparkles,
  },
];

/** null = the school's setting couldn't be read (never shown as "off"). */
type FlagState = Record<string, boolean | null>;

const AdminSettings = () => {
  const outletContext = useOutletContext<{ openMobileNav?: () => void } | null>();
  const school = localData.retrieve("schoolInfo") as { schoolName?: string; logoUrl?: string } | null;

  const [flags, setFlags] = useState<FlagState>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState<KnownFeature | null>(null);

  const checkOne = (key: string) =>
    schoolFeaturesService
      .checkFeature(key)
      .then((r) => [key, !!r.data.data.isEnabled] as const)
      .catch(() => [key, null] as const);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await schoolFeaturesService.list();
      const rows: SchoolFeatureDto[] = res.data.data ?? [];
      const byKey: FlagState = Object.fromEntries(rows.map((r) => [r.featureKey, r.isEnabled]));
      // The list may not include every feature yet: check the rest one by one,
      // and mark any that still can't be read as unknown, not "off".
      const missing = KNOWN_FEATURES.filter((f) => !(f.key in byKey));
      (await Promise.all(missing.map((f) => checkOne(f.key)))).forEach(([k, v]) => (byKey[k] = v));
      setFlags(byKey);
    } catch {
      // list() itself failed (e.g. not deployed yet): fall back to per-feature checks.
      const checked = await Promise.all(KNOWN_FEATURES.map((f) => checkOne(f.key)));
      if (checked.every(([, v]) => v === null)) {
        setError("The school’s feature settings couldn’t be loaded. Check your connection and try again.");
      }
      setFlags(Object.fromEntries(checked));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recheck = async (key: string) => {
    setSavingKey(key);
    const [, v] = await checkOne(key);
    setFlags((prev) => ({ ...prev, [key]: v }));
    if (v === null) toast.error("Still couldn’t check this setting.");
    setSavingKey(null);
  };

  const apply = async (feature: KnownFeature, next: boolean) => {
    setSavingKey(feature.key);
    try {
      await schoolFeaturesService.setFeature(feature.key, next);
      setFlags((prev) => ({ ...prev, [feature.key]: next }));
      toast.success(`${feature.label} ${next ? "turned on" : "turned off"} for the whole school.`);
    } catch (err) {
      toast.error(getErrorMessage(err, `${feature.label} couldn’t be updated.`));
    } finally {
      setSavingKey(null);
    }
  };

  // Turning something off affects every teacher, so it's confirmed first.
  const handleToggle = (feature: KnownFeature, next: boolean) => {
    if (!next) setConfirmOff(feature);
    else void apply(feature, true);
  };

  const enabledCount = KNOWN_FEATURES.filter((f) => flags[f.key] === true).length;

  return (
    <div className="font-poppins">
      <div className="overflow-hidden border border-border/60 bg-background lg:rounded-2xl">
        <PageHeader
          title="School settings"
          description="Features and options that apply to your whole school."
          icon={Settings}
          onMenu={outletContext?.openMobileNav}
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() => void load()}
              disabled={loading}
              className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
            >
              <RotateCw className={loading ? "animate-spin" : ""} /> Refresh
            </Button>
          }
        />

        <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
          {/* ── School ── */}
          <Card className="flex-row items-center gap-4 p-4 sm:p-5">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-white">
              {school?.logoUrl ? (
                <img src={school.logoUrl} alt="" className="h-full w-full object-contain p-1" />
              ) : (
                <ImageIcon className="h-6 w-6 text-muted-foreground/50" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold text-foreground">{school?.schoolName || "Your school"}</p>
              <p className="text-xs text-muted-foreground">
                {loading ? "Checking features…" : `${enabledCount} of ${KNOWN_FEATURES.length} optional features on`}
              </p>
            </div>
          </Card>

          {/* ── Features ── */}
          <section className="space-y-2">
            <div className="px-1">
              <h2 className="text-sm font-semibold text-foreground">Features</h2>
              <p className="text-xs text-muted-foreground">Changes apply to everyone in the school straight away.</p>
            </div>

            {error && !loading && (
              <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                <span className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                </span>
                <Button size="sm" variant="outline" onClick={() => void load()}>
                  Try again
                </Button>
              </div>
            )}

            <Card className="gap-0 divide-y divide-border py-0">
              {KNOWN_FEATURES.map((feature) => {
                const state = flags[feature.key];
                const unknown = !loading && (state === null || state === undefined);
                const on = state === true;
                const busy = savingKey === feature.key;
                const Icon = feature.icon;
                return (
                  <div key={feature.key} className="flex items-start gap-4 p-4 sm:p-5">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        on ? "bg-chestnut/10 text-chestnut" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-foreground">{feature.label}</p>
                        {loading ? (
                          <Skeleton className="h-5 w-12 rounded-full" />
                        ) : unknown ? (
                          <Badge variant="warning">Couldn’t check</Badge>
                        ) : on ? (
                          <Badge variant="success">On</Badge>
                        ) : (
                          <Badge variant="outline">Off</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{feature.description}</p>
                      {!loading && !unknown && (
                        <p className="mt-1.5 text-[11px] text-muted-foreground">{on ? feature.whereOn : feature.whenOff}</p>
                      )}
                      {unknown && (
                        <button
                          type="button"
                          onClick={() => void recheck(feature.key)}
                          disabled={busy}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-chestnut hover:underline disabled:opacity-50"
                        >
                          <RotateCw className={`h-3 w-3 ${busy ? "animate-spin" : ""}`} /> Check again
                        </button>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2 pt-1">
                      {busy && !unknown && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                      <Switch
                        checked={on}
                        onCheckedChange={(next) => handleToggle(feature, next)}
                        disabled={loading || unknown || busy}
                        aria-label={`${feature.label}: ${on ? "on" : "off"}`}
                      />
                    </div>
                  </div>
                );
              })}
            </Card>
          </section>

          {/* ── Related settings ── */}
          <section className="space-y-2">
            <h2 className="px-1 text-sm font-semibold text-foreground">More settings</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <RelatedLink to="/admin/school-branding" icon={Palette} title="School branding" line="Your logo across every app." />
              <RelatedLink to="/admin/admin-permissions" icon={ShieldCheck} title="Admin permissions" line="What each administrator can do." />
            </div>
          </section>
        </div>
      </div>

      <AlertDialog open={!!confirmOff} onOpenChange={(o) => !o && setConfirmOff(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Turn off {confirmOff?.label.toLowerCase()}?</AlertDialogTitle>
            <AlertDialogDescription>{confirmOff?.whenOff} You can turn it back on at any time.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it on</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (confirmOff) void apply(confirmOff, false);
                setConfirmOff(null);
              }}
            >
              Turn off
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

function RelatedLink({ to, icon: Icon, title, line }: { to: string; icon: typeof Palette; title: string; line: string }) {
  return (
    <Link
      to={to}
      className="group flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-chestnut/30 hover:bg-chestnut/[0.03]"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-chestnut/10 text-chestnut">
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground">{title}</span>
        <span className="block text-xs text-muted-foreground">{line}</span>
      </span>
      <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

export default AdminSettings;
