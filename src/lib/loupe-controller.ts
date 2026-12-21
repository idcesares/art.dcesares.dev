export interface OpticalLoupeOptions {
  /** Root element to listen for pointer movement over images */
  scope: HTMLElement;
  /** CSS selector matching inspectable <img> elements inside scope */
  imageSelector: string;
  /** Magnification factor (default 2.4) */
  zoom?: number;
  /** Loupe lens diameter in px (default 184) */
  size?: number;
  /** Optional toggle button synced with active state */
  toggleButton?: HTMLButtonElement | null;
  /** Allow holding Alt key for temporary loupe peek even when toggled off */
  allowAltPeek?: boolean;
  /** Callback when loupe active state changes */
  onToggle?: (active: boolean) => void;
}

export interface OpticalLoupeHandle {
  isActive(): boolean;
  setActive(active: boolean): void;
  toggle(): void;
  destroy(): void;
}

export function createOpticalLoupe(options: OpticalLoupeOptions): OpticalLoupeHandle {
  const {
    scope,
    imageSelector,
    zoom = 2.4,
    size = 184,
    toggleButton = null,
    allowAltPeek = false,
    onToggle,
  } = options;

  let toggledOn = false;
  let altHeld = false;
  let visible = false;
  let currentImg: HTMLImageElement | null = null;
  let pointerX = 0;
  let pointerY = 0;
  let rafId = 0;

  const lens = document.createElement("div");
  lens.className = "gal-loupe";
  lens.setAttribute("aria-hidden", "true");
  lens.style.width = `${size}px`;
  lens.style.height = `${size}px`;
  lens.innerHTML = `<span class="gal-loupe-crosshair"></span><span class="gal-loupe-badge">${zoom.toFixed(1)}×</span>`;
  document.body.append(lens);

  function isEngaged(): boolean {
    return toggledOn || (allowAltPeek && altHeld);
  }

  function hideLens(): void {
    if (!visible) return;
    visible = false;
    lens.removeAttribute("data-visible");
    scope.removeAttribute("data-loupe-hover");
  }

  function syncButton(): void {
    if (toggleButton) {
      toggleButton.setAttribute("aria-pressed", String(toggledOn));
    }
    scope.setAttribute("data-loupe-active", String(toggledOn));
  }

  function updateLens(): void {
    rafId = 0;
    if (!isEngaged() || !currentImg) {
      hideLens();
      return;
    }

    const rect = currentImg.getBoundingClientRect();
    if (
      rect.width < 10 ||
      rect.height < 10 ||
      pointerX < rect.left ||
      pointerX > rect.right ||
      pointerY < rect.top ||
      pointerY > rect.bottom
    ) {
      hideLens();
      return;
    }

    const src = currentImg.currentSrc || currentImg.src;
    if (!src) {
      hideLens();
      return;
    }

    const relX = pointerX - rect.left;
    const relY = pointerY - rect.top;
    const bgW = rect.width * zoom;
    const bgH = rect.height * zoom;
    const bgX = -(relX * zoom - size / 2);
    const bgY = -(relY * zoom - size / 2);

    // Keep the visible thumbnail beneath the detail image while it loads.
    lens.style.backgroundImage = currentImg.loading === "lazy" && currentImg.src !== src
      ? `url("${currentImg.src}"), url("${src}")`
      : `url("${src}")`;
    lens.style.backgroundSize = `${bgW.toFixed(1)}px ${bgH.toFixed(1)}px`;
    lens.style.backgroundPosition = `${bgX.toFixed(1)}px ${bgY.toFixed(1)}px`;
    lens.style.transform = `translate3d(${(pointerX - size / 2).toFixed(1)}px, ${(pointerY - size / 2).toFixed(1)}px, 0)`;

    if (!visible) {
      visible = true;
      lens.setAttribute("data-visible", "true");
      scope.setAttribute("data-loupe-hover", "true");
    }
  }

  function scheduleUpdate(): void {
    if (!rafId) {
      rafId = requestAnimationFrame(updateLens);
    }
  }

  const onPointerMove = (e: PointerEvent) => {
    pointerX = e.clientX;
    pointerY = e.clientY;
    altHeld = e.altKey;

    if (!isEngaged()) {
      hideLens();
      return;
    }

    const target = e.target as HTMLElement | null;
    const img = target?.closest(imageSelector) as HTMLImageElement | null;
    currentImg = img;
    scheduleUpdate();
  };

  const onPointerLeave = () => {
    currentImg = null;
    hideLens();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (allowAltPeek && e.key === "Alt") {
      altHeld = true;
      scheduleUpdate();
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    if (allowAltPeek && e.key === "Alt") {
      altHeld = false;
      if (!toggledOn) hideLens();
    }
  };

  const onToggleClick = () => {
    setActive(!toggledOn);
  };

  function setActive(next: boolean): void {
    toggledOn = next;
    syncButton();
    if (!isEngaged()) {
      hideLens();
    } else {
      scheduleUpdate();
    }
    onToggle?.(toggledOn);
  }

  scope.addEventListener("pointermove", onPointerMove, { passive: true });
  scope.addEventListener("pointerleave", onPointerLeave);
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);
  toggleButton?.addEventListener("click", onToggleClick);
  syncButton();

  return {
    isActive: () => toggledOn,
    setActive,
    toggle: () => setActive(!toggledOn),
    destroy() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      scope.removeEventListener("pointermove", onPointerMove);
      scope.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      toggleButton?.removeEventListener("click", onToggleClick);
      scope.removeAttribute("data-loupe-active");
      scope.removeAttribute("data-loupe-hover");
      lens.remove();
    },
  };
}
