import { createOpticalLoupe, type OpticalLoupeHandle } from "./loupe-controller";
import { initSearchPalette } from "./search-controller";
import { slugifySeries } from "./seo";
import {
  createStudioTable,
  type StudioTableHandle,
  type TablePrintItem,
} from "./studio-table-controller";
import type { ArrangementMode, GalleryDensity } from "./types";

const THEME_KEY = "art-dcesares-theme";
const STATE_KEY = "art-dcesares-gallery-state";
const UNSERIESED_LABEL = "Unseriesed";

let protectionBound = false;
let hasCompletedInitialLoad = false;
let teardownGallery: (() => void) | null = null;
let gallerySwapBound = false;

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
      parsed.mode === "walk" ||
      parsed.mode === "shuffled"
        ? parsed.mode
        : "shuffled";
    const density: GalleryDensity =
      parsed.density === "contact" || parsed.density === "table"
        ? parsed.density
        : "editorial";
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

function compareCardsWalk(a: HTMLElement, b: HTMLElement): number {
  const aLum = Number(a.dataset.luminance ?? "0.5");
  const bLum = Number(b.dataset.luminance ?? "0.5");
  if (Math.abs(bLum - aLum) > 0.0001) {
    return bLum - aLum;
  }
  return compareCardsCurated(a, b);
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
    case "walk":
      return "Light Walk";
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

function cleanupGallery(): void {
  if (teardownGallery) {
    teardownGallery();
    teardownGallery = null;
  }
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

  function syncThemeButton(): void {
    const current =
      document.documentElement.getAttribute("data-theme") === "light"
        ? "light"
        : "dark";
    if (themeBtn) {
      themeBtn.setAttribute("aria-pressed", String(current === "light"));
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

export function initGallery(): void {
  cleanupGallery();

  if (!gallerySwapBound) {
    gallerySwapBound = true;
    document.addEventListener("astro:before-swap", cleanupGallery);
  }

  const wall = document.querySelector<HTMLElement>("[data-gallery-wall]");
  if (!wall) return;

  const foliosEl = document.querySelector<HTMLElement>("[data-series-folios]");
  const tableEl = document.querySelector<HTMLElement>("[data-studio-table]");
  const seriesBarEl = document.querySelector<HTMLElement>("[data-series-bar]");
  const activeSeriesTitleEl = document.querySelector<HTMLElement>(
    "[data-active-series-title]",
  );
  const monographLinkEl = document.querySelector<HTMLAnchorElement>(
    "[data-series-monograph-link]",
  );
  const seriesBackBtn = document.querySelector<HTMLButtonElement>(
    "[data-series-back]",
  );
  const statusEl = document.querySelector<HTMLElement>("[data-gallery-status]");
  const loupeBtn = document.querySelector<HTMLButtonElement>(
    "[data-sheet-loupe-toggle]",
  );
  const walkRibbonEl = document.querySelector<HTMLElement>("[data-walk-ribbon]");
  const walkBeaconEl = document.querySelector<HTMLElement>("[data-walk-beacon]");
  const walkCaptionEl = document.querySelector<HTMLElement>("[data-walk-caption]");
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

  if (
    state.activeSeries &&
    !seriesGroups.some((g) => g.name === state.activeSeries)
  ) {
    state = { ...state, activeSeries: null };
  }

  const studioTable: StudioTableHandle | null = tableEl
    ? createStudioTable(tableEl)
    : null;

  const contactLoupe: OpticalLoupeHandle = createOpticalLoupe({
    scope: wall,
    imageSelector: ".gal-photo-img",
    zoom: 2.4,
    size: 184,
    toggleButton: loupeBtn,
    allowAltPeek: true,
  });

  function extractTableItems(cards: HTMLElement[]): TablePrintItem[] {
    return cards.map((card, idx) => {
      const link = card.querySelector<HTMLAnchorElement>(".gal-photo-link");
      const img = card.querySelector<HTMLImageElement>("img");
      const arRaw = card.style.getPropertyValue("--aspect-ratio");
      return {
        slug: card.dataset.slug ?? String(idx),
        href: link?.getAttribute("href") ?? "/",
        title: card.dataset.title ?? "",
        description: img?.alt ?? "",
        year: card.dataset.year ?? "",
        location: card.dataset.location ?? "",
        series: card.dataset.series ?? "",
        // A contact-sheet thumbnail cannot supply the detail needed for zoom.
        src: img?.src || "",
        aspectRatio: Number(arRaw) || 1.33,
        dominant: card.dataset.dominant ?? "",
        frameCode: `${String(idx + 1).padStart(2, "0")}A`,
      };
    });
  }

  function updateWalkAtmosphere(): void {
    if (state.mode !== "walk" || state.density === "table") {
      document.documentElement.style.removeProperty("--walk-tint");
      if (walkRibbonEl) walkRibbonEl.hidden = true;
      return;
    }

    if (walkRibbonEl) walkRibbonEl.hidden = false;
    const viewportMid = window.innerHeight * 0.42;
    let closestCard: HTMLElement | null = null;
    let closestDist = Infinity;

    for (const card of allCards) {
      if (card.hidden) continue;
      const rect = card.getBoundingClientRect();
      const mid = rect.top + rect.height / 2;
      const dist = Math.abs(mid - viewportMid);
      if (dist < closestDist) {
        closestDist = dist;
        closestCard = card;
      }
    }

    if (closestCard) {
      const pigment = closestCard.dataset.dominant;
      const phase = closestCard.dataset.lightPhase ?? "daylight";
      const location = closestCard.dataset.location;
      if (pigment) {
        document.documentElement.style.setProperty("--walk-tint", pigment);
        if (walkBeaconEl) walkBeaconEl.style.backgroundColor = pigment;
      }
      if (walkCaptionEl) {
        const phaseText =
          phase === "golden"
            ? "Golden Hour"
            : phase.charAt(0).toUpperCase() + phase.slice(1);
        walkCaptionEl.textContent = location
          ? `Light Drift · ${phaseText} · ${location}`
          : `Light Drift · ${phaseText}`;
      }
    }
  }

  function computeOrderedCards(): HTMLElement[] {
    if (state.mode === "series" && state.activeSeries) {
      const group = seriesGroups.find((g) => g.name === state.activeSeries);
      return group ? [...group.items] : [];
    }
    if (state.mode === "series") {
      return seriesGroups.flatMap((g) => g.items);
    }
    if (state.mode === "curated") {
      return [...allCards].sort(compareCardsCurated);
    }
    if (state.mode === "chronological") {
      return [...allCards].sort(compareCardsChronological);
    }
    if (state.mode === "walk") {
      return [...allCards].sort(compareCardsWalk);
    }
    return shuffleCards(allCards, state.seed);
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

    const isContactSheet =
      state.density === "contact" &&
      !(state.mode === "series" && !state.activeSeries);
    if (loupeBtn) {
      loupeBtn.hidden = !isContactSheet;
    }
    if (!isContactSheet && contactLoupe.isActive()) {
      contactLoupe.setActive(false);
    }

    if (state.mode === "series" && !state.activeSeries && state.density !== "table") {
      if (seriesBarEl) seriesBarEl.hidden = true;
      if (monographLinkEl) monographLinkEl.hidden = true;
      if (statusEl) {
        statusEl.textContent = `${seriesGroups.length} series · ${allCards.length} photographs`;
      }
    } else if (state.mode === "series" && state.activeSeries) {
      const activeGroup = seriesGroups.find((g) => g.name === state.activeSeries);
      if (seriesBarEl) seriesBarEl.hidden = false;
      if (activeSeriesTitleEl) activeSeriesTitleEl.textContent = state.activeSeries;
      if (monographLinkEl) {
        monographLinkEl.href = `/series/${slugifySeries(state.activeSeries)}/`;
        monographLinkEl.hidden = false;
      }
      if (statusEl && activeGroup) {
        statusEl.textContent = `${activeGroup.items.length} ${activeGroup.items.length === 1 ? "photograph" : "photographs"}`;
      }
    } else {
      if (seriesBarEl) seriesBarEl.hidden = true;
      if (monographLinkEl) monographLinkEl.hidden = true;
      if (statusEl) {
        const surfaceSuffix = state.density === "table" ? " · Table" : "";
        statusEl.textContent = `${allCards.length} photographs · ${formatModeLabel(state.mode)}${surfaceSuffix}`;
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

      const stack = document.createElement("div");
      stack.className = "gal-folio-stack";
      stack.setAttribute("aria-hidden", "true");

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
    const ordered = computeOrderedCards();

    // Studio Table 2D spatial canvas mode
    if (state.density === "table" && studioTable) {
      wall!.hidden = true;
      if (foliosEl) foliosEl.hidden = true;
      studioTable.render(
        extractTableItems(ordered),
        state.mode === "series" && !state.activeSeries,
      );
      studioTable.setActive(true);
      updateControlsUI();
      updateWalkAtmosphere();
      return;
    }

    studioTable?.setActive(false);

    if (state.mode === "series" && !state.activeSeries) {
      wall!.hidden = true;
      if (foliosEl) {
        renderFolios();
        foliosEl.hidden = false;
      }
      updateControlsUI();
      updateWalkAtmosphere();
      return;
    }

    if (foliosEl) foliosEl.hidden = true;
    wall!.hidden = false;

    const fragment = document.createDocumentFragment();
    const visibleSet = new Set(ordered);
    for (const card of allCards) {
      card.hidden = !visibleSet.has(card);
    }

    ordered.forEach((card, idx) => {
      card.style.setProperty("--stagger-index", String(Math.min(idx, 8)));
      // The first visible print depends on the visitor's arrangement.
      const image = card.querySelector("img");
      if (image) image.fetchPriority = idx === 0 ? "high" : "auto";
      const frameEl = card.querySelector<HTMLElement>(".gal-sheet-frame");
      if (frameEl) {
        frameEl.textContent = `${String(idx + 1).padStart(2, "0")}A`;
      }
      fragment.append(card);
    });
    for (const card of allCards) {
      if (!visibleSet.has(card)) {
        fragment.append(card);
      }
    }

    updateControlsUI();
    wall!.append(fragment);
    updateWalkAtmosphere();
  }

  function renderLayout(
    animate: boolean,
    opts: { explodeFromFolio?: HTMLElement } = {},
  ): void {
    const shouldAnimate =
      animate && !prefersReducedMotion() && state.density !== "table";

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

    applyDomOrder();
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.altKey || event.metaKey || document.querySelector("dialog[open]")) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable)
    ) {
      return;
    }
    if ((event.key === "l" || event.key === "L") && state.density === "contact") {
      event.preventDefault();
      contactLoupe.toggle();
    }
  };

  let scrollRaf = 0;
  const onScroll = () => {
    if (state.mode !== "walk") return;
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      updateWalkAtmosphere();
    });
  };

  document.addEventListener("keydown", onKeyDown);
  window.addEventListener("scroll", onScroll, { passive: true });

  for (const btn of arrangementBtns) {
    if (btn.dataset.bound) continue;
    btn.dataset.bound = "true";
    btn.addEventListener("click", () => {
      const nextMode = btn.dataset.arrangement as ArrangementMode | undefined;
      if (!nextMode) return;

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

  teardownGallery = () => {
    if (scrollRaf) cancelAnimationFrame(scrollRaf);
    document.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("scroll", onScroll);
    document.documentElement.style.removeProperty("--walk-tint");
    studioTable?.destroy();
    contactLoupe.destroy();
  };

  saveGalleryState(state);
  renderLayout(false);

  if (!hasCompletedInitialLoad && !prefersReducedMotion()) {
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
