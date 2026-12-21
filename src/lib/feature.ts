export function initFeature() {
  const root = document.querySelector<HTMLElement>("[data-feature]");
  const stage = root?.querySelector<HTMLElement>(".plates");
  const film = root?.querySelector<HTMLElement>(".film");
  const counter = root?.querySelector<HTMLElement>("[data-number]");
  if (!root || !stage || !film || !counter) return;
  const storageKey = `art-dcesares-feature:${root.dataset.feature}`;

  const prints = Array.from(stage.querySelectorAll<HTMLElement>("[data-plate]"));
  const frames = Array.from(film.querySelectorAll<HTMLAnchorElement>("[data-select]"));
  const markers = root.querySelectorAll<HTMLButtonElement>(".landmark");
  const studio = root.querySelector<HTMLAnchorElement>("[data-pair-link]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let current = prints.findIndex(print => !print.hidden);

  const show = (index: number, initial = false) => {
    const next = (index + prints.length) % prints.length;
    const direction = Math.sign(index - current);
    const moveFocus = prints[current].contains(document.activeElement);
    prints[current].hidden = true;
    frames[current].removeAttribute("aria-current");
    current = next;
    const print = prints[next];
    const frame = frames[next];
    print.hidden = false;
    if (studio) {
      const left = print.dataset.plate!;
      const right = print.querySelector<HTMLElement>(".plate + .plate")?.dataset.slug
        ?? prints[(current + 1) % prints.length].dataset.plate!;
      studio.href = "/diptych/?" + new URLSearchParams({ left, right });
    }
    if (moveFocus) print.querySelector("a")?.focus({ preventScroll: true });
    frame.setAttribute("aria-current", "true");
    counter.textContent = String(next + 1).padStart(2, "0");
    root.style.setProperty("--turn", `${next / prints.length}turn`);
    for (const marker of markers) {
      marker.setAttribute("aria-pressed", String(marker.dataset.select === print.dataset.plate));
    }

    // Keep the selected frame visible without scrolling the page vertically.
    const left = frame.offsetLeft - (film.clientWidth - frame.offsetWidth) / 2;
    film.scrollTo({ left, behavior: initial || reduced.matches ? "instant" : "smooth" });
    if (!initial && !reduced.matches && direction) {
      print.animate([
        { opacity: 0.35, transform: `translateX(${direction * 14}px)` },
        { opacity: 1, transform: "none" },
      ], { duration: 330, easing: "cubic-bezier(.2,.7,.2,1)" });
    }
    try {
      sessionStorage.setItem(storageKey, print.dataset.plate!);
    } catch { /* The sequence works without storage. */ }
  };

  let selected = current;
  try {
    const saved = sessionStorage.getItem(storageKey);
    const index = prints.findIndex(print => print.dataset.plate === saved);
    if (index >= 0) selected = index;
  } catch { /* Keep the editorial cover. */ }
  show(selected, true);
  root.setAttribute("data-ready", "");
  // Without scripting each thumbnail links directly to the exhibition.
  for (const frame of frames) {
    frame.setAttribute("role", "button");
    frame.addEventListener("keydown", event => {
      if (event.key === " ") {
        event.preventDefault();
        frame.click();
      }
    });
  }

  root.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const control = (event.target as Element).closest<HTMLElement>("[data-select], [data-step], [data-random-print]");
    if (!control) return;
    event.preventDefault();
    if (control.hasAttribute("data-random-print")) {
      show(current + 1 + Math.floor(Math.random() * (prints.length - 1)));
    } else if (control.dataset.step) show(current + Number(control.dataset.step));
    else show(prints.findIndex(print => print.dataset.plate === control.dataset.select));
  });

  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
      document.querySelector("dialog[open]")) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    show(current + (event.key === "ArrowLeft" ? -1 : 1));
    if (film.contains(document.activeElement)) frames[current].focus({ preventScroll: true });
  };
  document.addEventListener("keydown", onKey);
  document.addEventListener("astro:before-swap", () => {
    document.removeEventListener("keydown", onKey);
  }, { once: true });

  let origin: Touch | undefined;
  stage.addEventListener("touchstart", event => {
    origin = event.touches.length === 1 ? event.touches[0] : undefined;
  }, { passive: true });
  stage.addEventListener("touchend", event => {
    if (!origin) return;
    const dx = event.changedTouches[0].clientX - origin.clientX;
    const dy = event.changedTouches[0].clientY - origin.clientY;
    origin = undefined;
    if (Math.abs(dx) < Math.max(44, Math.abs(dy) * 1.5)) return;
    if (event.cancelable) event.preventDefault();
    show(current + (dx < 0 ? 1 : -1));
  });
}
