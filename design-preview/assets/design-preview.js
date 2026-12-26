// design-preview.js: runtime for design files opened inside preview.html.
// Load it synchronously in <head>: <script src="design-preview.js"></script>
//
// Reads the iframe URL hash, e.g. design.html#state=loading&theme=dark&measure
//   state   -> <html data-state="loading|error|...">  (absent when "loaded")
//   theme   -> <html data-theme="light|dark">
//   measure -> draws the gap/padding overlay and the hover tooltip
// Fires `previewchange` on document (detail: { state, theme, measure }) once the
// DOM is ready and on every hash change, so design scripts can react to states
// that CSS alone cannot show (form status messages, open dialogs).
// Call designPreview.redraw() after changing layout from script.

(() => {
  const root = document.documentElement;
  const FONT_SIZE_CLASSES = { 12: "text-xs", 14: "text-sm", 16: "text-base", 18: "text-lg", 20: "text-xl", 24: "text-2xl", 30: "text-3xl", 36: "text-4xl", 48: "text-5xl", 60: "text-6xl", 72: "text-7xl", 96: "text-8xl", 128: "text-9xl" };
  const FONT_WEIGHT_CLASSES = { 100: "font-thin", 200: "font-extralight", 300: "font-light", 400: "font-normal", 500: "font-medium", 600: "font-semibold", 700: "font-bold", 800: "font-extrabold", 900: "font-black" };
  const RADIUS_CLASSES = { 2: "rounded-xs", 4: "rounded-sm", 6: "rounded-md", 8: "rounded-lg", 12: "rounded-xl", 16: "rounded-2xl", 24: "rounded-3xl" };
  const FULL_RADIUS_PX = 999;
  const FIXED_SIZE_SELECTOR = "img, svg, video, canvas, picture, iframe, input, textarea, select, button, [data-measure-size]";
  const OVERLAY_SELECTOR = ".dp-measure-layer, .dp-measure-focus, .dp-measure-tooltip";
  const TOOLTIP_OFFSET_PX = 8;

  // Transitions stay off until after the first frame so a refresh never animates into place.
  const style = document.createElement("style");
  style.textContent = `
:root:not([data-ready]) *, :root:not([data-ready]) *::before, :root:not([data-ready]) *::after { transition: none !important; }
.dp-measure-layer, .dp-measure-focus, .dp-measure-tooltip { inset: auto; margin: 0; padding: 0; border: 0; background: none; overflow: visible; }
.dp-measure-layer { position: absolute; left: 0; top: 0; overflow: hidden; pointer-events: none; z-index: 2147483645; }
.dp-measure-layer i { position: absolute; display: block; }
.dp-measure-layer .dp-padding { background: rgba(196, 43, 43, 0.18); outline: 1px dashed rgba(196, 43, 43, 0.6); outline-offset: -1px; }
.dp-measure-layer .dp-gap-v { border-left: 1px solid #ff3b3b; }
.dp-measure-layer .dp-gap-h { border-top: 1px solid #ff3b3b; }
.dp-measure-layer b { position: absolute; transform: translate(-50%, -50%); padding: 2px 3px; border-radius: 2px; background: #ff3b3b; color: #fff; font: 600 10px/1 ui-monospace, monospace; white-space: nowrap; }
.dp-measure-layer b.dp-padding-label { background: #c42b2b; }
.dp-measure-focus { position: fixed; z-index: 2147483646; pointer-events: none; outline: 1px solid #4da3ff; box-shadow: 0 0 0 100vmax rgba(5, 12, 28, 0.6); }
.dp-measure-tooltip { position: fixed; z-index: 2147483647; display: grid; gap: 8px; max-width: 320px; padding: 8px 12px; border: 1px solid #2b3b57; border-radius: 8px; background: #0b1220; color: #e7e9ea; font: 12px/1.5 ui-monospace, monospace; pointer-events: none; }
.dp-measure-tooltip-heading { display: flex; justify-content: space-between; gap: 16px; }
.dp-measure-tooltip-size { color: #4da3ff; }
.dp-measure-tooltip-classes { display: flex; flex-wrap: wrap; gap: 4px; }
.dp-measure-tooltip-classes span { padding: 0 4px; border-radius: 4px; background: #1f314f; }
`;
  document.head.append(style);

  function readHash() {
    const params = new URLSearchParams(location.hash.slice(1));
    return {
      state: params.get("state") || "loaded",
      theme: params.get("theme") || root.dataset.theme || "light",
      measure: params.has("measure"),
    };
  }

  let current = readHash();

  function applyRootAttributes() {
    current = readHash();
    root.dataset.theme = current.theme;
    if (current.state === "loaded") delete root.dataset.state;
    else root.dataset.state = current.state;
  }

  // Applied before <body> parses, so the first paint already has the right theme and state.
  applyRootAttributes();

  // ---------- Measure overlay ----------

  let focusBox;
  let tooltip;
  const roundPixels = (pixels) => Math.round(pixels * 10) / 10;
  const isVisible = (rect) => rect.width > 0 && rect.height > 0;

  // Measure the open dialog when there is one, else [data-measure-root], else the whole body.
  function measuredRoots() {
    const dialog = [...document.querySelectorAll("dialog[open], [aria-modal='true']")].filter((element) => isVisible(element.getBoundingClientRect())).pop();
    if (dialog) return [dialog];
    const marked = [...document.querySelectorAll("[data-measure-root]")];
    return marked.length ? marked : [document.body];
  }

  function rectOfNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.textContent.trim()) return null;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      return isVisible(rect) ? rect : null;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.matches(OVERLAY_SELECTOR) || node.closest("svg") && node.tagName.toLowerCase() !== "svg") return null;
    const rect = node.getBoundingClientRect();
    return isVisible(rect) && getComputedStyle(node).visibility !== "hidden" ? rect : null;
  }

  // Popovers share the browser's top layer with modal dialogs, so the overlay draws above them.
  function createOverlay(className) {
    return Object.assign(document.createElement("div"), { className, popover: "manual" });
  }

  function drawMeasurements() {
    document.querySelector(".dp-measure-layer")?.remove();
    if (!current.measure) return hideFocus();

    hideFocus();
    const layer = createOverlay("dp-measure-layer");
    // Clip to the page as it is now, so labels near an edge never add scroll.
    layer.style.width = `${root.scrollWidth}px`;
    layer.style.height = `${root.scrollHeight}px`;
    const [measuredRoot] = measuredRoots();
    if (measuredRoot.matches("dialog, [aria-modal='true']")) {
      const { left, top, right, bottom } = measuredRoot.getBoundingClientRect();
      layer.style.clipPath = `polygon(${[[left, top], [right, top], [right, bottom], [left, bottom]].map(([x, y]) => `${x + scrollX}px ${y + scrollY}px`).join(", ")})`;
    }
    const labelledSpots = new Set();

    const mark = (className, box, pixels, labelX, labelY, labelClassName) => {
      const marker = document.createElement("i");
      marker.className = className;
      Object.assign(marker.style, { left: `${box.x + scrollX}px`, top: `${box.y + scrollY}px`, width: `${box.width}px`, height: `${box.height}px` });
      layer.append(marker);

      const spotKey = `${Math.round(labelX)},${Math.round(labelY)}`;
      if (labelledSpots.has(spotKey)) return;
      labelledSpots.add(spotKey);
      const badge = document.createElement("b");
      if (labelClassName) badge.className = labelClassName;
      badge.textContent = String(roundPixels(pixels));
      badge.style.left = `${labelX + scrollX}px`;
      badge.style.top = `${labelY + scrollY}px`;
      layer.append(badge);
    };

    for (const element of measuredRoots().flatMap((measured) => [measured, ...measured.querySelectorAll("*")])) {
      if (element.closest("svg, script, style, head") || element.closest(OVERLAY_SELECTOR)) continue;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (!isVisible(rect) || style.visibility === "hidden") continue;

      // Form controls carry UA padding that is noise for layout work.
      if (!element.matches("input, textarea, select, button")) {
        const left = rect.left + parseFloat(style.borderLeftWidth);
        const top = rect.top + parseFloat(style.borderTopWidth);
        const right = rect.right - parseFloat(style.borderRightWidth);
        const bottom = rect.bottom - parseFloat(style.borderBottomWidth);
        const width = right - left;
        const height = bottom - top;
        const padding = { top: parseFloat(style.paddingTop), right: parseFloat(style.paddingRight), bottom: parseFloat(style.paddingBottom), left: parseFloat(style.paddingLeft) };

        if (padding.top >= 1) mark("dp-padding", { x: left, y: top, width, height: padding.top }, padding.top, left + width / 2, top + padding.top / 2, "dp-padding-label");
        if (padding.bottom >= 1) mark("dp-padding", { x: left, y: bottom - padding.bottom, width, height: padding.bottom }, padding.bottom, left + width / 2, bottom - padding.bottom / 2, "dp-padding-label");
        if (padding.left >= 1) mark("dp-padding", { x: left, y: top, width: padding.left, height }, padding.left, left + padding.left / 2, top + height / 2, "dp-padding-label");
        if (padding.right >= 1) mark("dp-padding", { x: right - padding.right, y: top, width: padding.right, height }, padding.right, right - padding.right / 2, top + height / 2, "dp-padding-label");
      }

      // Gaps between consecutive visible children (elements and text runs), stacked or side by side.
      const childRects = [...element.childNodes].map(rectOfNode).filter(Boolean);
      for (let index = 0; index + 1 < childRects.length; index++) {
        const first = childRects[index];
        const next = childRects[index + 1];
        if (next.top >= first.bottom - 0.5) {
          const gap = next.top - first.bottom;
          if (gap < 1) continue;
          const lineX = Math.max(first.left, next.left) + Math.min(first.width, next.width) / 2;
          mark("dp-gap-v", { x: lineX, y: first.bottom, width: 0, height: gap }, gap, lineX + 14, first.bottom + gap / 2);
        } else if (next.left >= first.right - 0.5) {
          const gap = next.left - first.right;
          if (gap < 1) continue;
          const lineY = Math.max(first.top, next.top) + Math.min(first.height, next.height) / 2;
          mark("dp-gap-h", { x: first.right, y: lineY, width: gap, height: 0 }, gap, first.right + gap / 2, lineY - 9);
        }
      }
    }

    document.body.append(layer);
    layer.showPopover();
  }

  // ---------- Hover tooltip with Tailwind classes ----------

  function spacingClass(prefix, pixels) {
    const units = pixels / 4;
    return Number.isInteger(units * 4) ? `${prefix}-${units}` : `${prefix}-[${roundPixels(pixels)}px]`;
  }

  function sideClasses(prefix, sides) {
    const [top, right, bottom, left] = sides;
    if (sides.every((side) => side === 0)) return [];
    if (sides.every((side) => side === top)) return [spacingClass(prefix, top)];
    if (top === bottom && left === right) return [left && spacingClass(`${prefix}x`, left), top && spacingClass(`${prefix}y`, top)].filter(Boolean);
    const sideNames = ["t", "r", "b", "l"];
    return sides.flatMap((side, index) => (side ? [spacingClass(`${prefix}${sideNames[index]}`, side)] : []));
  }

  function fillsParentWidth(element, rect) {
    const parent = element.parentElement;
    if (!parent) return false;
    const parentStyle = getComputedStyle(parent);
    const contentWidth = parent.clientWidth - parseFloat(parentStyle.paddingLeft) - parseFloat(parentStyle.paddingRight);
    return Math.abs(rect.width - contentWidth) < 1;
  }

  function sizeClasses(element, rect) {
    if (!element.matches(FIXED_SIZE_SELECTOR)) return [];
    if (fillsParentWidth(element, rect)) return ["w-full", spacingClass("h", rect.height)];
    if (Math.abs(rect.width - rect.height) < 0.5) return [spacingClass("size", rect.width)];
    return [spacingClass("w", rect.width), spacingClass("h", rect.height)];
  }

  function textClasses(element, style) {
    const hasOwnText = [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
    if (!hasOwnText && !element.matches("input, textarea, select, button")) return [];
    const fontSize = parseFloat(style.fontSize);
    const lineHeight = parseFloat(style.lineHeight); // NaN for "normal"
    const fontSizeClass = FONT_SIZE_CLASSES[fontSize] || `text-[${roundPixels(fontSize)}px]`;
    const lineHeightClass = lineHeight === fontSize ? "leading-none" : lineHeight ? spacingClass("leading", lineHeight) : null;
    return [fontSizeClass, lineHeightClass, FONT_WEIGHT_CLASSES[style.fontWeight]].filter(Boolean);
  }

  function gapClasses(style) {
    if (!/flex|grid/.test(style.display)) return [];
    const rowGap = parseFloat(style.rowGap) || 0;
    const columnGap = parseFloat(style.columnGap) || 0;
    if (!rowGap && !columnGap) return [];
    if (rowGap === columnGap) return [spacingClass("gap", rowGap)];
    return [rowGap && spacingClass("gap-y", rowGap), columnGap && spacingClass("gap-x", columnGap)].filter(Boolean);
  }

  function radiusClasses(style) {
    const radius = parseFloat(style.borderTopLeftRadius);
    if (!radius) return [];
    if (radius >= FULL_RADIUS_PX) return ["rounded-full"];
    return [RADIUS_CLASSES[radius] || `rounded-[${roundPixels(radius)}px]`];
  }

  function describeElement(element) {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const sidesOf = (property) => ["Top", "Right", "Bottom", "Left"].map((side) => parseFloat(style[`${property}${side}`]) || 0);
    const className = typeof element.className === "string" ? element.classList[0] : element.getAttribute("class")?.split(/\s+/)[0];
    return {
      rect,
      radius: style.borderTopLeftRadius,
      name: element.tagName.toLowerCase() + (className ? `.${className}` : ""),
      classes: [
        ...sizeClasses(element, rect),
        ...textClasses(element, style),
        ...sideClasses("p", sidesOf("padding")),
        ...sideClasses("m", sidesOf("margin")),
        ...gapClasses(style),
        ...radiusClasses(style),
      ],
    };
  }

  function hideFocus() {
    for (const overlay of [focusBox, tooltip]) if (overlay?.matches(":popover-open")) overlay.hidePopover();
  }

  function placeTooltip(rect) {
    const box = tooltip.getBoundingClientRect();
    const fitsBelow = rect.bottom + TOOLTIP_OFFSET_PX + box.height <= innerHeight;
    const top = fitsBelow ? rect.bottom + TOOLTIP_OFFSET_PX : rect.top - TOOLTIP_OFFSET_PX - box.height;
    const left = Math.min(Math.max(TOOLTIP_OFFSET_PX, rect.left), innerWidth - box.width - TOOLTIP_OFFSET_PX);
    tooltip.style.top = `${Math.max(TOOLTIP_OFFSET_PX, top)}px`;
    tooltip.style.left = `${left}px`;
  }

  function handleHover(event) {
    if (!current.measure || !(event.target instanceof Element)) return hideFocus();
    const target = event.target.closest("svg") || event.target;
    const roots = measuredRoots();
    if (!roots.some((measured) => measured !== target && measured.contains(target)) || target.closest(OVERLAY_SELECTOR)) return hideFocus();

    const { rect, radius, name, classes } = describeElement(target);
    Object.assign(focusBox.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, borderRadius: radius });

    const heading = document.createElement("div");
    heading.className = "dp-measure-tooltip-heading";
    heading.append(Object.assign(document.createElement("span"), { textContent: name }));
    heading.append(Object.assign(document.createElement("span"), { className: "dp-measure-tooltip-size", textContent: `${roundPixels(rect.width)} × ${roundPixels(rect.height)}` }));
    tooltip.replaceChildren(heading);
    if (classes.length) {
      const list = document.createElement("div");
      list.className = "dp-measure-tooltip-classes";
      for (const tailwindClass of classes) list.append(Object.assign(document.createElement("span"), { textContent: tailwindClass }));
      tooltip.append(list);
    }

    for (const overlay of [focusBox, tooltip]) if (!overlay.matches(":popover-open")) overlay.showPopover();
    placeTooltip(rect);
  }

  // ---------- Wiring ----------

  let redrawQueued = false;
  function redraw() {
    if (redrawQueued) return;
    redrawQueued = true;
    requestAnimationFrame(() => {
      redrawQueued = false;
      drawMeasurements();
    });
  }

  function announce() {
    document.dispatchEvent(new CustomEvent("previewchange", { detail: { ...current } }));
  }

  window.designPreview = {
    redraw,
    get state() { return current.state; },
    get theme() { return current.theme; },
    get measure() { return current.measure; },
  };

  addEventListener("hashchange", () => {
    applyRootAttributes();
    announce();
    redraw();
  });

  document.addEventListener("DOMContentLoaded", () => {
    focusBox = createOverlay("dp-measure-focus");
    tooltip = createOverlay("dp-measure-tooltip");
    document.body.append(focusBox, tooltip);

    document.addEventListener("pointermove", handleHover, { passive: true });
    root.addEventListener("pointerleave", hideFocus);
    addEventListener("scroll", (event) => {
      hideFocus();
      if (current.measure && event.target !== document) redraw();
    }, { passive: true, capture: true });
    addEventListener("resize", redraw);
    // Layout changes from interaction (accordions, dialogs) settle on these events.
    for (const eventName of ["click", "transitionend", "animationend", "toggle"]) document.addEventListener(eventName, (event) => { if (!event.target.closest?.(OVERLAY_SELECTOR)) redraw(); }, true);
    document.fonts.ready.then(redraw);

    announce();
    redraw();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      root.dataset.ready = "";
    }));
  });
})();
