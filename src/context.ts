import type { MouseEvent } from "react";
import { notice } from "./dialog";
async function copyImage(node: Element) {
  try {
    const target = document.createElement("canvas");
    const ctx = target.getContext("2d")!;
    let src: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement;
    if (
      node instanceof HTMLCanvasElement ||
      node instanceof HTMLVideoElement ||
      node instanceof HTMLImageElement
    )
      src = node;
    else {
      src = new Image();
      if (node instanceof SVGImageElement) src.src = node.href.baseVal;
      else {
        const clone = node.cloneNode(true) as SVGSVGElement;
        clone.style.background = getComputedStyle(node).backgroundColor;
        const rect = node.getBoundingClientRect();
        clone.setAttribute("width", String(rect.width * 2));
        clone.setAttribute("height", String(rect.height * 2));
        src.src =
          "data:image/svg+xml;charset=utf-8," +
          encodeURIComponent(new XMLSerializer().serializeToString(clone));
      }
      await src.decode();
    }
    target.width =
      src instanceof HTMLVideoElement
        ? src.videoWidth
        : src instanceof HTMLImageElement
          ? src.naturalWidth
          : src.width;
    target.height =
      src instanceof HTMLVideoElement
        ? src.videoHeight
        : src instanceof HTMLImageElement
          ? src.naturalHeight
          : src.height;
    ctx.drawImage(src, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) =>
      target.toBlob((b) => (b ? resolve(b) : reject())),
    );
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    notice("Image copied");
  } catch {
    notice("Could not copy this image. Check clipboard and image permissions.");
  }
}
type Items = Record<string, false | undefined | (() => unknown)>;
export function context(e: MouseEvent, items: Items) {
  if (
    e.defaultPrevented ||
    (e.target as Element).closest(
      "textarea,input:not([type=range]),select,[contenteditable],math-field",
    )
  )
    return;
  const hit = e.target as Element;
  const cover = hit.closest(".artButton,.card")?.querySelector("svg.cover");
  const rect = cover?.getBoundingClientRect();
  const picture =
    (rect &&
    e.clientX >= rect.left &&
    e.clientX <= rect.right &&
    e.clientY >= rect.top &&
    e.clientY <= rect.bottom
      ? cover
      : null) ??
    hit.closest("[data-object]")?.querySelector("image") ??
    hit.closest(
      "img,image,canvas,video,svg.cover,svg.pluginStage,svg[aria-label=Artboard]",
    );
  if (picture) items = { "Copy image": () => copyImage(picture), ...items };
  e.preventDefault();
  document.querySelector(".popup")?.remove();
  const menu = document.createElement("div");
  menu.className = "popup";
  menu.popover = "auto";
  menu.setAttribute("role", "menu");
  for (const [label, run] of Object.entries(items)) {
    const b = document.createElement("button");
    b.textContent = label;
    b.disabled = !run;
    b.setAttribute("role", "menuitem");
    b.onclick = () => {
      menu.remove();
      if (run) run();
    };
    menu.append(b);
  }
  ((e.target as Element).closest("dialog[open]") ?? document.body).append(menu);
  menu.showPopover();
  const anchor = e.currentTarget.getBoundingClientRect();
  const x = e.clientX || anchor.left,
    y = e.clientY || anchor.bottom;
  menu.style.left =
    Math.max(4, Math.min(x, innerWidth - menu.offsetWidth - 6)) + "px";
  menu.style.top =
    Math.max(4, Math.min(y, innerHeight - menu.offsetHeight - 6)) + "px";
  menu.ontoggle = () => {
    if (!menu.matches(":popover-open")) menu.remove();
  };
  const buttons = Array.from(
    menu.querySelectorAll<HTMLButtonElement>("button:enabled"),
  );
  buttons[0]?.focus({ preventScroll: true });
  menu.onkeydown = (e) => {
    e.stopPropagation();
    if (["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      buttons[
        (buttons.indexOf(document.activeElement as HTMLButtonElement) +
          (e.key === "ArrowUp" ? -1 : 1) +
          buttons.length) %
          buttons.length
      ]?.focus();
    }
  };
}
