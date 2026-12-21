import { navigate } from "astro:transitions/client";
import { createOpticalLoupe } from "./loupe-controller";

const DARKROOM_KEY = "art-dcesares-darkroom";

let teardownCurrent: (() => void) | null = null;
let swapTeardownBound = false;

function cleanupExhibition(): void {
  if (teardownCurrent) {
    teardownCurrent();
    teardownCurrent = null;
  }
}

function readDarkroom(): boolean {
  try {
    return sessionStorage.getItem(DARKROOM_KEY) === "true";
  } catch {
    return false;
  }
}

function saveDarkroom(active: boolean): void {
  try {
    sessionStorage.setItem(DARKROOM_KEY, String(active));
  } catch {
    // Ignore storage errors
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

  const shell = document.querySelector<HTMLElement>("[data-exhibition-shell]");
  const drawer = document.querySelector<HTMLDialogElement>("[data-metadata-drawer]");
  const toggleBtn = document.querySelector<HTMLButtonElement>("[data-drawer-toggle]");
  const closeBtn = document.querySelector<HTMLButtonElement>("[data-drawer-close]");
  const prevLink = document.querySelector<HTMLAnchorElement>("[data-exh-prev]");
  const nextLink = document.querySelector<HTMLAnchorElement>("[data-exh-next]");
  const pairLink = document.querySelector<HTMLAnchorElement>("[data-exh-pair]");
  const loupeBtn = document.querySelector<HTMLButtonElement>("[data-exh-loupe]");
  const darkroomBtn = document.querySelector<HTMLButtonElement>("[data-exh-darkroom]");
  const swatchBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-copy-hex]"),
  );

  const loupe = createOpticalLoupe({
    scope: stage,
    imageSelector: ".exh-img",
    zoom: 2.5,
    size: 204,
    toggleButton: loupeBtn,
    allowAltPeek: true,
  });

  let darkroomOn = readDarkroom();
  function applyDarkroom(next: boolean): void {
    darkroomOn = next;
    saveDarkroom(next);
    shell?.setAttribute("data-darkroom", String(next));
    darkroomBtn?.setAttribute("aria-pressed", String(next));
  }
  applyDarkroom(darkroomOn);

  function setDrawerOpen(open: boolean): void {
    if (!drawer) return;
    drawer.dataset.open = String(open);
    toggleBtn?.setAttribute("aria-expanded", String(open));
    if (open) {
      loupe.setActive(false);
      drawer.showModal();
    } else {
      drawer.close();
      toggleBtn?.focus();
    }
  }

  function isDrawerOpen(): boolean {
    return drawer?.getAttribute("data-open") === "true";
  }

  const onToggleClick = () => setDrawerOpen(!isDrawerOpen());
  const onCloseClick = () => setDrawerOpen(false);
  const onBackdropClick = (event: MouseEvent) => {
    if (drawer && event.target === drawer && event.clientX < drawer.getBoundingClientRect().left) {
      setDrawerOpen(false);
    }
  };
  const onDarkroomClick = () => applyDarkroom(!darkroomOn);

  const swatchHandlers: Array<{ btn: HTMLButtonElement; fn: () => void }> = [];
  for (const btn of swatchBtns) {
    const fn = async () => {
      const hex = btn.dataset.copyHex;
      if (!hex) return;
      const codeEl = btn.querySelector<HTMLElement>(".exh-pigment-code");
      const status = drawer?.querySelector<HTMLElement>("[data-copy-status]");
      try {
        await navigator.clipboard.writeText(hex);
        if (status) status.textContent = `Copied ${hex}`;
      } catch {
        if (status) status.textContent = `Could not copy ${hex}`;
        return;
      }
      if (codeEl) {
        const orig = codeEl.textContent;
        codeEl.textContent = "Copied";
        window.setTimeout(() => {
          codeEl.textContent = orig;
        }, 900);
      }
    };
    btn.addEventListener("click", fn);
    swatchHandlers.push({ btn, fn });
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const aboutDialog = document.getElementById(
      "about-dialog",
    ) as HTMLDialogElement | null;
    const searchDialog = document.getElementById(
      "search-dialog",
    ) as HTMLDialogElement | null;
    if (aboutDialog?.open || searchDialog?.open || event.ctrlKey || event.metaKey || event.altKey) return;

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
      } else if (loupe.isActive()) {
        event.preventDefault();
        loupe.setActive(false);
      } else {
        event.preventDefault();
        navigate("/gallery/");
      }
      return;
    }

    if (event.key === "i" || event.key === "I") {
      event.preventDefault();
      setDrawerOpen(!isDrawerOpen());
      return;
    }

    if (isDrawerOpen()) return;

    if (event.key === "z" || event.key === "Z") {
      if (!isDrawerOpen()) {
        event.preventDefault();
        loupe.toggle();
      }
      return;
    }

    if (event.key === "d" || event.key === "D") {
      event.preventDefault();
      applyDarkroom(!darkroomOn);
      return;
    }

    if ((event.key === "p" || event.key === "P") && pairLink?.getAttribute("href")) {
      event.preventDefault();
      navigate(pairLink.getAttribute("href") ?? "/diptych/");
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
    if (event.changedTouches.length !== 1 || isDrawerOpen() || loupe.isActive()) return;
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
  drawer?.addEventListener("click", onBackdropClick);
  drawer?.addEventListener("cancel", onCloseClick);
  darkroomBtn?.addEventListener("click", onDarkroomClick);
  document.addEventListener("keydown", onKeyDown);
  stage.addEventListener("touchstart", onTouchStart, { passive: true });
  stage.addEventListener("touchend", onTouchEnd, { passive: true });

  teardownCurrent = () => {
    drawer?.removeEventListener("cancel", onCloseClick);
    loupe.destroy();
    toggleBtn?.removeEventListener("click", onToggleClick);
    closeBtn?.removeEventListener("click", onCloseClick);
    drawer?.removeEventListener("click", onBackdropClick);
    darkroomBtn?.removeEventListener("click", onDarkroomClick);
    document.removeEventListener("keydown", onKeyDown);
    stage.removeEventListener("touchstart", onTouchStart);
    stage.removeEventListener("touchend", onTouchEnd);
    for (const { btn, fn } of swatchHandlers) {
      btn.removeEventListener("click", fn);
    }
  };
}
