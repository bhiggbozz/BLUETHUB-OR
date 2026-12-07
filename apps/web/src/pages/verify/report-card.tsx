import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Loader2, ShieldCheck, ShieldX, TriangleAlert } from "lucide-react";
import { reportCardService, type VerifyCardDto } from "@/services/report-card";

type ViewState = "loading" | "error" | "result";

/** Public, logged-out page — the destination of the QR printed on every
 * report card. No route guard, no app shell: a stranger scanning with their
 * own camera has no session and should never see a login redirect. */
const VerifyReportCardPage = () => {
  const { cardId } = useParams<{ cardId: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [state, setState] = useState<ViewState>("loading");
  const [result, setResult] = useState<VerifyCardDto | null>(null);

  useEffect(() => {
    if (!cardId || !token) {
      setState("error");
      return;
    }
    reportCardService
      .verifyCard(cardId, token)
      .then((res) => {
        setResult(res.data.data);
        setState("result");
      })
      .catch(() => setState("error"));
  }, [cardId, token]);

  return (
    <div className="font-poppins flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm">
        {state === "loading" && (
          <div className="flex flex-col items-center gap-3 py-6">
            <Loader2 className="size-8 animate-spin text-chestnut" />
            <p className="text-sm text-muted-foreground">Checking this report card...</p>
          </div>
        )}

        {state === "error" && (
          <div className="flex flex-col items-center gap-3 py-4">
            <span className="flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-600">
              <TriangleAlert className="size-6" />
            </span>
            <h1 className="text-base font-semibold text-gray-900">Couldn't check this report card</h1>
            <p className="text-sm text-muted-foreground">The link may be incomplete, or something went wrong. Try scanning the QR code again.</p>
          </div>
        )}

        {state === "result" && result && !result.valid && (
          <div className="flex flex-col items-center gap-3 py-4">
            <span className="flex size-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <ShieldX className="size-6" />
            </span>
            <h1 className="text-base font-semibold text-gray-900">This report card could not be verified</h1>
            <p className="text-sm text-muted-foreground">{result.message || "This isn't a recognized, genuine report card."}</p>
          </div>
        )}

        {state === "result" && result && result.valid && (
          <div className="flex flex-col items-center gap-3 py-4">
            <span className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <ShieldCheck className="size-6" />
            </span>
            <h1 className="text-base font-semibold text-gray-900">
              Genuine {result.cardType === "CA" ? "continuous assessment report" : "report card"}
            </h1>
            <div className="mt-2 w-full space-y-1.5 rounded-lg bg-gray-50 p-3 text-left text-sm">
              {result.studentName && (
                <p>
                  <span className="text-gray-400">Student: </span>
                  <span className="font-medium text-gray-900">{result.studentName}</span>
                </p>
              )}
              {result.className && (
                <p>
                  <span className="text-gray-400">Class: </span>
                  <span className="font-medium text-gray-900">{result.className}</span>
                </p>
              )}
              {result.termName && (
                <p>
                  <span className="text-gray-400">Term: </span>
                  <span className="font-medium text-gray-900">{result.termName}</span>
                </p>
              )}
              {result.schoolName && (
                <p>
                  <span className="text-gray-400">School: </span>
                  <span className="font-medium text-gray-900">{result.schoolName}</span>
                </p>
              )}
              {result.approvedByName && (
                <p>
                  <span className="text-gray-400">Approved by: </span>
                  <span className="font-medium text-gray-900">{result.approvedByName}</span>
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VerifyReportCardPage;
