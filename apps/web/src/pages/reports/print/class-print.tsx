import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader2, Printer } from "lucide-react";
import { Button, Card, CardContent, toast } from "@bluethub/ui-kit";
import { useAuthContext } from "@/contexts/auth-context";
import { getErrorMessage } from "@/utils/errors";
import { reportCardService, type ClassPrintDto, type ReportCardType } from "@/services/report-card";
import { AccessDeniedCard, CardTypeToggle, FilterSelect, GENERATOR_ROLES, NoCalendarBanner, useClassroomOptions, useCurrentTerms } from "../shared";
import { CardDocument } from "./card-document";

/** Bulk print for a whole class/term — staff-only, mirrors class-cards.tsx's
 * classroom/term pickers. Each student's card gets its own printed page. */
const ClassPrintPage = () => {
  const { user } = useAuthContext();
  const isGenerator = GENERATOR_ROLES.includes(user?.roleName ?? "");
  const { classrooms, loading: classroomsLoading } = useClassroomOptions(user);
  const { terms, hasCalendar, loading: termsLoading, currentTermId } = useCurrentTerms();
  const [searchParams] = useSearchParams();

  const [classroomId, setClassroomId] = useState(searchParams.get("classroomId") ?? "");
  const [termId, setTermId] = useState(searchParams.get("termId") ?? "");
  const [cardType, setCardType] = useState<ReportCardType>((searchParams.get("cardType") as ReportCardType) || "Term");
  const [data, setData] = useState<ClassPrintDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadProgress, setLoadProgress] = useState("");

  const effectiveTermId = termId || currentTermId || "";

  const PAGE_SIZE = 50;

  const handleLoad = async () => {
    if (!classroomId || !effectiveTermId) return;
    setLoading(true);
    setLoadProgress("");
    try {
      const first = await reportCardService.getClassPrint(classroomId, effectiveTermId, 1, PAGE_SIZE, cardType);
      let combined = first.data.data;
      for (let page = 2; page <= combined.totalPages; page++) {
        setLoadProgress(`Loading page ${page} of ${combined.totalPages}...`);
        const next = await reportCardService.getClassPrint(classroomId, effectiveTermId, page, PAGE_SIZE, cardType);
        combined = { ...next.data.data, cards: [...combined.cards, ...next.data.data.cards] };
      }
      setData(combined);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load this class's report cards."));
      reportCardService.logClientError({
        context: "class-print:load",
        message: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? err.stack : undefined,
      });
    } finally {
      setLoading(false);
    }
  };

  // Deep-linked from class-cards.tsx with both params already set — load right away.
  useEffect(() => {
    if (searchParams.get("classroomId") && searchParams.get("termId")) {
      void handleLoad();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!isGenerator) {
    return (
      <AccessDeniedCard
        title="Only admins and class/head teachers can bulk-print report cards"
        line="Ask a head teacher or admin if you need access to this page."
        backTo="/"
      />
    );
  }

  const handlePrint = () => {
    try {
      window.print();
    } catch (err) {
      toast.error("Could not open the print dialog.");
      reportCardService.logClientError({
        context: "class-print:print",
        message: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? err.stack : undefined,
      });
    }
  };

  return (
    <div className="font-poppins w-full space-y-4 p-3 md:p-4">
      <style>{"@page { size: A4; margin: 12mm; }"}</style>

      <div className="print:hidden">
        <h1 className="text-lg font-bold text-gray-900">Bulk Print — Class Cards</h1>
        {!termsLoading && !hasCalendar && <NoCalendarBanner />}

        <Card className="mt-3">
          <CardContent className="grid gap-3 pt-6 sm:grid-cols-4">
            <FilterSelect
              label="Classroom"
              value={classroomId}
              onChange={setClassroomId}
              options={classrooms.map((c) => ({ id: c.classroomId, name: c.className }))}
              placeholder={classroomsLoading ? "Loading..." : "Select classroom"}
              disabled={classroomsLoading}
            />
            <FilterSelect
              label="Term"
              value={effectiveTermId}
              onChange={setTermId}
              options={terms.map((t) => ({ id: t.id, name: t.name }))}
              placeholder={termsLoading ? "Loading..." : !hasCalendar ? "Set up the academic calendar first" : "Select term"}
              disabled={termsLoading || !hasCalendar}
            />
            <CardTypeToggle value={cardType} onChange={setCardType} />
            <div className="flex flex-col gap-1.5">
              <div className="flex items-end gap-2">
                <Button type="button" disabled={!classroomId || !effectiveTermId || loading} onClick={handleLoad} className="gap-1.5">
                  {loading ? <Loader2 className="size-3.5 animate-spin" /> : null}
                  Load class
                </Button>
                {data && (
                  <Button type="button" variant="outline" onClick={handlePrint} className="gap-1.5">
                    <Printer className="size-3.5" /> Print all ({data.cards.length})
                  </Button>
                )}
              </div>
              {loading && loadProgress && <p className="text-[11px] text-muted-foreground">{loadProgress}</p>}
            </div>
          </CardContent>
        </Card>
      </div>

      {data && (
        <div className="flex flex-col items-center gap-6">
          <p className="text-sm text-muted-foreground print:hidden">
            {data.className} — {data.termName}, {data.sessionName} · {data.cards.length} card{data.cards.length === 1 ? "" : "s"}
          </p>
          {data.cards.map((card) => {
            const verifyUrl = `${window.location.origin}/verify/report-card/${card.cardId}?token=${encodeURIComponent(card.verificationToken)}`;
            return (
              <div key={card.cardId} className="w-full print:break-after-page">
                <CardDocument card={card} verifyUrl={verifyUrl} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ClassPrintPage;
