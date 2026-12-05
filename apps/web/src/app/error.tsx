"use client";

import { Screen } from "@/components/ui";
import { ErrorState } from "@/components/states";

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return <Screen><ErrorState error={error} onRetry={reset} /></Screen>;
}
