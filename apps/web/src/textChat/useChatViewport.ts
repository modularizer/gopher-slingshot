/** Keep the phone composer inside the visual viewport when keyboards or browser chrome move. */
import { useLayoutEffect } from "react";

export function useChatViewport(open: boolean, panel: React.RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const element = panel.current;
    const viewport = window.visualViewport;
    if (!open || !element || !viewport) return;
    const fit = (): void => {
      element.style.setProperty("--chat-view-top", `${viewport.offsetTop.toString()}px`);
      element.style.setProperty("--chat-view-left", `${viewport.offsetLeft.toString()}px`);
      element.style.setProperty("--chat-view-width", `${viewport.width.toString()}px`);
      element.style.setProperty("--chat-view-height", `${viewport.height.toString()}px`);
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, [open, panel]);
}
