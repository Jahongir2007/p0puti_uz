import { useEffect, useState } from "react";
import { Hourglass } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useRateLimitStore } from "../stores/rateLimit.store";
import { BottomSheet } from "./bottomSheet.component";

// Shown when the server answers 429 Too Many Requests, for any request in the app.
// Says how long to wait when the server told us (Retry-After), and counts down.
export function RateLimitSheet() {
  const open = useRateLimitStore((s) => s.open);
  const until = useRateLimitStore((s) => s.until);
  const close = useRateLimitStore((s) => s.close);
  if (!open) return null;
  return <Sheet until={until} onClose={close} />;
}

// Rendered only while open, so the clock starts when the sheet appears
function Sheet({ until, onClose }) {
  const { t } = useTranslation("common");
  const secondsLeft = useSecondsLeft(until);

  let message;
  if (secondsLeft == null) message = t("rateLimited.message");
  else if (secondsLeft === 0) message = t("rateLimited.ready");
  else if (secondsLeft < 60) message = t("rateLimited.inSeconds", { count: secondsLeft });
  else message = t("rateLimited.inMinutes", { count: Math.ceil(secondsLeft / 60) });

  return (
    <BottomSheet
      tone="warning"
      icon={Hourglass}
      title={t("rateLimited.title")}
      message={message}
      actionLabel={t("rateLimited.ok")}
      onClose={onClose}
    />
  );
}

// Whole seconds until `until` (ms), updated every second; null when the wait is unknown
function useSecondsLeft(until) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!until) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [until]);
  return until ? Math.max(0, Math.ceil((until - now) / 1000)) : null;
}
