import type { PointerEvent } from "react";
import { clamp, type Layer, type Key } from "./motion";
import { tween, changeMath } from "./mathTimeline";
import { notice } from "./dialog";
export function MathHandles({
  active,
  pose,
  animate,
  show,
  replace,
}: {
  active: Layer;
  pose: Key;
  animate: boolean;
  show: (l: Layer | null) => void;
  replace: (l: Layer) => void;
}) {
  const { frame, size } = pose;
  const settings = tween(active, frame).m;
  const handles =
    settings.formula?.startsWith("data:") && active.kind === "Graph"
      ? settings.formula
          .slice(5)
          .split(";")
          .map((pair) => pair.split(",").map(Number))
      : null;
  function editPoint(e: PointerEvent<SVGCircleElement>, index: number) {
    if (e.button !== 0) return;
    e.stopPropagation();
    const el = e.currentTarget,
      matrix = el.getScreenCTM()!.inverse();
    el.setPointerCapture(e.pointerId);
    let current: Layer | undefined,
      error = "";
    el.onpointermove = (ev) => {
      const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(matrix);
      const h = settings.horizontal!,
        v = settings.vertical!;
      const round = (n: number, max: number) => clamp(+n.toFixed(2), -max, max);
      const next = { ...settings };
      if (handles) {
        const points = handles.slice();
        points[index] = [
          round((p.x * 2 * h) / size, h),
          round((-p.y * 2 * v) / (size * 0.5625), v),
        ];
        next.formula = "data:" + points.map((pair) => pair.join(",")).join(";");
      } else {
        next.horizontal = round((p.x * 10) / size, 100);
        next.vertical = round((-p.y * 10) / size, 100);
        if (!next.horizontal && !next.vertical) return;
      }
      try {
        current = changeMath(active, frame, next, animate);
        show(current);
        error = "";
      } catch (e) {
        current = undefined;
        show(null);
        error = (e as Error).message;
      }
    };
    el.onpointerup =
      el.onpointercancel =
      el.onlostpointercapture =
        (ev) => {
          el.onpointerup =
            el.onpointercancel =
            el.onlostpointercapture =
            el.onpointermove =
              null;
          show(null);
          if (ev.type === "pointerup") {
            if (current) replace(current);
            else if (error) notice(error);
          }
        };
  }
  return (
    <>
      {active.kind === "Vector" && (
        <circle
          aria-label="Vector tip"
          pointerEvents="all"
          r="10"
          cx={(settings.horizontal! * size) / 10}
          cy={(-settings.vertical! * size) / 10}
          onPointerDown={(e) => editPoint(e, 0)}
        />
      )}
      {handles?.map(([x, y], i) => (
        <circle
          key={i}
          aria-label={"Data point " + (i + 1)}
          pointerEvents="all"
          r="8"
          cx={(x * size) / (2 * settings.horizontal!)}
          cy={(-y * 0.5625 * size) / (2 * settings.vertical!)}
          onPointerDown={(e) => editPoint(e, i)}
        />
      ))}
    </>
  );
}
