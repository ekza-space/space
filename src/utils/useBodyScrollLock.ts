import { useEffect } from "react";

type SavedStyles = {
  bodyPosition: string;
  bodyTop: string;
  bodyLeft: string;
  bodyRight: string;
  bodyWidth: string;
  bodyPaddingRight: string;
  bodyOverflow: string;
  bodyOverscrollBehavior: string;
  docOverscrollBehavior: string;
};

export function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    if (typeof window === "undefined") return;

    const body = document.body;
    const docEl = document.documentElement;
    if (!body || !docEl) return;

    const scrollY = window.scrollY || window.pageYOffset || 0;
    const scrollbarWidth = Math.max(0, window.innerWidth - docEl.clientWidth);

    const saved: SavedStyles = {
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      bodyPaddingRight: body.style.paddingRight,
      bodyOverflow: body.style.overflow,
      bodyOverscrollBehavior: body.style.overscrollBehavior,
      docOverscrollBehavior: docEl.style.overscrollBehavior,
    };

    // Prevent document scroll on mobile (including iOS rubber-band).
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    // Compensate for scrollbar disappearance to avoid layout shift.
    if (scrollbarWidth > 0) {
      body.style.paddingRight = `${scrollbarWidth}px`;
    }
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    docEl.style.overscrollBehavior = "none";

    return () => {
      body.style.position = saved.bodyPosition;
      body.style.top = saved.bodyTop;
      body.style.left = saved.bodyLeft;
      body.style.right = saved.bodyRight;
      body.style.width = saved.bodyWidth;
      body.style.paddingRight = saved.bodyPaddingRight;
      body.style.overflow = saved.bodyOverflow;
      body.style.overscrollBehavior = saved.bodyOverscrollBehavior;
      docEl.style.overscrollBehavior = saved.docOverscrollBehavior;

      window.scrollTo(0, scrollY);
    };
  }, [locked]);
}

