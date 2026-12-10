import { initSearchPalette } from "./search-controller";
import type { ArrangementMode, GalleryDensity } from "./types";

const THEME_KEY = "art-dcesares-theme";
const STATE_KEY = "art-dcesares-gallery-state";
const UNSERIESED_LABEL = "Unseriesed";

let protectionBound = false;
let hasCompletedInitialLoad = false;

interface PersistedGalleryState {
  mode: ArrangementMode;
  density: GalleryDensity;
  seed: number;
  activeSeries: string | null;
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
      return {
        mode: "shuffled",
        density: "editorial",
        seed: freshSeed,
        activeSeries: null,
      };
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
    const activeSeries =
      typeof parsed.activeSeries === "string" && parsed.activeSeries.trim()
        ? parsed.activeSeries
        : null;
    return { mode, density, seed, activeSeries };
  } catch {
    return {
      mode: "shuffled",
      density: "editorial",
      seed: freshSeed,
      activeSeries: null,
    };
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

function groupCardsBySeries(cards: HTMLElement[]): Array<{
  name: string;
  isUnseriesed: boolean;
  items: HTMLElement[];
  years: string;
}> {
  const buckets = new Map<string, HTMLElement[]>();
  const unseriesed: HTMLElement[] = [];

  for (const card of cards) {
    const seriesName = card.dataset.series?.trim();
    if (seriesName) {
      const list = buckets.get(seriesName) ?? [];
      list.push(card);
      buckets.set(seriesName, list);
    } else {
      unseriesed.push(card);
    }
  }

  function extractYearSpan(items: HTMLElement[]): string {
    const years = Array.from(
      new Set(
        items
          .map((c) => (c.dataset.date ?? "").slice(0, 4))
          .filter((y) => y && y !== "0000"),
      ),
    ).sort();
    if (years.length === 0) return "";
    if (years.length === 1) return years[0];
    return `${years[0]}–${years[years.length - 1]}`;
  }

  const groups: Array<{
    name: string;
    isUnseriesed: boolean;
    items: HTMLElement[];
    years: string;
  }> = [];

  for (const [name, items] of buckets.entries()) {
    const sorted = [...items].sort(compareCardsCurated);
    groups.push({
      name,
      isUnseriesed: false,
      items: sorted,
      years: extractYearSpan(sorted),
    });
  }

  if (unseriesed.length > 0) {
    const sorted = [...unseriesed].sort(compareCardsCurated);
    groups.push({
      name: UNSERIESED_LABEL,
      isUnseriesed: true,
      items: sorted,
      years: extractYearSpan(sorted),
    });
  }

  return groups;
}

export function initGlobalChrome(): void {
  initSearchPalette();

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

  const foliosEl = document.querySelector<HTMLElement>("[data-series-folios]");
  const seriesBarEl = document.querySelector<HTMLElement>("[data-series-bar]");
  const activeSeriesTitleEl = document.querySelector<HTMLElement>(
    "[data-active-series-title]",
  );
  const seriesBackBtn = document.querySelector<HTMLButtonElement>(
    "[data-series-back]",
  );
  const statusEl = document.querySelector<HTMLElement>("[data-gallery-status]");
  const arrangementBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-arrangement]"),
  );
  const densityBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-density-btn]"),
  );

  const allCards = Array.from(
    wall.querySelectorAll<HTMLElement>("[data-photo-card]"),
  );
  if (allCards.length === 0) return;

  const seriesGroups = groupCardsBySeries(allCards);
  let state = readGalleryState();

  // Validate persisted activeSeries still exists
  if (
    state.activeSeries &&
    !seriesGroups.some((g) => g.name === state.activeSeries)
  ) {
    state = { ...state, activeSeries: null };
  }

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

    if (state.mode === "series" && !state.activeSeries) {
      if (seriesBarEl) seriesBarEl.hidden = true;
      if (statusEl) {
        statusEl.textContent = `${seriesGroups.length} ${seriesGroups.length === 1 ? "series" : "series"} · ${allCards.length} photographs`;
      }
    } else if (state.mode === "series" && state.activeSeries) {
      const activeGroup = seriesGroups.find((g) => g.name === state.activeSeries);
      if (seriesBarEl) seriesBarEl.hidden = false;
      if (activeSeriesTitleEl) activeSeriesTitleEl.textContent = state.activeSeries;
      if (statusEl && activeGroup) {
        statusEl.textContent = `${activeGroup.items.length} ${activeGroup.items.length === 1 ? "photograph" : "photographs"}`;
      }
    } else {
      if (seriesBarEl) seriesBarEl.hidden = true;
      if (statusEl) {
        statusEl.textContent = `${allCards.length} photographs · ${formatModeLabel(state.mode)}`;
      }
    }
  }

  function renderFolios(): void {
    if (!foliosEl) return;
    foliosEl.replaceChildren();

    for (const group of seriesGroups) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gal-folio";
      if (group.isUnseriesed) {
        btn.setAttribute("data-unseriesed", "true");
      }
      btn.setAttribute(
        "aria-label",
        `Open ${group.name} series (${group.items.length} photographs)`,
      );

      const stack = document.createElement("div");
      stack.className = "gal-folio-stack";
      stack.setAttribute("aria-hidden", "true");

      // Show up to 3 preview prints fanned inside the tactile paper sleeve
      const previews = group.items.slice(0, 3);
      for (let i = previews.length - 1; i >= 0; i--) {
        const card = previews[i];
        const sourceImg = card.querySelector<HTMLImageElement>("img");
        const print = document.createElement("div");
        print.className = "gal-folio-print";
        print.dataset.layer = String(i);
        if (card.dataset.slug) {
          print.dataset.previewSlug = card.dataset.slug;
        }
        if (sourceImg) {
          const previewImg = document.createElement("img");
          previewImg.src = sourceImg.currentSrc || sourceImg.src;
          previewImg.alt = "";
          previewImg.draggable = false;
          previewImg.setAttribute("data-protected-photo", "");
          print.append(previewImg);
        }
        stack.append(print);
      }

      const body = document.createElement("div");
      body.className = "gal-folio-body";

      const meta = document.createElement("div");
      meta.className = "gal-folio-meta";
      const countText = `${group.items.length} ${group.items.length === 1 ? "photograph" : "photographs"}`;
      meta.textContent = group.years ? `${countText} · ${group.years}` : countText;

      const titleRow = document.createElement("div");
      titleRow.className = "gal-folio-title-row";

      const title = document.createElement("h2");
      title.className = "gal-folio-title";
      title.textContent = group.name;

      const cue = document.createElement("span");
      cue.className = "gal-folio-cue";
      cue.textContent = "Open →";

      titleRow.append(title, cue);
      body.append(meta, titleRow);
      btn.append(stack, body);

      btn.addEventListener("click", () => {
        state = { ...state, mode: "series", activeSeries: group.name };
        saveGalleryState(state);
        renderLayout(true, { explodeFromFolio: btn });
      });

      foliosEl.append(btn);
    }
  }

  function applyDomOrder(): void {
    if (state.mode === "series" && !state.activeSeries) {
      wall!.hidden = true;
      if (foliosEl) {
        renderFolios();
        foliosEl.hidden = false;
      }
      updateControlsUI();
      return;
    }

    if (foliosEl) foliosEl.hidden = true;
    wall!.hidden = false;

    const fragment = document.createDocumentFragment();
    let ordered: HTMLElement[];

    if (state.mode === "series" && state.activeSeries) {
      const group = seriesGroups.find((g) => g.name === state.activeSeries);
      ordered = group ? [...group.items] : [];
    } else if (state.mode === "curated") {
      ordered = [...allCards].sort(compareCardsCurated);
    } else if (state.mode === "chronological") {
      ordered = [...allCards].sort(compareCardsChronological);
    } else {
      ordered = shuffleCards(allCards, state.seed);
    }

    const visibleSet = new Set(ordered);
    for (const card of allCards) {
      card.hidden = !visibleSet.has(card);
    }

    ordered.forEach((card, idx) => {
      card.style.setProperty("--stagger-index", String(Math.min(idx, 8)));
      fragment.append(card);
    });
    for (const card of allCards) {
      if (!visibleSet.has(card)) {
        fragment.append(card);
      }
    }

    updateControlsUI();
    wall!.append(fragment);
  }

  function renderLayout(
    animate: boolean,
    opts: { explodeFromFolio?: HTMLElement } = {},
  ): void {
    const shouldAnimate = animate && !prefersReducedMotion();

    if (!shouldAnimate) {
      applyDomOrder();
      return;
    }

    const startVT = (
      document as Document & {
        startViewTransition?: (cb: () => void) => { finished: Promise<void> };
      }
    ).startViewTransition;

    if (typeof startVT === "function") {
      const assignedNodes: HTMLElement[] = [];

      // If exploding from a Folio folder, connect the 3 stacked prints directly to their grid cards!
      if (opts.explodeFromFolio) {
        const previewPrints = opts.explodeFromFolio.querySelectorAll<HTMLElement>(
          "[data-preview-slug]",
        );
        previewPrints.forEach((print) => {
          const slug = print.dataset.previewSlug;
          if (slug) {
            print.style.viewTransitionName = `card-${slug}`;
            assignedNodes.push(print);
          }
        });
      } else if (!wall!.hidden) {
        for (const card of allCards) {
          if (!card.hidden && card.dataset.slug) {
            card.style.viewTransitionName = `card-${card.dataset.slug}`;
            assignedNodes.push(card);
          }
        }
      }

      const transition = startVT.call(document, () => {
        // Clear old preview names before assigning target names so no duplicates exist
        for (const node of assignedNodes) {
          node.style.viewTransitionName = "";
        }
        assignedNodes.length = 0;

        applyDomOrder();

        if (!wall!.hidden) {
          for (const card of allCards) {
            if (!card.hidden && card.dataset.slug) {
              card.style.viewTransitionName = `card-${card.dataset.slug}`;
              assignedNodes.push(card);
            }
          }
        }
      });

      transition.finished.finally(() => {
        for (const node of assignedNodes) {
          node.style.viewTransitionName = "";
        }
      });
      return;
    }

    // Graceful fallback without View Transitions
    applyDomOrder();
  }

  for (const btn of arrangementBtns) {
    if (btn.dataset.bound) continue;
    btn.dataset.bound = "true";
    btn.addEventListener("click", () => {
      const nextMode = btn.dataset.arrangement as ArrangementMode | undefined;
      if (!nextMode) return;

      // Clicking Shuffle ALWAYS deals a fresh random arrangement
      if (nextMode === "shuffled") {
        const nextSeed = Math.floor(Math.random() * 2147483647) || 1;
        state = { ...state, mode: "shuffled", seed: nextSeed, activeSeries: null };
        saveGalleryState(state);
        if (!prefersReducedMotion()) {
          btn.setAttribute("data-spinning", "true");
          window.setTimeout(() => btn.removeAttribute("data-spinning"), 280);
        }
        renderLayout(true);
        return;
      }

      // Clicking Series while inside an open series collapses back to all folders
      if (nextMode === "series") {
        if (state.mode === "series" && !state.activeSeries) return;
        state = { ...state, mode: "series", activeSeries: null };
        saveGalleryState(state);
        renderLayout(true);
        return;
      }

      if (nextMode === state.mode) return;
      state = { ...state, mode: nextMode, activeSeries: null };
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

  if (seriesBackBtn && !seriesBackBtn.dataset.bound) {
    seriesBackBtn.dataset.bound = "true";
    seriesBackBtn.addEventListener("click", () => {
      state = { ...state, mode: "series", activeSeries: null };
      saveGalleryState(state);
      renderLayout(true);
    });
  }

  saveGalleryState(state);
  renderLayout(false);

  if (!hasCompletedInitialLoad && !options.isSwap && !prefersReducedMotion()) {
    hasCompletedInitialLoad = true;
    if (!wall.hidden) {
      wall.setAttribute("data-entering", "true");
      window.setTimeout(() => {
        wall.removeAttribute("data-entering");
      }, 750);
    }
  } else {
    hasCompletedInitialLoad = true;
  }
}
