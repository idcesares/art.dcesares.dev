import type { ArrangementMode, GalleryDensity } from "./types";

const THEME_KEY = "art-dcesares-theme";
const STATE_KEY = "art-dcesares-gallery-state";
const STANDALONE_LABEL = "Standalone";

let protectionBound = false;
let hasCompletedInitialLoad = false;

interface PersistedGalleryState {
  mode: ArrangementMode;
  density: GalleryDensity;
  seed: number;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function readGalleryState(): PersistedGalleryState {
  const freshSeed = Math.floor(Math.random() * 2147483647) || 1;
  try {
    const raw = sessionStorage.getItem(STATE_KEY);
    if (!raw) {
      return { mode: "shuffled", density: "editorial", seed: freshSeed };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedGalleryState>;
    const mode: ArrangementMode =
      parsed.mode === "curated" ||
      parsed.mode === "chronological" ||
      parsed.mode === "series" ||
      parsed.mode === "shuffled"
        ? parsed.mode
        : "shuffled";
    const density: GalleryDensity =
      parsed.density === "contact" ? "contact" : "editorial";
    const seed =
      typeof parsed.seed === "number" && Number.isFinite(parsed.seed)
        ? parsed.seed
        : freshSeed;
    return { mode, density, seed };
  } catch {
    return { mode: "shuffled", density: "editorial", seed: freshSeed };
  }
}

function saveGalleryState(state: PersistedGalleryState): void {
  try {
    sessionStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage unavailability
  }
}

function compareCardsCurated(a: HTMLElement, b: HTMLElement): number {
  const aVal = a.dataset.curated;
  const bVal = b.dataset.curated;
  const aHas = Boolean(aVal);
  const bHas = Boolean(bVal);
  if (aHas && bHas) {
    const diff = Number(aVal) - Number(bVal);
    if (diff !== 0) return diff;
  } else if (aHas) {
    return -1;
  } else if (bHas) {
    return 1;
  }
  return compareCardsChronological(a, b);
}

function compareCardsChronological(a: HTMLElement, b: HTMLElement): number {
  const aDate = a.dataset.date ?? "0000-00-00";
  const bDate = b.dataset.date ?? "0000-00-00";
  const cmp = bDate.localeCompare(aDate);
  if (cmp !== 0) return cmp;
  return (a.dataset.slug ?? "").localeCompare(b.dataset.slug ?? "");
}

function shuffleCards(cards: HTMLElement[], seed: number): HTMLElement[] {
  const copy = [...cards];
  const rand = mulberry32(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatModeLabel(mode: ArrangementMode): string {
  switch (mode) {
    case "shuffled":
      return "Shuffled";
    case "curated":
      return "Curated";
    case "chronological":
      return "Chronological";
    case "series":
      return "Series";
  }
}

export function initGlobalChrome(): void {
  if (!protectionBound) {
    protectionBound = true;
    document.addEventListener("contextmenu", (event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-protected-photo]")) {
        event.preventDefault();
      }
    });
    document.addEventListener("dragstart", (event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-protected-photo]")) {
        event.preventDefault();
      }
    });
  }

  const themeBtn = document.querySelector<HTMLButtonElement>("[data-theme-toggle]");
  const themeLabel = document.querySelector<HTMLElement>("[data-theme-label]");

  function syncThemeButton(): void {
    const current =
      document.documentElement.getAttribute("data-theme") === "light"
        ? "light"
        : "dark";
    if (themeBtn) {
      themeBtn.setAttribute("aria-pressed", String(current === "light"));
    }
    if (themeLabel) {
      themeLabel.textContent = current === "dark" ? "Light" : "Dark";
    }
  }

  syncThemeButton();

  if (themeBtn && !themeBtn.dataset.bound) {
    themeBtn.dataset.bound = "true";
    themeBtn.addEventListener("click", () => {
      const current =
        document.documentElement.getAttribute("data-theme") === "light"
          ? "light"
          : "dark";
      const next = current === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // Ignore storage errors
      }
      syncThemeButton();
    });
  }

  const dialog = document.getElementById("about-dialog") as HTMLDialogElement | null;
  const openBtn = document.querySelector<HTMLButtonElement>("[data-about-open]");
  const closeBtn = document.querySelector<HTMLButtonElement>("[data-about-close]");

  if (dialog && openBtn && !openBtn.dataset.bound) {
    openBtn.dataset.bound = "true";
    openBtn.addEventListener("click", () => dialog.showModal());
  }
  if (dialog && closeBtn && !closeBtn.dataset.bound) {
    closeBtn.dataset.bound = "true";
    closeBtn.addEventListener("click", () => dialog.close());
  }
  if (dialog && !dialog.dataset.backdropBound) {
    dialog.dataset.backdropBound = "true";
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        dialog.close();
      }
    });
  }
}

export function initGallery(options: { isSwap?: boolean } = {}): void {
  const wall = document.querySelector<HTMLElement>("[data-gallery-wall]");
  if (!wall) return;

  const statusEl = document.querySelector<HTMLElement>("[data-gallery-status]");
  const arrangementBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-arrangement]"),
  );
  const densityBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-density-btn]"),
  );
  const reshuffleBtn = document.querySelector<HTMLButtonElement>("[data-reshuffle]");

  const allCards = Array.from(
    wall.querySelectorAll<HTMLElement>("[data-photo-card]"),
  );
  if (allCards.length === 0) return;

  let state = readGalleryState();

  function updateControlsUI(): void {
    for (const btn of arrangementBtns) {
      btn.setAttribute(
        "aria-pressed",
        String(btn.dataset.arrangement === state.mode),
      );
    }
    for (const btn of densityBtns) {
      btn.setAttribute(
        "aria-pressed",
        String(btn.dataset.densityBtn === state.density),
      );
    }
    wall!.setAttribute("data-density", state.density);
    wall!.setAttribute("data-mode", state.mode);
    if (statusEl) {
      statusEl.textContent = `${allCards.length} photographs · ${formatModeLabel(state.mode)}`;
    }
  }

  function applyDomOrder(): void {
    wall!
      .querySelectorAll("[data-series-heading]")
      .forEach((heading) => heading.remove());

    const fragment = document.createDocumentFragment();
    let visualIndex = 0;

    if (state.mode === "series") {
      const buckets = new Map<string, HTMLElement[]>();
      const standalone: HTMLElement[] = [];

      for (const card of allCards) {
        const seriesName = card.dataset.series?.trim();
        if (seriesName) {
          const list = buckets.get(seriesName) ?? [];
          list.push(card);
          buckets.set(seriesName, list);
        } else {
          standalone.push(card);
        }
      }

      const groups: Array<[string, HTMLElement[]]> = [];
      for (const [name, items] of buckets.entries()) {
        groups.push([name, [...items].sort(compareCardsCurated)]);
      }
      if (standalone.length > 0) {
        groups.push([STANDALONE_LABEL, [...standalone].sort(compareCardsCurated)]);
      }

      for (const [name, items] of groups) {
        const header = document.createElement("div");
        header.className = "gal-series-heading";
        header.dataset.seriesHeading = "true";

        const title = document.createElement("h2");
        title.className = "gal-series-title";
        title.textContent = name;

        const count = document.createElement("span");
        count.className = "gal-series-count";
        count.textContent = `${items.length} ${items.length === 1 ? "photograph" : "photographs"}`;

        header.append(title, count);
        fragment.append(header);
        for (const card of items) {
          card.style.setProperty("--stagger-index", String(Math.min(visualIndex++, 8)));
          fragment.append(card);
        }
      }
    } else {
      const ordered =
        state.mode === "curated"
          ? [...allCards].sort(compareCardsCurated)
          : state.mode === "chronological"
            ? [...allCards].sort(compareCardsChronological)
            : shuffleCards(allCards, state.seed);

      for (const card of ordered) {
        card.style.setProperty("--stagger-index", String(Math.min(visualIndex++, 8)));
        fragment.append(card);
      }
    }

    updateControlsUI();
    wall!.append(fragment);
  }

  function renderLayout(animate: boolean): void {
    const shouldAnimate = animate && !prefersReducedMotion();

    if (!shouldAnimate) {
      applyDomOrder();
      return;
    }

    // Prefer native View Transitions API for smooth compositor position+scale morphing
    const startVT = (
      document as Document & {
        startViewTransition?: (cb: () => void) => { finished: Promise<void> };
      }
    ).startViewTransition;

    if (typeof startVT === "function") {
      for (const card of allCards) {
        const slug = card.dataset.slug;
        if (slug) {
          card.style.viewTransitionName = `card-${slug}`;
        }
      }
      const transition = startVT.call(document, () => {
        applyDomOrder();
      });
      transition.finished.finally(() => {
        for (const card of allCards) {
          card.style.viewTransitionName = "";
        }
      });
      return;
    }

    // Graceful FLIP fallback when View Transitions are unavailable
    const firstRects = new Map<HTMLElement, DOMRect>();
    for (const card of allCards) {
      firstRects.set(card, card.getBoundingClientRect());
    }

    applyDomOrder();

    const movedCards: HTMLElement[] = [];
    for (const card of allCards) {
      const first = firstRects.get(card);
      if (!first) continue;
      const last = card.getBoundingClientRect();
      const dx = first.left - last.left;
      const dy = first.top - last.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;

      card.style.transition = "none";
      card.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      movedCards.push(card);
    }

    if (movedCards.length > 0) {
      void wall!.offsetHeight;
      requestAnimationFrame(() => {
        for (const card of movedCards) {
          card.style.transition = "transform 400ms cubic-bezier(0.22, 1, 0.36, 1)";
          card.style.transform = "translate3d(0, 0, 0)";
          card.addEventListener(
            "transitionend",
            () => {
              card.style.transition = "";
              card.style.transform = "";
            },
            { once: true },
          );
        }
      });
    }
  }

  for (const btn of arrangementBtns) {
    if (btn.dataset.bound) continue;
    btn.dataset.bound = "true";
    btn.addEventListener("click", () => {
      const nextMode = btn.dataset.arrangement as ArrangementMode | undefined;
      if (!nextMode || nextMode === state.mode) return;
      state = { ...state, mode: nextMode };
      saveGalleryState(state);
      renderLayout(true);
    });
  }

  for (const btn of densityBtns) {
    if (btn.dataset.bound) continue;
    btn.dataset.bound = "true";
    btn.addEventListener("click", () => {
      const nextDensity = btn.dataset.densityBtn as GalleryDensity | undefined;
      if (!nextDensity || nextDensity === state.density) return;
      state = { ...state, density: nextDensity };
      saveGalleryState(state);
      renderLayout(true);
    });
  }

  if (reshuffleBtn && !reshuffleBtn.dataset.bound) {
    reshuffleBtn.dataset.bound = "true";
    reshuffleBtn.addEventListener("click", () => {
      const nextSeed = Math.floor(Math.random() * 2147483647) || 1;
      state = { ...state, mode: "shuffled", seed: nextSeed };
      saveGalleryState(state);
      if (!prefersReducedMotion()) {
        reshuffleBtn.setAttribute("data-spinning", "true");
        window.setTimeout(() => {
          reshuffleBtn.removeAttribute("data-spinning");
        }, 280);
      }
      renderLayout(true);
    });
  }

  // Initial layout (staggered entrance only on true first load, never on View Transition return)
  saveGalleryState(state);
  renderLayout(false);

  if (!hasCompletedInitialLoad && !options.isSwap && !prefersReducedMotion()) {
    hasCompletedInitialLoad = true;
    wall.setAttribute("data-entering", "true");
    window.setTimeout(() => {
      wall.removeAttribute("data-entering");
    }, 750);
  } else {
    hasCompletedInitialLoad = true;
  }
}
