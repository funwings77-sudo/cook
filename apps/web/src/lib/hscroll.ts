"use client";

import { useEffect } from "react";

/** 가로로 넘치는 줄(칩·카드 줄)을 PC 마우스로도 넘기게 — 세로 휠을 가로로, 마우스로 끌어 넘기기.
 *  터치·트랙패드 가로 밀기는 브라우저가 그대로 처리한다. 화면 전체에 한 번만 건다. */
function scroller(el: EventTarget | null): HTMLElement | null {
  for (let n = el instanceof Element ? (el as HTMLElement) : null; n && n !== document.body; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 1) {
      const ox = getComputedStyle(n).overflowX;
      if (ox === "auto" || ox === "scroll") return n;
    }
  }
  return null;
}

export function useHorizontalScroll() {
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; // 확대 · 이미 가로 입력
      const el = scroller(e.target);
      if (!el) return;
      const max = el.scrollWidth - el.clientWidth;
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      // 끝까지 넘겼으면 페이지가 세로로 내려가게 둔다
      if ((dy > 0 && el.scrollLeft >= max - 1) || (dy < 0 && el.scrollLeft <= 0)) return;
      e.preventDefault();
      el.scrollLeft += dy;
    };

    let drag: { el: HTMLElement; x: number; left: number; moved: boolean } | null = null;
    let suppressClick = false;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      const el = scroller(t);
      if (el) drag = { el, x: e.clientX, left: el.scrollLeft, moved: false };
    };
    const onMove = (e: PointerEvent) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 6) return;
      drag.moved = true;
      drag.el.scrollLeft = drag.left - dx;
      e.preventDefault();
    };
    const onUp = () => {
      if (drag?.moved) suppressClick = true; // 끌기를 끝낸 자리의 칩이 눌리지 않게
      drag = null;
    };
    const onClick = (e: MouseEvent) => {
      if (!suppressClick) return;
      suppressClick = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const onDragStart = (e: DragEvent) => { if (drag) e.preventDefault(); }; // 링크 · 사진 끌기 대신 넘기기

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("click", onClick, true);
    window.addEventListener("dragstart", onDragStart);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("dragstart", onDragStart);
    };
  }, []);
}
