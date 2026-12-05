import type { ReactNode } from "react";

/**
 * 웹도 모바일 한 칸 배치(DESIGN §10.1): 패널은 항상 본문 아래(paneFirst면 위)에 쌓는다.
 */
export function SplitView({ children, pane, paneLabel, paneFirst, className = "" }: {
  children: ReactNode; pane: ReactNode; paneLabel: string; paneFirst?: boolean; className?: string;
}) {
  return (
    <div className={`flex flex-col ${className}`}>
      <div className={`min-w-0 ${paneFirst ? "order-2" : ""}`}>{children}</div>
      <aside aria-label={paneLabel} className={paneFirst ? "order-1 mb-6" : "mt-8"}>
        {pane}
      </aside>
    </div>
  );
}
