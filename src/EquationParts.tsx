import { memo, useLayoutEffect, useRef, useState } from "react";
import { neutral, parts, type Adjustment } from "./parts";
import { changeMath, mathKey, tween } from "./mathTimeline";
import { clamp, type Layer } from "./motion";
import type { Settings } from "./maths";
import { notice } from "./dialog";

const Row = memo(({ tex }: { tex: string }) => (
  <div
    className="symbolRow"
    dangerouslySetInnerHTML={{ __html: parts(tex).markup }}
  />
));
function measure(row: HTMLElement) {
  const w = row.offsetWidth || 1;
  row.style.transform = "translate(-50%,-50%) scale(" + 1000 / w + ")";
  const symbols = Array.from(row.querySelectorAll<HTMLElement>("[data-part]"));
  return symbols
    .map((el) => {
      const i = Number(el.dataset.part);
      let x = el.offsetWidth / 2,
        y = el.offsetHeight / 2 - row.offsetHeight / 2;
      for (
        let node: HTMLElement | null = el;
        node && node !== row;
        node = node.offsetParent as HTMLElement | null
      ) {
        x += node.offsetLeft;
        y += node.offsetTop;
      }
      return { i, el, w, x: x / w - 0.5, y: y / w, width: el.offsetWidth / w };
    })
    .sort((a, b) => a.i - b.i);
}
type Glyphs = ReturnType<typeof measure>;
export function Symbols({
  a,
  b,
  u,
  color,
}: {
  a: Settings;
  b: Settings;
  u: number;
  color: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const metrics = useRef<Glyphs[]>([]);
  const paint = useRef(() => {});
  const left = a.formula!,
    right = b.formula!;
  useLayoutEffect(() => {
    const rows = Array.from(root.current!.children) as HTMLElement[];
    function layout() {
      if (!root.current) return;
      metrics.current = rows.map(measure);
      paint.current();
    }
    const observer = new ResizeObserver(layout);
    for (const row of rows) observer.observe(row);
    metrics.current = rows.map(measure);
    return () => observer.disconnect();
  }, [left, right]);
  useLayoutEffect(() => {
    paint.current = () => {
      const [src, dst] = metrics.current;
      if (!src || !dst) return;
      const [one, two] = Array.from(root.current!.children) as HTMLElement[];
      const alpha = (x: number) =>
        color +
        Math.round(x * 255)
          .toString(16)
          .padStart(2, "0");
      one.style.color = alpha(left === right ? 1 : 1 - u);
      two.style.color = alpha(left === right ? 0 : u);
      const free = [...dst];
      const from = parts(left).atoms,
        to = parts(right).atoms;
      for (const d of dst) {
        d.el.style.opacity = "0";
        d.el.style.pointerEvents = "none";
      }
      for (const g of src) {
        const index = free.findIndex((d) => to[d.i].text === from[g.i].text);
        const dest = index === -1 ? undefined : free.splice(index, 1)[0];
        const start = a.parts?.[g.i] ?? neutral,
          end = dest ? (b.parts?.[dest.i] ?? neutral) : start;
        const dx = dest ? dest.x - g.x : 0,
          dy = dest ? dest.y - g.y : -0.13;
        const x = start.x + u * (end.x - start.x + dx);
        const y =
          start.y +
          u * (end.y - start.y + dy) +
          Math.sin(Math.PI * u) * clamp(dx * 0.55, -0.17, 0.17);
        const size =
          (1 - u) * start.scale +
          u * end.scale * (dest && g.width ? dest.width / g.width : 1);
        g.el.style.transform =
          "translate(" + x * g.w + "px," + y * g.w + "px) scale(" + size + ")";
        g.el.style.color = color;
        g.el.style.opacity = String(
          dest
            ? start.opacity * (1 - u) + end.opacity * u
            : start.opacity * (1 - u) ** 2,
        );
      }
      for (const d of free) {
        const p = b.parts?.[d.i] ?? neutral;
        d.el.style.color = color;
        d.el.style.opacity = String(p.opacity * u * u);
        d.el.style.transform =
          "translate(" +
          p.x * d.w +
          "px," +
          (p.y + 0.13 * (1 - u)) * d.w +
          "px) scale(" +
          p.scale +
          ")";
      }
    };
    paint.current();
  }, [a, b, color, u]);
  return (
    <g transform="scale(.001)">
      <foreignObject
        x={-500}
        y={-500}
        width={1000}
        height={1000}
        overflow="visible"
        pointerEvents="none"
      >
        <div className="symbolLayout" ref={root}>
          <Row tex={left} />
          <Row tex={right} />
        </div>
      </foreignObject>
    </g>
  );
}
export function adjust(
  layer: Layer,
  frame: number,
  ids: number[],
  patch: Partial<Adjustment>,
  animate: boolean,
  relative = false,
) {
  const m = tween(layer, frame).m;
  const offsets = { ...m.parts };
  for (const id of ids) {
    const p = offsets[id] ?? neutral;
    offsets[id] = relative
      ? {
          ...p,
          x: clamp(p.x + patch.x!, -20, 20),
          y: clamp(p.y + patch.y!, -20, 20),
        }
      : { ...p, ...patch };
  }
  if (animate) return mathKey(layer, frame, { ...m, parts: offsets });
  const apply = (s: Settings) =>
    s.formula === m.formula
      ? {
          ...s,
          parts: {
            ...s.parts,
            ...Object.fromEntries(ids.map((i) => [i, offsets[i]])),
          },
        }
      : s;
  return {
    ...layer,
    math: apply(layer.math!),
    keys: layer.keys.map((k) => (k.math ? { ...k, math: apply(k.math) } : k)),
  };
}
export function PartsPanel({
  layer,
  frame,
  animate,
  selected,
  pick,
  save,
}: {
  layer: Layer;
  frame: number;
  animate: boolean;
  selected: number[];
  pick: (ids: number[]) => void;
  save: (l: Layer) => void;
}) {
  const m = tween(layer, frame).m,
    tex = m.formula!;
  const { atoms, groups } = parts(tex);
  const ids = selected.filter((i) => atoms[i]).sort((a, b) => a - b);
  const primary = ids[0],
    part = atoms[primary],
    p = m.parts?.[primary] ?? neutral;
  const [draft, set] = useState("");
  function replace() {
    if (!part) return;
    if (ids.some((v, i) => v !== primary + i)) return;
    const group = groups.find(
      (g) => g.ids.length === ids.length && g.ids.every((v, i) => v === ids[i]),
    );
    const start = group?.start ?? part.start,
      end = group?.end ?? atoms[ids.at(-1)!].end;
    const script = group && ["Exponent", "Subscript"].includes(group.role);
    const removeScript = script && !draft.trim();
    const bracket = tex[start - 1] === "{";
    const value = group && !bracket ? "{" + draft.trim() + "}" : draft.trim();
    const next = removeScript
      ? tex.slice(0, start - (bracket ? 2 : 1)) +
        tex.slice(end + Number(bracket))
      : tex.slice(0, start) + value + tex.slice(end);
    try {
      save(changeMath(layer, frame, { formula: next, parts: {} }, animate));
      pick([]);
      set("");
    } catch (e) {
      notice((e as Error).message);
    }
  }
  return (
    <section className="symbolPanel">
      <div className="symbolHeader">
        {part
          ? part.role +
            " · " +
            (ids.length === 1 ? part.text : ids.length + " symbols")
          : "Select a symbol"}
      </div>
      <div className="symbolList">
        {atoms.map((v, i) => (
          <button
            key={i}
            title={v.role + " " + v.text + " · " + (i + 1)}
            aria-pressed={ids.includes(i)}
            onClick={(e) =>
              pick(
                e.shiftKey
                  ? ids.includes(i)
                    ? ids.filter((j) => j !== i)
                    : [...ids, i]
                  : [i],
              )
            }
          >
            {v.text}
          </button>
        ))}
      </div>
      {part ? (
        <>
          {groups
            .filter((g) => g.ids.includes(primary) && g.ids.length > 1)
            .map((g) => (
              <button key={g.start} onClick={() => pick(g.ids)}>
                Select {g.role.toLowerCase()}
              </button>
            ))}
          {(["scale", "opacity"] as const).map((key, i) => (
            <label key={key}>
              {i ? "Alpha" : "Scale"}
              <input
                type="number"
                key={primary + "-" + frame + "-" + p[key]}
                aria-label={"Symbol " + key}
                min={i ? 0 : 10}
                max={i ? 100 : 500}
                defaultValue={Math.round(p[key] * 100)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                onBlur={(e) => {
                  const v =
                    clamp(
                      e.currentTarget.valueAsNumber,
                      i ? 0 : 10,
                      i ? 100 : 500,
                    ) / 100;
                  if (Number.isFinite(v) && v !== p[key])
                    save(adjust(layer, frame, ids, { [key]: v }, animate));
                }}
              />
              %
            </label>
          ))}
          <div className="partReplace">
            <input
              aria-label="Replace selection"
              placeholder="LaTeX"
              value={draft}
              onChange={(e) => set(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") replace();
              }}
            />
            <button
              disabled={ids.some((n, i) => n !== primary + i)}
              onClick={replace}
            >
              {draft ? "Replace" : "Remove"}
            </button>
          </div>
          <button
            onClick={() => save(adjust(layer, frame, ids, neutral, animate))}
          >
            Reset selected
          </button>
        </>
      ) : (
        <small>
          Drag symbols on the canvas. Shift-click to move several together.
        </small>
      )}
    </section>
  );
}
