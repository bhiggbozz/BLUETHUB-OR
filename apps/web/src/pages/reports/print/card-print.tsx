import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { Button, toast } from "@bluethub/ui-kit";
import { getErrorMessage } from "@/utils/errors";
import { reportCardService, type CardPrintDto } from "@/services/report-card";
import { AccessDeniedCard } from "../shared";
import { CardDocument } from "./card-document";

/** Mounted under every role that can legitimately see a published card
 * (admin/teacher reports, the student's own report-cards, a parent's child's
 * report-cards) — authorization is server-side, by relationship, so this
 * page itself has no role gate beyond "did the fetch succeed". */
const CardPrintPage = () => {
  const { cardId } = useParams<{ cardId: string }>();
  const navigate = useNavigate();

  const [card, setCard] = useState<CardPrintDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    if (!cardId) return;
    setLoading(true);
    reportCardService
      .getCardPrint(cardId)
      .then((res) => setCard(res.data.data))
      .catch((err) => {
        const status = err?.response?.status;
        if (status === 403 || status === 404) {
          setForbidden(true);
        } else {
          toast.error(getErrorMessage(err, "Failed to load this report card."));
          reportCardService.logClientError({
            context: "card-print:load",
            message: err?.message ?? "Unknown error",
            stack: err?.stack,
            cardId,
          });
        }
      })
      .finally(() => setLoading(false));
  }, [cardId]);

  const handlePrint = () => {
    try {
      window.print();
    } catch (err) {
      toast.error("Could not open the print dialog.");
      reportCardService.logClientError({
        context: "card-print:print",
        message: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? err.stack : undefined,
        cardId,
      });
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="size-8 animate-spin text-chestnut" />
      </div>
    );
  }

  if (forbidden) {
    return (
      <AccessDeniedCard
        title="You don't have access to this report card"
        line="Ask a teacher or admin if you believe this is a mistake."
        backTo="/"
      />
    );
  }

  if (!card) return null;

  const verifyUrl = `${window.location.origin}/verify/report-card/${card.cardId}?token=${encodeURIComponent(card.verificationToken)}`;

  return (
    <div className="font-poppins flex w-full flex-col items-center gap-4 p-3 md:p-4">
      <style>{"@page { size: A4; margin: 12mm; }"}</style>

      <div className="flex w-full max-w-2xl items-center justify-between print:hidden">
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => navigate(-1)}>
          <ArrowLeft className="size-3.5" /> Back
        </Button>
        <Button type="button" size="sm" className="gap-1.5 bg-chestnut text-white hover:bg-chestnut/90" onClick={handlePrint}>
          <Printer className="size-3.5" /> Print
        </Button>
      </div>

      <CardDocument card={card} verifyUrl={verifyUrl} />
    </div>
  );
};

export default CardPrintPage;
