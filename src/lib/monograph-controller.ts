let teardownMonograph: (() => void) | null = null;
let swapBound = false;

function cleanupMonograph(): void {
  if (teardownMonograph) {
    teardownMonograph();
    teardownMonograph = null;
  }
}

export function initMonograph(): void {
  cleanupMonograph();

  if (!swapBound) {
    swapBound = true;
    document.addEventListener("astro:before-swap", cleanupMonograph);
  }

  const root = document.querySelector<HTMLElement>("[data-series-page]");
  if (!root) return;

  const bookEl = root.querySelector<HTMLElement>("[data-monograph-book]");
  const wallEl = root.querySelector<HTMLElement>("[data-series-wall]");
  const modeBtns = Array.from(
    root.querySelectorAll<HTMLButtonElement>("[data-series-view]"),
  );
  const spreads = Array.from(
    root.querySelectorAll<HTMLElement>("[data-monograph-spread]"),
  );
  const prevBtn = root.querySelector<HTMLButtonElement>("[data-monograph-prev]");
  const nextBtn = root.querySelector<HTMLButtonElement>("[data-monograph-next]");
  const counterEl = root.querySelector<HTMLElement>("[data-monograph-counter]");
  const progressEl = root.querySelector<HTMLElement>("[data-monograph-progress]");

  let viewMode: "monograph" | "wall" = "monograph";
  let currentIndex = 0;

  function syncSpread(): void {
    if (spreads.length === 0) return;
    currentIndex = Math.max(0, Math.min(spreads.length - 1, currentIndex));

    spreads.forEach((spread, idx) => {
      const isCurrent = idx === currentIndex;
      spread.hidden = !isCurrent;
      spread.setAttribute("data-active", String(isCurrent));
    });

    if (prevBtn) prevBtn.disabled = currentIndex === 0;
    if (nextBtn) nextBtn.disabled = currentIndex === spreads.length - 1;
    if (counterEl) {
      counterEl.textContent = `Spread ${String(currentIndex + 1).padStart(2, "0")} / ${String(spreads.length).padStart(2, "0")}`;
      const captions = Array.from(spreads[currentIndex].querySelectorAll("img"), img => img.alt);
      if (captions.length) {
        const description = document.createElement("span");
        description.className = "mp-visually-hidden";
        description.textContent = ". " + captions.join(" ");
        counterEl.append(description);
      }
    }
    if (progressEl) {
      const pct = ((currentIndex + 1) / spreads.length) * 100;
      progressEl.style.width = `${pct.toFixed(1)}%`;
    }
  }

  function syncViewMode(): void {
    for (const btn of modeBtns) {
      btn.setAttribute("aria-pressed", String(btn.dataset.seriesView === viewMode));
    }
    if (bookEl) bookEl.hidden = viewMode !== "monograph";
    if (wallEl) wallEl.hidden = viewMode !== "wall";
  }

  const onPrev = () => {
    if (currentIndex > 0) {
      currentIndex -= 1;
      syncSpread();
    }
  };
  const onNext = () => {
    if (currentIndex < spreads.length - 1) {
      currentIndex += 1;
      syncSpread();
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (viewMode !== "monograph" || e.ctrlKey || e.metaKey || e.altKey) return;
    const aboutDialog = document.getElementById("about-dialog") as HTMLDialogElement | null;
    const searchDialog = document.getElementById("search-dialog") as HTMLDialogElement | null;
    if (aboutDialog?.open || searchDialog?.open) return;

    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
    ) {
      return;
    }

    if (e.key === "ArrowRight") {
      e.preventDefault();
      onNext();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      onPrev();
    } else if (e.key === "Home") {
      e.preventDefault();
      currentIndex = 0;
      syncSpread();
    } else if (e.key === "End") {
      e.preventDefault();
      currentIndex = spreads.length - 1;
      syncSpread();
    }
  };

  let touchStartX = 0;
  let touchStartY = 0;
  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  };
  const onTouchEnd = (e: TouchEvent) => {
    if (viewMode !== "monograph" || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (dx < 0) onNext();
    else onPrev();
  };

  const modeHandlers: Array<{ btn: HTMLButtonElement; fn: () => void }> = [];
  for (const btn of modeBtns) {
    const fn = () => {
      const next = btn.dataset.seriesView === "wall" ? "wall" : "monograph";
      if (next === viewMode) return;
      viewMode = next;
      syncViewMode();
    };
    btn.addEventListener("click", fn);
    modeHandlers.push({ btn, fn });
  }

  prevBtn?.addEventListener("click", onPrev);
  nextBtn?.addEventListener("click", onNext);
  document.addEventListener("keydown", onKeyDown);
  bookEl?.addEventListener("touchstart", onTouchStart, { passive: true });
  bookEl?.addEventListener("touchend", onTouchEnd, { passive: true });

  syncViewMode();
  syncSpread();

  teardownMonograph = () => {
    prevBtn?.removeEventListener("click", onPrev);
    nextBtn?.removeEventListener("click", onNext);
    document.removeEventListener("keydown", onKeyDown);
    bookEl?.removeEventListener("touchstart", onTouchStart);
    bookEl?.removeEventListener("touchend", onTouchEnd);
    for (const { btn, fn } of modeHandlers) {
      btn.removeEventListener("click", fn);
    }
  };
}
