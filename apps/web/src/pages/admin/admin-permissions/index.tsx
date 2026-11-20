import { useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import toast from "react-hot-toast";
import { ChevronLeft, ChevronRight, KeyRound, Loader2, Pencil, ShieldAlert, ShieldCheck, Users } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Switch,
} from "@bluethub/ui-kit";
import TitleBar from "@/shared/title-bar";
import {
  adminPermissionsService,
  getAllPermissionFlags,
  getPermissionName,
  type AdminPermissionDto,
} from "@/services/admin-permissions";
import { useAuthContext } from "@/contexts/auth-context";

const PAGE_SIZE = 10;

/**
 * The nine flags, grouped by area so an admin's access reads at a glance.
 * Names come from getPermissionName, so the backend mapping stays the source
 * of truth; any flag not listed here falls into "Other".
 */
const GROUPS: { title: string; flags: number[] }[] = [
  { title: "Lessons", flags: [2, 32, 1] },
  { title: "People", flags: [128, 4, 8] },
  { title: "School setup", flags: [64, 256] },
  { title: "Insight", flags: [16] },
];

function groupedFlags(all: number[]) {
  const known = new Set(GROUPS.flatMap((g) => g.flags));
  const other = all.filter((f) => !known.has(f));
  return [
    ...GROUPS.map((g) => ({ ...g, flags: g.flags.filter((f) => all.includes(f)) })),
    ...(other.length ? [{ title: "Other", flags: other }] : []),
  ].filter((g) => g.flags.length > 0);
}

function formatDate(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)).toUpperCase() || "A";
}

function errorMessage(error: unknown, fallback: string): string {
  const err = error as { response?: { data?: { responseMessage?: string } }; message?: string };
  return err?.response?.data?.responseMessage ?? err?.message ?? fallback;
}

const AdminPermissions = () => {
  const { user, isLoading: authLoading } = useAuthContext();
  const { openMobileNav } = useOutletContext<{ openMobileNav: () => void }>();
  const navigate = useNavigate();

  const [permissions, setPermissions] = useState<AdminPermissionDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [pageNumber, setPageNumber] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // The admin open in the edit sheet, and the draft of their permissions.
  const [editing, setEditing] = useState<AdminPermissionDto | null>(null);
  const [draft, setDraft] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  const isSuperAdmin = user?.roleName === "SuperAdministrator";
  const allFlags = useMemo(() => getAllPermissionFlags().map((p) => p.flag), []);
  const groups = useMemo(() => groupedFlags(allFlags), [allFlags]);

  const fetchPermissions = async () => {
    setLoading(true);
    try {
      const { data } = await adminPermissionsService.getAllAdminPermissions(pageNumber, PAGE_SIZE);
      const payload = (data as any)?.data ?? data;
      setPermissions(payload?.adminPermissions ?? []);
      setTotalPages(payload?.totalPages ?? 1);
      setTotalCount(payload?.totalCount ?? 0);
    } catch (error) {
      toast.error(errorMessage(error, "Failed to load admin permissions"));
      setPermissions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isSuperAdmin) void fetchPermissions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageNumber, isSuperAdmin]);

  const openEditor = (admin: AdminPermissionDto) => {
    setEditing(admin);
    setDraft([...admin.permissions]);
  };

  const closeEditor = () => {
    if (saving) return;
    setEditing(null);
    setDraft([]);
  };

  const toggle = (flag: number) => setDraft((prev) => (prev.includes(flag) ? prev.filter((p) => p !== flag) : [...prev, flag]));

  const setGroup = (flags: number[], on: boolean) =>
    setDraft((prev) => (on ? Array.from(new Set([...prev, ...flags])) : prev.filter((p) => !flags.includes(p))));

  const added = editing ? draft.filter((f) => !editing.permissions.includes(f)) : [];
  const removed = editing ? editing.permissions.filter((f) => !draft.includes(f)) : [];
  const dirty = added.length > 0 || removed.length > 0;

  const save = async () => {
    if (!editing || !dirty || draft.length === 0) return;
    setSaving(true);
    try {
      const { data } = await adminPermissionsService.assignAdminPermissions({ adminUserId: editing.userId, permissions: draft });
      const response = (data as any)?.data ?? {};
      toast.success(`Permissions updated for ${response.adminName ?? editing.userName}`);
      setEditing(null);
      setDraft([]);
      void fetchPermissions();
    } catch (error) {
      toast.error(errorMessage(error, "Failed to update permissions"));
    } finally {
      setSaving(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-chestnut" />
      </div>
    );
  }

  if (!isSuperAdmin) {
    return (
      <div className="font-poppins p-5 sm:p-7">
        <Card className="mx-auto max-w-lg items-center gap-3 px-6 py-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <ShieldAlert className="h-6 w-6" />
          </span>
          <h2 className="text-base font-semibold text-foreground">Only Super Administrators can manage permissions</h2>
          <p className="text-sm text-muted-foreground">Ask a Super Administrator in your school if you need access to something.</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => navigate("/admin")}>
            Back to dashboard
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="font-poppins lg:p-3">
      <div className="overflow-hidden border border-border/60 bg-background lg:rounded-2xl">
        <TitleBar title="Admin Permissions" hasVertical hasBackIcons onBack={() => navigate(-1)} hasMenu={() => openMobileNav()} />

        <div className="mx-auto max-w-5xl space-y-5 p-3 sm:p-5 lg:p-7">
          {/* ── Intro ── */}
          <Card className="gap-0 overflow-hidden py-0">
            <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-chestnut text-white">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <div>
                  <h1 className="text-base font-semibold text-foreground">Choose what each administrator can do</h1>
                  <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground">
                    Super Administrators can do everything. For each Administrator, switch on only the areas they look after. Changes apply the
                    next time they sign in or refresh.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-6 sm:pl-6">
                <Stat label="Administrators" value={loading ? "…" : totalCount} />
                <Stat label="Permissions" value={allFlags.length} />
              </div>
            </div>
          </Card>

          {/* ── Admin list ── */}
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Card key={i} className="gap-3 p-5">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="space-y-2">
                      <Skeleton className="h-3.5 w-40" />
                      <Skeleton className="h-3 w-56" />
                    </div>
                  </div>
                  <Skeleton className="h-6 w-full" />
                </Card>
              ))}
            </div>
          ) : permissions.length === 0 ? (
            <Card className="items-center gap-2 px-6 py-14 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-chestnut/10 text-chestnut">
                <Users className="h-6 w-6" />
              </span>
              <p className="text-sm font-semibold text-foreground">No administrators to manage yet</p>
              <p className="text-xs text-muted-foreground">Administrators appear here once they have been registered in your school.</p>
            </Card>
          ) : (
            <ul className="space-y-3">
              {permissions.map((admin) => (
                <li key={admin.id}>
                  <AdminCard admin={admin} groups={groups} total={allFlags.length} onEdit={() => openEditor(admin)} />
                </li>
              ))}
            </ul>
          )}

          {/* ── Pagination ── */}
          {!loading && totalPages > 1 && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs tabular-nums text-muted-foreground">
                Page {pageNumber} of {totalPages} · {totalCount} administrators
              </p>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                  disabled={pageNumber === 1}
                  aria-label="Previous page"
                >
                  <ChevronLeft />
                </Button>
                {Array.from({ length: Math.min(5, totalPages) }).map((_, i) => {
                  const page = Math.min(Math.max(1, pageNumber - 2), Math.max(1, totalPages - 4)) + i;
                  if (page > totalPages) return null;
                  return (
                    <Button
                      key={page}
                      variant={page === pageNumber ? "default" : "outline"}
                      size="sm"
                      className="h-8 min-w-8 px-2"
                      onClick={() => setPageNumber(page)}
                      aria-current={page === pageNumber ? "page" : undefined}
                    >
                      {page}
                    </Button>
                  );
                })}
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
                  disabled={pageNumber === totalPages}
                  aria-label="Next page"
                >
                  <ChevronRight />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Edit sheet ── */}
      <Sheet open={!!editing} onOpenChange={(open) => !open && closeEditor()}>
        <SheetContent className="w-full gap-0 sm:max-w-md">
          {editing && (
            <>
              <SheetHeader className="border-b border-border p-5">
                <SheetTitle className="flex items-center gap-2 text-base">
                  <KeyRound className="h-4 w-4 text-chestnut" /> Edit permissions
                </SheetTitle>
                <SheetDescription className="text-xs">
                  {editing.userName} · {editing.email}
                </SheetDescription>
              </SheetHeader>

              <div className="flex-1 space-y-6 overflow-y-auto p-5">
                {groups.map((group) => {
                  const allOn = group.flags.every((f) => draft.includes(f));
                  return (
                    <section key={group.title}>
                      <div className="mb-2 flex items-center justify-between">
                        <h3 className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{group.title}</h3>
                        {group.flags.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setGroup(group.flags, !allOn)}
                            className="text-[11px] font-semibold text-chestnut hover:underline"
                          >
                            {allOn ? "Turn all off" : "Turn all on"}
                          </button>
                        )}
                      </div>
                      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                        {group.flags.map((flag) => {
                          const on = draft.includes(flag);
                          const changed = on !== editing.permissions.includes(flag);
                          const id = `perm-${flag}`;
                          return (
                            <li key={flag}>
                              <label htmlFor={id} className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-3 hover:bg-chestnut/[0.03]">
                                <span className="flex items-center gap-2 text-sm text-foreground">
                                  {getPermissionName(flag)}
                                  {changed && (
                                    <Badge variant={on ? "success" : "warning"} className="text-[10px]">
                                      {on ? "Adding" : "Removing"}
                                    </Badge>
                                  )}
                                </span>
                                <Switch id={id} checked={on} onCheckedChange={() => toggle(flag)} disabled={saving} />
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  );
                })}
              </div>

              <SheetFooter className="gap-3 border-t border-border p-5">
                <p className="text-[11px] text-muted-foreground" aria-live="polite">
                  {draft.length === 0
                    ? "Keep at least one permission switched on."
                    : dirty
                      ? `${added.length} to add · ${removed.length} to remove · ${draft.length} of ${allFlags.length} after saving`
                      : `No changes yet · ${draft.length} of ${allFlags.length} switched on`}
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={closeEditor} disabled={saving}>
                    Cancel
                  </Button>
                  <Button className="flex-1" onClick={save} disabled={!dirty || draft.length === 0 || saving}>
                    {saving && <Loader2 className="animate-spin" />}
                    {saving ? "Saving..." : "Save changes"}
                  </Button>
                </div>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
};

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <p className="text-xl font-semibold tabular-nums text-foreground">{value}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </div>
  );
}

function AdminCard({
  admin,
  groups,
  total,
  onEdit,
}: {
  admin: AdminPermissionDto;
  groups: { title: string; flags: number[] }[];
  total: number;
  onEdit: () => void;
}) {
  const count = admin.permissions.length;
  const pct = total ? (count / total) * 100 : 0;

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-chestnut/10 text-xs font-semibold text-chestnut ring-1 ring-chestnut/15"
          >
            {initialsOf(admin.userName)}
          </span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
              <span className="truncate">{admin.userName}</span>
              <Badge variant="outline" className="text-[10px]">
                {admin.roleName}
              </Badge>
            </p>
            <p className="truncate text-xs text-muted-foreground">{admin.email}</p>
          </div>
        </div>

        <div className="flex items-center gap-4 sm:shrink-0">
          <div className="w-32">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Access</span>
              <span className="font-semibold tabular-nums text-foreground">
                {count} of {total}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-chestnut/10">
              <div className="h-full rounded-full bg-chestnut" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <Button size="sm" onClick={onEdit} className="ml-auto sm:ml-0">
            <Pencil /> Edit permissions
          </Button>
        </div>
      </div>

      <div className="grid gap-4 border-t border-border p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{group.title}</p>
            <ul className="mt-2 space-y-1.5">
              {group.flags.map((flag) => {
                const on = admin.permissions.includes(flag);
                return (
                  <li key={flag} className={`flex items-center gap-2 text-xs ${on ? "text-foreground" : "text-muted-foreground/70"}`}>
                    <span
                      aria-hidden
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${on ? "bg-chestnut" : "border border-muted-foreground/40"}`}
                    />
                    {getPermissionName(flag)}
                    <span className="sr-only">{on ? ": allowed" : ": not allowed"}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <p className="border-t border-border px-4 py-2.5 text-[11px] text-muted-foreground sm:px-5">
        Set up by {admin.createdByName || "unknown"}
        {admin.creationDate && ` · ${formatDate(admin.creationDate)}`}
      </p>
    </Card>
  );
}

export default AdminPermissions;
