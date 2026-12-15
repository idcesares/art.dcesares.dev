export interface TablePrintItem {
  slug: string;
  href: string;
  title: string;
  year: string;
  location: string;
  series: string;
  src: string;
  aspectRatio: number;
  dominant: string;
  frameCode: string;
}

interface PlacedPrint extends TablePrintItem {
  x: number;
  y: number;
  w: number;
  h: number;
  rotate: number;
}

export interface StudioTableHandle {
  render(items: TablePrintItem[], groupedBySeries: boolean): void;
  setActive(active: boolean): void;
  destroy(): void;
}

function deterministicTilt(slug: string): number {
  let hash = 0;
  for (let i = 0; i < slug.length; i++) {
    hash = (hash * 31 + slug.charCodeAt(i)) | 0;
  }
  return (((hash % 33) - 16) / 10); // -1.6deg to +1.6deg
}

function layoutPrints(
  items: TablePrintItem[],
  groupedBySeries: boolean,
): { prints: PlacedPrint[]; bounds: { minX: number; minY: number; maxX: number; maxY: number } } {
  const prints: PlacedPrint[] = [];
  if (items.length === 0) {
    return { prints, bounds: { minX: 0, minY: 0, maxX: 800, maxY: 600 } };
  }

  const baseH = 290;
  const gapX = 96;
  const gapY = 108;

  if (groupedBySeries) {
    const groups = new Map<string, TablePrintItem[]>();
    for (const item of items) {
      const key = item.series || "Unseriesed";
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }

    let clusterX = 0;
    for (const [, groupItems] of groups.entries()) {
      const cols = Math.max(2, Math.ceil(Math.sqrt(groupItems.length)));
      let maxRowX = clusterX;
      groupItems.forEach((item, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const ar = Math.max(0.55, Math.min(1.9, item.aspectRatio || 1.33));
        const w = Math.round(baseH * ar);
        const h = baseH;
        const staggerY = col % 2 === 1 ? 34 : 0;
        const x = clusterX + col * (380 + gapX);
        const y = row * (h + gapY) + staggerY;
        maxRowX = Math.max(maxRowX, x + w);
        prints.push({
          ...item,
          x,
          y,
          w,
          h,
          rotate: deterministicTilt(item.slug),
        });
      });
      clusterX = maxRowX + 240;
    }
  } else {
    const cols = Math.max(3, Math.ceil(Math.sqrt(items.length * 1.35)));
    items.forEach((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const ar = Math.max(0.55, Math.min(1.9, item.aspectRatio || 1.33));
      const h = baseH;
      const w = Math.round(baseH * ar);
      const staggerY = col % 2 === 1 ? 42 : 0;
      const staggerX = row % 2 === 1 ? 36 : 0;
      const x = col * (390 + gapX) + staggerX;
      const y = row * (h + gapY) + staggerY;
      prints.push({
        ...item,
        x,
        y,
        w,
        h,
        rotate: deterministicTilt(item.slug),
      });
    });
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of prints) {
    minX = Math.min(minX, p.x - 80);
    minY = Math.min(minY, p.y - 80);
    maxX = Math.max(maxX, p.x + p.w + 80);
    maxY = Math.max(maxY, p.y + p.h + 110);
  }

  return { prints, bounds: { minX, minY, maxX, maxY } };
}

export function createStudioTable(container: HTMLElement): StudioTableHandle {
  const viewport = container.querySelector<HTMLElement>("[data-table-viewport]");
  const stage = container.querySelector<HTMLElement>("[data-table-stage]");
  const zoomLabel = container.querySelector<HTMLElement>("[data-table-zoom-label]");
  const zoomInBtn = container.querySelector<HTMLButtonElement>("[data-table-zoom-in]");
  const zoomOutBtn = container.querySelector<HTMLButtonElement>("[data-table-zoom-out]");
  const fitBtn = container.querySelector<HTMLButtonElement>("[data-table-fit]");
  const minimap = container.querySelector<HTMLElement>("[data-table-minimap]");
  const minimapPrints = container.querySelector<HTMLElement>("[data-table-minimap-prints]");
  const minimapView = container.querySelector<HTMLElement>("[data-table-minimap-view]");

  if (!viewport || !stage) {
    return {
      render: () => {},
      setActive: () => {},
      destroy: () => {},
    };
  }

  let active = false;
  let placed: PlacedPrint[] = [];
  let bounds = { minX: 0, minY: 0, maxX: 1200, maxY: 800 };

  let camX = 0;
  let camY = 0;
  let camScale = 0.85;
  let targetX = 0;
  let targetY = 0;
  let targetScale = 0.85;
  let rafId = 0;

  let dragging = false;
  let dragDistance = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let velocityX = 0;
  let velocityY = 0;

  const MIN_SCALE = 0.35;
  const MAX_SCALE = 1.85;

  function clampScale(s: number): number {
    return Math.max(MIN_SCALE, Math.min(MAX_SCALE, s));
  }

  function applyTransform(): void {
    stage!.style.transform = `translate3d(${camX.toFixed(1)}px, ${camY.toFixed(1)}px, 0) scale(${camScale.toFixed(4)})`;
    if (zoomLabel) {
      zoomLabel.textContent = `${Math.round(camScale * 100)}%`;
    }
    updateMinimapViewport();
  }

  function updateMinimapViewport(): void {
    if (!minimap || !minimapView) return;
    const bw = Math.max(1, bounds.maxX - bounds.minX);
    const bh = Math.max(1, bounds.maxY - bounds.minY);
    const rect = viewport!.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const worldLeft = -camX / camScale;
    const worldTop = -camY / camScale;
    const worldW = rect.width / camScale;
    const worldH = rect.height / camScale;

    const leftPct = ((worldLeft - bounds.minX) / bw) * 100;
    const topPct = ((worldTop - bounds.minY) / bh) * 100;
    const widthPct = (worldW / bw) * 100;
    const heightPct = (worldH / bh) * 100;

    minimapView.style.left = `${Math.max(-10, Math.min(100, leftPct))}%`;
    minimapView.style.top = `${Math.max(-10, Math.min(100, topPct))}%`;
    minimapView.style.width = `${Math.max(6, Math.min(120, widthPct))}%`;
    minimapView.style.height = `${Math.max(6, Math.min(120, heightPct))}%`;
  }

  function renderMinimapPrints(): void {
    if (!minimapPrints) return;
    minimapPrints.replaceChildren();
    const bw = Math.max(1, bounds.maxX - bounds.minX);
    const bh = Math.max(1, bounds.maxY - bounds.minY);

    for (const p of placed) {
      const dot = document.createElement("span");
      dot.className = "gal-table-mini-print";
      dot.style.left = `${((p.x - bounds.minX) / bw) * 100}%`;
      dot.style.top = `${((p.y - bounds.minY) / bh) * 100}%`;
      dot.style.width = `${Math.max(2, (p.w / bw) * 100)}%`;
      dot.style.height = `${Math.max(2, (p.h / bh) * 100)}%`;
      if (p.dominant) {
        dot.style.backgroundColor = p.dominant;
      }
      minimapPrints.append(dot);
    }
  }

  function scheduleTick(): void {
    if (rafId) return;
    rafId = requestAnimationFrame(tick);
  }

  function tick(): void {
    rafId = 0;
    if (!active) return;

    if (!dragging && (Math.abs(velocityX) > 0.25 || Math.abs(velocityY) > 0.25)) {
      targetX += velocityX;
      targetY += velocityY;
      velocityX *= 0.9;
      velocityY *= 0.9;
    } else if (!dragging) {
      velocityX = 0;
      velocityY = 0;
    }

    const dx = targetX - camX;
    const dy = targetY - camY;
    const ds = targetScale - camScale;

    camX += dx * 0.22;
    camY += dy * 0.22;
    camScale += ds * 0.22;

    if (
      Math.abs(dx) < 0.2 &&
      Math.abs(dy) < 0.2 &&
      Math.abs(ds) < 0.0005 &&
      Math.abs(velocityX) < 0.25 &&
      Math.abs(velocityY) < 0.25
    ) {
      camX = targetX;
      camY = targetY;
      camScale = targetScale;
      applyTransform();
      return;
    }

    applyTransform();
    scheduleTick();
  }

  function fitToViewport(immediate = false): void {
    const rect = viewport!.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const bw = Math.max(1, bounds.maxX - bounds.minX);
    const bh = Math.max(1, bounds.maxY - bounds.minY);
    const padX = Math.min(80, rect.width * 0.06);
    const padY = Math.min(80, rect.height * 0.08);
    const fitScale = clampScale(
      Math.min((rect.width - padX * 2) / bw, (rect.height - padY * 2) / bh, 0.95),
    );

    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;

    targetScale = fitScale;
    targetX = rect.width / 2 - centerX * fitScale;
    targetY = rect.height / 2 - centerY * fitScale;
    velocityX = 0;
    velocityY = 0;

    if (immediate) {
      camX = targetX;
      camY = targetY;
      camScale = targetScale;
      applyTransform();
    } else {
      scheduleTick();
    }
  }

  function zoomAroundPoint(nextScale: number, clientX: number, clientY: number): void {
    const rect = viewport!.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const clamped = clampScale(nextScale);
    const ratio = clamped / targetScale;

    targetX = px - (px - targetX) * ratio;
    targetY = py - (py - targetY) * ratio;
    targetScale = clamped;
    scheduleTick();
  }

  function zoomCenter(factor: number): void {
    const rect = viewport!.getBoundingClientRect();
    zoomAroundPoint(targetScale * factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest("[data-table-hud]")) return;
    dragging = true;
    dragDistance = 0;
    velocityX = 0;
    velocityY = 0;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    viewport.setAttribute("data-dragging", "true");
    viewport.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    dragDistance += Math.hypot(dx, dy);
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    targetX += dx;
    targetY += dy;
    camX = targetX;
    camY = targetY;
    velocityX = dx * 0.65;
    velocityY = dy * 0.65;
    applyTransform();
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    viewport.removeAttribute("data-dragging");
    if (viewport.hasPointerCapture(e.pointerId)) {
      viewport.releasePointerCapture(e.pointerId);
    }
    if (Math.abs(velocityX) > 0.4 || Math.abs(velocityY) > 0.4) {
      scheduleTick();
    }
  };

  const onClickCapture = (e: MouseEvent) => {
    if (dragDistance > 6) {
      e.preventDefault();
      e.stopPropagation();
      dragDistance = 0;
    }
  };

  const onWheel = (e: WheelEvent) => {
    if (!active) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const factor = Math.exp(-e.deltaY * 0.004);
      zoomAroundPoint(targetScale * factor, e.clientX, e.clientY);
    } else if (Math.abs(e.deltaX) > 1) {
      targetX -= e.deltaX;
      targetY -= e.deltaY;
      scheduleTick();
    } else {
      // Natural studio table wheel zoom
      const factor = Math.exp(-e.deltaY * 0.0014);
      zoomAroundPoint(targetScale * factor, e.clientX, e.clientY);
    }
  };

  const onMinimapClick = (e: MouseEvent) => {
    if (!minimap) return;
    const mRect = minimap.getBoundingClientRect();
    const vRect = viewport.getBoundingClientRect();
    const rx = (e.clientX - mRect.left) / mRect.width;
    const ry = (e.clientY - mRect.top) / mRect.height;
    const worldX = bounds.minX + rx * (bounds.maxX - bounds.minX);
    const worldY = bounds.minY + ry * (bounds.maxY - bounds.minY);
    targetX = vRect.width / 2 - worldX * targetScale;
    targetY = vRect.height / 2 - worldY * targetScale;
    scheduleTick();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!active) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
    ) {
      return;
    }
    if (e.key === "=" || e.key === "+") {
      e.preventDefault();
      zoomCenter(1.2);
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      zoomCenter(1 / 1.2);
    } else if (e.key === "0") {
      e.preventDefault();
      fitToViewport(false);
    }
  };

  const onZoomIn = () => zoomCenter(1.22);
  const onZoomOut = () => zoomCenter(1 / 1.22);
  const onFit = () => fitToViewport(false);
  const onResize = () => {
    if (active) updateMinimapViewport();
  };

  viewport.addEventListener("pointerdown", onPointerDown);
  viewport.addEventListener("pointermove", onPointerMove);
  viewport.addEventListener("pointerup", onPointerUp);
  viewport.addEventListener("pointercancel", onPointerUp);
  viewport.addEventListener("click", onClickCapture, true);
  viewport.addEventListener("wheel", onWheel, { passive: false });
  minimap?.addEventListener("click", onMinimapClick);
  zoomInBtn?.addEventListener("click", onZoomIn);
  zoomOutBtn?.addEventListener("click", onZoomOut);
  fitBtn?.addEventListener("click", onFit);
  document.addEventListener("keydown", onKeyDown);
  window.addEventListener("resize", onResize);

  return {
    render(items: TablePrintItem[], groupedBySeries: boolean) {
      const laid = layoutPrints(items, groupedBySeries);
      placed = laid.prints;
      bounds = laid.bounds;

      stage.replaceChildren();
      const frag = document.createDocumentFragment();

      for (const p of placed) {
        const card = document.createElement("a");
        card.className = "gal-table-print";
        card.href = p.href;
        card.setAttribute("aria-label", `Inspect ${p.title}`);
        card.style.left = `${p.x}px`;
        card.style.top = `${p.y}px`;
        card.style.width = `${p.w}px`;
        card.style.setProperty("--print-tilt", `${p.rotate}deg`);
        if (p.dominant) {
          card.style.setProperty("--print-pigment", p.dominant);
        }

        const frame = document.createElement("div");
        frame.className = "gal-table-print-frame";
        frame.style.height = `${p.h}px`;

        const img = document.createElement("img");
        img.src = p.src;
        img.alt = p.title;
        img.draggable = false;
        img.setAttribute("data-protected-photo", "");
        frame.append(img);

        const caption = document.createElement("div");
        caption.className = "gal-table-print-meta";

        const code = document.createElement("span");
        code.className = "gal-table-print-code";
        code.textContent = p.frameCode;

        const title = document.createElement("span");
        title.className = "gal-table-print-title";
        title.textContent = p.title;

        caption.append(code, title);
        card.append(frame, caption);
        frag.append(card);
      }

      stage.append(frag);
      renderMinimapPrints();
      if (active) {
        requestAnimationFrame(() => fitToViewport(true));
      }
    },

    setActive(nextActive: boolean) {
      active = nextActive;
      container.hidden = !active;
      if (active) {
        requestAnimationFrame(() => fitToViewport(true));
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },

    destroy() {
      active = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      viewport.removeEventListener("pointerdown", onPointerDown);
      viewport.removeEventListener("pointermove", onPointerMove);
      viewport.removeEventListener("pointerup", onPointerUp);
      viewport.removeEventListener("pointercancel", onPointerUp);
      viewport.removeEventListener("click", onClickCapture, true);
      viewport.removeEventListener("wheel", onWheel);
      minimap?.removeEventListener("click", onMinimapClick);
      zoomInBtn?.removeEventListener("click", onZoomIn);
      zoomOutBtn?.removeEventListener("click", onZoomOut);
      fitBtn?.removeEventListener("click", onFit);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    },
  };
}
