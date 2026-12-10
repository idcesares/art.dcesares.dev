import { navigate } from "astro:transitions/client";

let teardownCurrent: (() => void) | null = null;
let swapTeardownBound = false;

function cleanupExhibition(): void {
  if (teardownCurrent) {
    teardownCurrent();
    teardownCurrent = null;
  }
}

export function initExhibition(): void {
  cleanupExhibition();

  if (!swapTeardownBound) {
    swapTeardownBound = true;
    document.addEventListener("astro:before-swap", cleanupExhibition);
  }

  const stage = document.querySelector<HTMLElement>("[data-exhibition-stage]");
  if (!stage) return;

  const shell = document.querySelector<HTMLElement>(".exh-shell");
  const drawer = document.querySelector<HTMLElement>("[data-metadata-drawer]");
  const backdrop = document.querySelector<HTMLElement>("[data-drawer-backdrop]");
  const toggleBtn = document.querySelector<HTMLButtonElement>("[data-drawer-toggle]");
  const closeBtn = document.querySelector<HTMLButtonElement>("[data-drawer-close]");
  const prevLink = document.querySelector<HTMLAnchorElement>("[data-exh-prev]");
  const nextLink = document.querySelector<HTMLAnchorElement>("[data-exh-next]");

  function setDrawerOpen(open: boolean): void {
    if (!drawer || !backdrop) return;
    drawer.setAttribute("data-open", String(open));
    drawer.setAttribute("aria-hidden", String(!open));
    backdrop.setAttribute("data-open", String(open));
    toggleBtn?.setAttribute("aria-expanded", String(open));
    if (shell) {
      shell.inert = open;
    }
    if (open) {
      requestAnimationFrame(() => closeBtn?.focus());
    } else {
      toggleBtn?.focus();
    }
  }

  function isDrawerOpen(): boolean {
    return drawer?.getAttribute("data-open") === "true";
  }

  const onToggleClick = () => setDrawerOpen(!isDrawerOpen());
  const onCloseClick = () => setDrawerOpen(false);
  const onBackdropClick = () => setDrawerOpen(false);

  const onKeyDown = (event: KeyboardEvent) => {
    const aboutDialog = document.getElementById(
      "about-dialog",
    ) as HTMLDialogElement | null;
    const searchDialog = document.getElementById(
      "search-dialog",
    ) as HTMLDialogElement | null;
    if (aboutDialog?.open || searchDialog?.open) return;

    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable)
    ) {
      return;
    }

    if (event.key === "Escape") {
      if (isDrawerOpen()) {
        event.preventDefault();
        setDrawerOpen(false);
      } else {
        event.preventDefault();
        navigate("/");
      }
      return;
    }

    if (event.key === "i" || event.key === "I") {
      event.preventDefault();
      setDrawerOpen(!isDrawerOpen());
      return;
    }

    if (event.key === "ArrowLeft" && prevLink?.href) {
      event.preventDefault();
      navigate(prevLink.getAttribute("href") ?? "/");
      return;
    }

    if (event.key === "ArrowRight" && nextLink?.href) {
      event.preventDefault();
      navigate(nextLink.getAttribute("href") ?? "/");
    }
  };

  let touchStartX = 0;
  let touchStartY = 0;
  const onTouchStart = (event: TouchEvent) => {
    if (event.touches.length !== 1) return;
    touchStartX = event.touches[0].clientX;
    touchStartY = event.touches[0].clientY;
  };
  const onTouchEnd = (event: TouchEvent) => {
    if (event.changedTouches.length !== 1 || isDrawerOpen()) return;
    const dx = event.changedTouches[0].clientX - touchStartX;
    const dy = event.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (dx > 0 && prevLink) {
      navigate(prevLink.getAttribute("href") ?? "/");
    } else if (dx < 0 && nextLink) {
      navigate(nextLink.getAttribute("href") ?? "/");
    }
  };

  toggleBtn?.addEventListener("click", onToggleClick);
  closeBtn?.addEventListener("click", onCloseClick);
  backdrop?.addEventListener("click", onBackdropClick);
  document.addEventListener("keydown", onKeyDown);
  stage.addEventListener("touchstart", onTouchStart, { passive: true });
  stage.addEventListener("touchend", onTouchEnd, { passive: true });

  teardownCurrent = () => {
    if (shell) shell.inert = false;
    toggleBtn?.removeEventListener("click", onToggleClick);
    closeBtn?.removeEventListener("click", onCloseClick);
    backdrop?.removeEventListener("click", onBackdropClick);
    document.removeEventListener("keydown", onKeyDown);
    stage.removeEventListener("touchstart", onTouchStart);
    stage.removeEventListener("touchend", onTouchEnd);
  };
}
