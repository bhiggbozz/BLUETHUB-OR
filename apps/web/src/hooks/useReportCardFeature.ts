import { useEffect, useState } from "react";
import { schoolFeaturesService, REPORT_CARD_FEATURE_KEY } from "@/services/school-features";

/** Mirrors the live-class feature-flag check (pages/teacher/live-class/index.tsx)
 * so every report-card screen can show the same "not switched on yet" empty
 * state without repeating the fetch. */
export function useReportCardFeature() {
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    schoolFeaturesService
      .checkFeature(REPORT_CARD_FEATURE_KEY)
      .then((res) => {
        if (!cancelled) setEnabled(res.data.data.isEnabled);
      })
      .catch(() => {
        if (!cancelled) setEnabled(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { loading, enabled };
}
