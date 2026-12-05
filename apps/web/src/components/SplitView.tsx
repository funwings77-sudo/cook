import type { ReactNode } from "react";

/**
 * 넓은 화면(1024px 이상): 가운데 본문 + 오른쪽 상세 패널(DESIGN §9).
 * 좁은 화면에서는 패널이 본문 아래(paneFirst면 위)로 내려온다.
 */
export function SplitView({ children, pane, paneLabel, paneFirst, className = "" }: {
  children: ReactNode; pane: ReactNode; paneLabel: string; paneFirst?: boolean; className?: string;
}) {
  return (
    <div className={`flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-10 ${className}`}>
      <div className={`min-w-0 ${paneFirst ? "order-2 lg:order-none" : ""}`}>{children}</div>
      <aside aria-label={paneLabel} className={`lg:sticky lg:top-6 lg:mt-0 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto ${paneFirst ? "order-1 mb-6 lg:order-none lg:mb-0" : "mt-8"}`}>
        {pane}
      </aside>
    </div>
  );
}
