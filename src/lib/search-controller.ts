import { navigate } from "astro:transitions/client";
import {
  filterPhotographs,
  shuffleTags,
  suggestTags,
  type SearchIndexItem,
} from "./search";

interface SearchPayload {
  items: SearchIndexItem[];
  tags: string[];
}

let cachedIndex: SearchPayload | null = null;
let loadingPromise: Promise<SearchPayload> | null = null;
let shortcutBound = false;

async function ensureSearchIndex(): Promise<SearchPayload> {
  if (cachedIndex) return cachedIndex;
  if (!loadingPromise) {
    loadingPromise = fetch("/search-index.json")
      .then((res) => {
        if (!res.ok) throw new Error(`Search index HTTP ${res.status}`);
        return res.json() as Promise<SearchPayload>;
      })
      .then((data) => {
        cachedIndex = data;
        return data;
      })
      .catch(() => ({ items: [], tags: [] }));
  }
  return loadingPromise;
}

export function initSearchPalette(): void {
  const dialog = document.getElementById("search-dialog") as HTMLDialogElement | null;
  const openBtn = document.querySelector<HTMLButtonElement>("[data-search-open]");
  if (!dialog) return;

  const input = dialog.querySelector<HTMLInputElement>("[data-search-input]");
  const clearBtn = dialog.querySelector<HTMLButtonElement>("[data-search-clear]");
  const closeBtn = dialog.querySelector<HTMLButtonElement>("[data-search-close]");
  const resetBtn = dialog.querySelector<HTMLButtonElement>("[data-search-reset]");
  const tagsSection = dialog.querySelector<HTMLElement>("[data-search-tags-section]");
  const tagsLabel = dialog.querySelector<HTMLElement>("[data-search-tags-label]");
  const tagsEl = dialog.querySelector<HTMLElement>("[data-search-tags]");
  const resultsEl = dialog.querySelector<HTMLElement>("[data-search-results]");
  const status = dialog.querySelector<HTMLElement>("[data-search-status]");
  const emptyEl = dialog.querySelector<HTMLElement>("[data-search-empty]");
  const emptyTextEl = dialog.querySelector<HTMLElement>("[data-search-empty-text]");

  let activeIndex = -1;
  let currentMatches: SearchIndexItem[] = [];
  let shuffledInitialTags: string[] = [];

  function renderTagChips(tags: string[], label: string): void {
    if (!tagsEl || !tagsSection || !tagsLabel) return;
    tagsEl.replaceChildren();

    if (tags.length === 0) {
      tagsSection.hidden = true;
      return;
    }

    tagsSection.hidden = false;
    tagsLabel.textContent = label;

    for (const tag of tags) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gal-tag-chip";
      btn.textContent = `#${tag}`;
      btn.addEventListener("click", () => {
        if (!input) return;
        const raw = input.value.trim();
        const parts = raw ? raw.split(/\s+/) : [];
        // Replace partial last token if it matches this tag, otherwise set/append cleanly
        if (parts.length > 0 && tag.toLowerCase().includes(parts[parts.length - 1].toLowerCase())) {
          parts[parts.length - 1] = tag;
          input.value = parts.join(" ");
        } else {
          input.value = tag;
        }
        input.focus();
        void updateSearchView();
      });
      tagsEl.append(btn);
    }
  }

  function syncActiveRow(): void {
    if (!resultsEl) return;
    const rows = Array.from(
      resultsEl.querySelectorAll<HTMLAnchorElement>("[data-search-row]"),
    );
    rows.forEach((row, idx) => {
      const isSelected = idx === activeIndex;
      row.setAttribute("aria-selected", String(isSelected));
      if (isSelected) {
        input?.setAttribute("aria-activedescendant", row.id);
        row.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function renderResults(matches: SearchIndexItem[]): void {
    if (!resultsEl) return;
    input?.removeAttribute("aria-activedescendant");
    input?.setAttribute("aria-expanded", String(matches.length > 0));
    if (status) {
      status.textContent = input?.value.trim()
        ? `${matches.length} ${matches.length === 1 ? "photograph" : "photographs"} found`
        : "";
    }
    resultsEl.replaceChildren();
    currentMatches = matches;
    activeIndex = matches.length > 0 ? 0 : -1;

    if (matches.length === 0) {
      resultsEl.hidden = true;
      return;
    }

    resultsEl.hidden = false;

    for (const item of matches) {
      const link = document.createElement("a");
      link.className = "gal-search-item";
      link.id = `search-option-${item.slug}`;
      link.tabIndex = -1;
      link.href = `/p/${item.slug}/`;
      link.setAttribute("role", "option");
      link.setAttribute("data-search-row", "");
      link.setAttribute("aria-selected", "false");

      const thumb = document.createElement("img");
      thumb.className = "gal-search-thumb";
      thumb.src = item.thumbUrl;
      thumb.alt = "";
      thumb.loading = "lazy";
      thumb.draggable = false;
      thumb.setAttribute("data-protected-photo", "");

      const textWrap = document.createElement("div");
      textWrap.className = "gal-search-item-text";

      const title = document.createElement("div");
      title.className = "gal-search-item-title";
      title.textContent = item.title;

      const meta = document.createElement("div");
      meta.className = "gal-search-item-meta";
      const metaParts = [item.location, item.year ? String(item.year) : ""].filter(
        Boolean,
      );
      meta.textContent = metaParts.join(" · ");

      textWrap.append(title, meta);

      const tagHint = document.createElement("div");
      tagHint.className = "gal-search-item-tags";
      tagHint.textContent = item.tags.slice(0, 3).map((t) => `#${t}`).join(" ");

      link.append(thumb, textWrap, tagHint);
      link.addEventListener("click", (event) => {
        event.preventDefault();
        dialog!.close();
        navigate(`/p/${item.slug}/`);
      });

      resultsEl.append(link);
    }

    syncActiveRow();
  }

  async function updateSearchView(): Promise<void> {
    const data = await ensureSearchIndex();
    const query = input?.value ?? "";
    const trimmed = query.trim();

    if (clearBtn) clearBtn.hidden = trimmed.length === 0;

    if (!trimmed) {
      renderTagChips(shuffledInitialTags, "Explore tags");
      renderResults([]);
      if (emptyEl) emptyEl.hidden = true;
      return;
    }

    const suggested = suggestTags(data.tags, trimmed, 6);
    renderTagChips(suggested, "Suggested tags");

    const matches = filterPhotographs(data.items, trimmed);
    renderResults(matches);

    if (matches.length === 0) {
      if (emptyEl && emptyTextEl) {
        emptyTextEl.textContent = `No photographs match "${trimmed}".`;
        emptyEl.hidden = false;
      }
      if (suggested.length === 0) {
        renderTagChips(shuffledInitialTags.slice(0, 6), "Try a tag");
      }
    } else if (emptyEl) {
      emptyEl.hidden = true;
    }
  }

  async function openSearch(initialQuery = ""): Promise<void> {
    const data = await ensureSearchIndex();
    shuffledInitialTags = shuffleTags(
      data.tags,
      Math.floor(Math.random() * 2147483647) || 1,
    );
    if (input) input.value = initialQuery;
    if (!dialog!.open) {
      dialog!.showModal();
    }
    await updateSearchView();
    requestAnimationFrame(() => input?.focus());
  }

  if (openBtn && !openBtn.dataset.bound) {
    openBtn.dataset.bound = "true";
    openBtn.addEventListener("click", () => {
      void openSearch();
    });
  }

  const tagTriggers = document.querySelectorAll<HTMLButtonElement>("[data-search-tag]");
  for (const trigger of tagTriggers) {
    if (trigger.dataset.bound) continue;
    trigger.dataset.bound = "true";
    trigger.addEventListener("click", () => {
      const tag = trigger.dataset.searchTag?.trim();
      if (!tag) return;
      // Close metadata drawer cleanly if open before opening search
      const closeDrawerBtn = document.querySelector<HTMLButtonElement>(
        "[data-drawer-close]",
      );
      const drawer = document.querySelector<HTMLElement>("[data-metadata-drawer]");
      if (drawer?.getAttribute("data-open") === "true") {
        closeDrawerBtn?.click();
      }
      void openSearch(tag);
    });
  }

  if (closeBtn && !closeBtn.dataset.bound) {
    closeBtn.dataset.bound = "true";
    closeBtn.addEventListener("click", () => dialog.close());
  }

  const clearAndFocus = () => {
    if (input) {
      input.value = "";
      input.focus();
    }
    void updateSearchView();
  };

  if (clearBtn && !clearBtn.dataset.bound) {
    clearBtn.dataset.bound = "true";
    clearBtn.addEventListener("click", clearAndFocus);
  }
  if (resetBtn && !resetBtn.dataset.bound) {
    resetBtn.dataset.bound = "true";
    resetBtn.addEventListener("click", clearAndFocus);
  }

  if (input && !input.dataset.bound) {
    input.dataset.bound = "true";
    input.addEventListener("input", () => {
      void updateSearchView();
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !event.isComposing) {
        event.preventDefault();
        dialog.close();
      } else if (event.key === "ArrowDown" && currentMatches.length > 0) {
        event.preventDefault();
        activeIndex = (activeIndex + 1) % currentMatches.length;
        syncActiveRow();
      } else if (event.key === "ArrowUp" && currentMatches.length > 0) {
        event.preventDefault();
        activeIndex =
          (activeIndex - 1 + currentMatches.length) % currentMatches.length;
        syncActiveRow();
      } else if (event.key === "Enter" && activeIndex >= 0 && currentMatches[activeIndex]) {
        event.preventDefault();
        const targetSlug = currentMatches[activeIndex].slug;
        dialog.close();
        navigate(`/p/${targetSlug}/`);
      }
    });
  }

  if (!dialog.dataset.backdropBound) {
    dialog.dataset.backdropBound = "true";
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        dialog.close();
      }
    });
  }

  if (!shortcutBound) {
    shortcutBound = true;
    document.addEventListener("keydown", (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        const currentDialog = document.getElementById(
          "search-dialog",
        ) as HTMLDialogElement | null;
        if (!currentDialog) return;
        if (currentDialog.open) {
          currentDialog.close();
        } else {
          const trigger = document.querySelector<HTMLButtonElement>(
            "[data-search-open]",
          );
          trigger?.click();
        }
      }
    });
  }
}
