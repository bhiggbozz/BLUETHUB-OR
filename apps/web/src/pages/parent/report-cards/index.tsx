import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { ChevronRight, FileText, Loader2 } from "lucide-react";
import { Card, CardContent } from "@bluethub/ui-kit";
import { getErrorMessage } from "@/utils/errors";
import { reportCardService, type ReportCardListItemDto } from "@/services/report-card";
import { CardTypeBadge, EmptyCard, StatusBadge } from "@/pages/reports/shared";
import type { ParentChild } from "@/services/parent";
import { ChildrenGate } from "../component/ui/children-gate";
import { Skeleton } from "../component/ui/feedback";
import { childName } from "../lib/format";

const ParentReportCards = () => (
  <ChildrenGate
    skeleton={
      <div className="space-y-3">
        <Skeleton className="h-8 w-48 rounded-lg" />
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-16 w-full rounded-2xl" />
      </div>
    }
  >
    {(child) => <ReportCardsBody child={child} />}
  </ChildrenGate>
);

function ReportCardsBody({ child }: { child: ParentChild }) {
  const navigate = useNavigate();
  const [cards, setCards] = useState<ReportCardListItemDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    reportCardService
      .getChildCards(child.studentId)
      .then((res) => setCards(res.data.data))
      .catch((err) => toast.error(getErrorMessage(err, "Failed to load report cards.")))
      .finally(() => setLoading(false));
  }, [child.studentId]);

  return (
    <div className="font-poppins w-full space-y-4">
      <h1 className="text-lg font-bold text-gray-900">{childName(child)}'s Report Cards</h1>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-7 animate-spin text-chestnut" />
        </div>
      ) : cards.length === 0 ? (
        <EmptyCard
          icon={FileText}
          title="No report cards yet"
          line="Published report cards for this child's terms will show up here."
        />
      ) : (
        <div className="space-y-2">
          {cards.map((c) => (
            <Card key={c.cardId} className="cursor-pointer transition-colors hover:border-chestnut/40" onClick={() => navigate(`${c.cardId}/print`)}>
              <CardContent className="flex items-center justify-between py-4">
                <div>
                  <p className="text-sm font-semibold text-gray-900">
                    {c.termName} — {c.sessionName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {c.className} · {c.averageScore != null ? `Average: ${c.averageScore}%` : "No average yet"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <CardTypeBadge cardType={c.cardType} />
                  <StatusBadge status={c.status} />
                  <ChevronRight className="size-4 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default ParentReportCards;
