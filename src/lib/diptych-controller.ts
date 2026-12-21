export interface DiptychCatalogItem {
  slug: string;
  title: string;
  location: string;
  year: string;
  caption: string;
  src: string;
  width: number;
  height: number;
  dominant: string;
  palette: string[];
}

let teardownDiptych: (() => void) | null = null;
let swapBound = false;

function cleanupDiptych(): void {
  if (teardownDiptych) {
    teardownDiptych();
    teardownDiptych = null;
  }
}

export function initDiptychStudio(): void {
  cleanupDiptych();

  if (!swapBound) {
    swapBound = true;
    document.addEventListener("astro:before-swap", cleanupDiptych);
  }

  const root = document.querySelector<HTMLElement>("[data-diptych-studio]");
  const dataEl = document.getElementById("diptych-catalog-data");
  if (!root || !dataEl) return;

  let catalog: DiptychCatalogItem[] = [];
  try {
    catalog = JSON.parse(dataEl.textContent || "[]") as DiptychCatalogItem[];
  } catch {
    return;
  }
  if (catalog.length === 0) return;

  const bySlug = new Map(catalog.map((item) => [item.slug, item]));

  const status = root.querySelector<HTMLElement>("[data-pair-status]");
  const leftSelect = root.querySelector<HTMLSelectElement>("[data-diptych-select='left']");
  const rightSelect = root.querySelector<HTMLSelectElement>("[data-diptych-select='right']");
  const leftImg = root.querySelector<HTMLImageElement>("[data-diptych-img='left']");
  const rightImg = root.querySelector<HTMLImageElement>("[data-diptych-img='right']");
  const leftLink = root.querySelector<HTMLAnchorElement>("[data-diptych-link='left']");
  const rightLink = root.querySelector<HTMLAnchorElement>("[data-diptych-link='right']");
  const leftTitle = root.querySelector<HTMLElement>("[data-diptych-title='left']");
  const rightTitle = root.querySelector<HTMLElement>("[data-diptych-title='right']");
  const leftSub = root.querySelector<HTMLElement>("[data-diptych-sub='left']");
  const rightSub = root.querySelector<HTMLElement>("[data-diptych-sub='right']");
  const harmonyBar = root.querySelector<HTMLElement>("[data-diptych-harmony]");

  const swapBtn = root.querySelector<HTMLButtonElement>("[data-diptych-swap]");
  const randomBtn = root.querySelector<HTMLButtonElement>("[data-diptych-random]");
  const darkroomBtn = root.querySelector<HTMLButtonElement>("[data-diptych-darkroom]");
  const copyBtn = root.querySelector<HTMLButtonElement>("[data-diptych-copy]");

  const params = new URLSearchParams(window.location.search);
  const initialLeft = bySlug.has(params.get("left") ?? "")
    ? params.get("left")!
    : catalog[0].slug;
  const fallbackRight = catalog[1]?.slug ?? catalog[0].slug;
  const initialRight = bySlug.has(params.get("right") ?? "")
    ? params.get("right")!
    : fallbackRight;

  let leftSlug = initialLeft;
  let rightSlug = initialRight;
  let darkroom = false;

  function renderSide(
    item: DiptychCatalogItem,
    imgEl: HTMLImageElement | null,
    linkEl: HTMLAnchorElement | null,
    titleEl: HTMLElement | null,
    subEl: HTMLElement | null,
  ): void {
    if (imgEl) {
      imgEl.src = item.src;
      imgEl.alt = item.caption || item.title;
      imgEl.width = item.width;
      imgEl.height = item.height;
    }
    if (linkEl) {
      linkEl.href = `/p/${item.slug}/`;
      linkEl.setAttribute("aria-label", `Inspect ${item.title}`);
      linkEl.setAttribute("aria-description", item.caption);
    }
    if (titleEl) titleEl.textContent = item.title;
    if (subEl) {
      subEl.textContent = [item.location, item.year].filter(Boolean).join(" · ");
    }
  }

  function syncUrl(): void {
    const url = new URL(window.location.href);
    url.searchParams.set("left", leftSlug);
    url.searchParams.set("right", rightSlug);
    window.history.replaceState({}, "", url.toString());
  }

  function render(): void {
    const left = bySlug.get(leftSlug) ?? catalog[0];
    const right = bySlug.get(rightSlug) ?? catalog[1] ?? catalog[0];

    if (leftSelect) leftSelect.value = left.slug;
    if (rightSelect) rightSelect.value = right.slug;

    renderSide(left, leftImg, leftLink, leftTitle, leftSub);
    renderSide(right, rightImg, rightLink, rightTitle, rightSub);

    root!.style.setProperty("--diptych-left-tint", left.dominant || "transparent");
    root!.style.setProperty("--diptych-right-tint", right.dominant || "transparent");

    if (harmonyBar) {
      harmonyBar.replaceChildren();
      const swatches = [...left.palette.slice(0, 5), ...right.palette.slice(0, 5)];
      for (const hex of swatches) {
        const seg = document.createElement("span");
        seg.className = "dip-harmony-seg";
        seg.style.backgroundColor = hex;
        seg.title = hex;
        harmonyBar.append(seg);
      }
    }

    if (status) status.textContent = `Left plate, ${left.title}. Right plate, ${right.title}.`;
    syncUrl();
  }

  const onLeftChange = () => {
    if (leftSelect?.value && bySlug.has(leftSelect.value)) {
      leftSlug = leftSelect.value;
      render();
    }
  };
  const onRightChange = () => {
    if (rightSelect?.value && bySlug.has(rightSelect.value)) {
      rightSlug = rightSelect.value;
      render();
    }
  };
  const onSwap = () => {
    [leftSlug, rightSlug] = [rightSlug, leftSlug];
    render();
  };
  const onRandom = () => {
    if (catalog.length < 2) return;
    const i = Math.floor(Math.random() * catalog.length);
    let j = Math.floor(Math.random() * (catalog.length - 1));
    if (j >= i) j += 1;
    leftSlug = catalog[i].slug;
    rightSlug = catalog[j].slug;
    render();
  };
  const onDarkroom = () => {
    darkroom = !darkroom;
    root.setAttribute("data-darkroom", String(darkroom));
    darkroomBtn?.setAttribute("aria-pressed", String(darkroom));
  };
  const onCopy = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      if (status) status.textContent = "Link copied";
    } catch {
      if (status) status.textContent = "Could not copy link";
      return;
    }
    if (copyBtn) {
      const orig = copyBtn.textContent;
      copyBtn.textContent = "Link Copied";
      window.setTimeout(() => {
        copyBtn.textContent = orig;
      }, 1200);
    }
  };

  leftSelect?.addEventListener("change", onLeftChange);
  rightSelect?.addEventListener("change", onRightChange);
  swapBtn?.addEventListener("click", onSwap);
  randomBtn?.addEventListener("click", onRandom);
  darkroomBtn?.addEventListener("click", onDarkroom);
  copyBtn?.addEventListener("click", onCopy);

  render();

  teardownDiptych = () => {
    leftSelect?.removeEventListener("change", onLeftChange);
    rightSelect?.removeEventListener("change", onRightChange);
    swapBtn?.removeEventListener("click", onSwap);
    randomBtn?.removeEventListener("click", onRandom);
    darkroomBtn?.removeEventListener("click", onDarkroom);
    copyBtn?.removeEventListener("click", onCopy);
  };
}
