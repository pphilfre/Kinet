import { FunctionField } from "./FunctionField";
import { segments, crossings } from "./maths";
import { SymbolsButton } from "./SymbolsButton";
import { memo, useState, useLayoutEffect, useRef } from "react";
import type { Layer } from "./motion";
import { blend, tween } from "./mathTimeline";
import { hasParts } from "./parts";
import { Symbols } from "./EquationParts";
import { terms, parsePlot, checkMath, equation, type Settings } from "./maths";
import "katex/dist/katex.min.css";

// Both rows are measured in local CSS pixels so rotated and resized layers keep
// the same matching positions. Matching repeated terms uses occurrence order.
const Row = memo(function Row({ tex }: { tex: string }) {
  return (
    <div className="termRow">
      {terms(tex).map((term, i) => (
        <span
          data-term={term}
          key={i}
          dangerouslySetInnerHTML={{ __html: equation(term) }}
        />
      ))}
    </div>
  );
});
function EquationTransition({
  a,
  b,
  u,
  color,
}: {
  a: string;
  b: string;
  u: number;
  color: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = ref.current!;
    const [old, next] = Array.from(root.children) as HTMLElement[];
    function draw() {
      const w = old.offsetWidth || 1,
        z = next.offsetWidth || 1;
      old.style.transform = "translate(-50%,-50%) scale(" + 1000 / w + ")";
      next.style.transform = "translate(-50%,-50%) scale(" + 1000 / z + ")";
      const available = Array.from(next.children) as HTMLElement[];
      const shared = Array.from(old.children).some((el) =>
        available.some((d) => d.dataset.term === el.getAttribute("data-term")),
      );
      const dist = shared ? 0.09 : 0.62;
      const outgoing = shared ? Math.max(0, 1 - u * 2.25) : 1 - u,
        incoming = shared ? Math.max(0, 1 - (1 - u) * 2.25) : u;
      for (const el of Array.from(old.children) as HTMLElement[]) {
        const index = available.findIndex(
          (d) => d.dataset.term === el.dataset.term,
        );
        const dest = index < 0 ? undefined : available.splice(index, 1)[0];
        el.style.opacity = dest ? "1" : String(outgoing);
        el.style.pointerEvents = dest || outgoing > 0.01 ? "auto" : "none";
        if (!dest) {
          el.style.transform =
            "translateY(" + -dist * w * (1 - outgoing) + "px)";
          continue;
        }
        dest.style.opacity = "0";
        dest.style.pointerEvents = "none";
        const center = (v: HTMLElement) => [
          v.offsetLeft + v.offsetWidth / 2,
          v.offsetTop + v.offsetHeight / 2 - v.parentElement!.offsetHeight / 2,
        ];
        const [x, y] = center(el),
          [X, Y] = center(dest);
        el.style.transform =
          "translate(" +
          u * ((X * w) / z - x) +
          "px," +
          (u * ((Y * w) / z - y) +
            w *
              Math.sin(Math.PI * u) *
              Math.max(-0.225, Math.min(0.225, (X / z - x / w) * 1.25))) +
          "px) scale(" +
          (1 - u + (u * w) / z) +
          ")";
      }
      for (const el of available) {
        el.style.opacity = String(incoming);
        el.style.pointerEvents = incoming > 0.01 ? "auto" : "none";
        el.style.transform = "translateY(" + dist * z * (1 - incoming) + "px)";
      }
    }
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(old);
    observer.observe(next);
    return () => observer.disconnect();
  }, [a, b, u]);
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
        <div
          ref={ref}
          style={{ position: "relative", height: "100%", color, fontSize: 64 }}
        >
          <Row tex={a} />
          <Row tex={b} />
        </div>
      </foreignObject>
    </g>
  );
}
export function MathSprite({ layer, frame }: { layer: Layer; frame: number }) {
  const group = useRef<SVGGElement>(null);
  const [time, update] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = group.current!.parentElement!;
    const tick = (e: Event) => update((e as CustomEvent<number | null>).detail);
    el.addEventListener("math-frame", tick);
    return () => el.removeEventListener("math-frame", tick);
  }, []);
  const { a, b, u, m } = tween(layer, time ?? frame);
  return (
    <g ref={group}>
      {hasParts(layer) ? (
        <Symbols a={a} b={b} u={u} color={layer.color} />
      ) : layer.kind === "Equation" ? (
        <EquationTransition
          a={a.formula!}
          b={b.formula!}
          u={u}
          color={layer.color}
        />
      ) : (
        <MathArtwork
          thickness={layer.strokeWidth}
          fill={layer.fill}
          kind={layer.kind}
          m={m}
          a={a}
          b={b}
          u={u}
          color={layer.color}
        />
      )}
    </g>
  );
}
export const MathArtwork = memo(function MathArtwork({
  kind,
  thickness,
  fill,
  a,
  b,
  u,
  m,
  color,
}: {
  kind: string;
  thickness?: number;
  fill?: string;
  a: Settings;
  b: Settings;
  u: number;
  m: Settings;
  color: string;
}) {
  const x = m.horizontal!,
    y = m.vertical!;
  if (kind === "Vector") {
    const r = Math.hypot(x, y) / 10,
      t = Math.min(0.056, r * 0.36);
    return (
      <g transform={"rotate(" + (-Math.atan2(y, x) * 180) / Math.PI + ")"}>
        <line x1={-r} x2={r - t * 0.8} stroke={color} strokeWidth=".014" />
        <polygon
          points={[
            [r, 0],
            [r - t, -t / 2],
            [r - t, t / 2],
          ].join(" ")}
        />
      </g>
    );
  }
  const rows = kind === "Graph" ? blend(a, b, u) : [];
  const points: number[][] = crossings(m);
  if (m.intercepts)
    for (const row of rows)
      for (let i = 1; i < row.length; i++) {
        const [x0, y0] = row[i - 1],
          [x1, y1] = row[i];
        if (y0 !== y1 && (y0 === 0 || y0 * y1 < 0))
          points.push([x0 - (y0 * (x1 - x0)) / (y1 - y0), 0]);
      }
  let line: number[][] = [];
  if (
    m.point !== undefined &&
    kind === "Graph" &&
    !m.formula?.startsWith("data:")
  ) {
    const { f } = parsePlot(m.formula!, m.params),
      t = m.point,
      v = f(t);
    if (Math.abs(v) <= y) {
      points.push([t, v]);
      const slope = (f(t + 0.0001) - f(t - 0.0001)) / 0.0002;
      if (m.tangent && Number.isFinite(slope))
        line = [-1, 1].map((d) => {
          const dx =
            d *
            Math.min(
              x * 0.35,
              x - d * t,
              slope ? (y - Math.sign(slope) * d * v) / Math.abs(slope) : x,
            );
          return [t + dx, v + dx * slope];
        });
    }
  }
  const ink = kind === "Axes" ? color : "#a8b4cd";
  return (
    <g transform="scale(0.125)">
      <g stroke={ink} strokeWidth=".022">
        {m.grid &&
          Array.from({ length: 2 * Math.floor(x) + 1 }, (_, i) => (
            <path
              key={"gx" + i}
              opacity=".28"
              d={"M" + ((i - Math.floor(x)) * 4) / x + " -2.25v4.5"}
            />
          ))}
        {m.grid &&
          Array.from({ length: 2 * Math.floor(y) + 1 }, (_, i) => (
            <path
              key={"gy" + i}
              opacity=".28"
              d={"M-4 " + ((i - Math.floor(y)) * 2.25) / y + "h8"}
            />
          ))}
        <path d="M-4 0H4 M0 -2.25V2.25" />
        {Array.from({ length: 2 * Math.floor(x) + 1 }, (_, i) => (
          <path
            key={i}
            d={"M" + ((i - Math.floor(x)) * 4) / x + " -.055v.11"}
          />
        ))}
        {Array.from({ length: 2 * Math.floor(y) + 1 }, (_, i) => (
          <path
            key={i}
            d={"M-.055 " + ((i - Math.floor(y)) * 2.25) / y + "h.11"}
          />
        ))}
      </g>
      <g
        fill={ink}
        fontSize=".30"
        fontFamily="Arial"
        textAnchor="middle"
        dominantBaseline="middle"
      >
        <text x="3.8" y=".24">
          {m.xlabel ?? "x"}
        </text>
        <text x=".22" y="-2.04">
          {m.ylabel ?? "y"}
        </text>
      </g>
      {m.compareWith &&
        segments({ ...m, formula: m.compareWith }).map((row, i) => (
          <polyline
            key={"other" + i}
            fill="none"
            stroke="#2563eb"
            strokeWidth=".032"
            points={row
              .map(([px, py]) => [(4 * px) / x, (-2.25 * py) / y])
              .join(" ")}
          />
        ))}
      {kind === "Graph" &&
        rows.map((row, i) => (
          <g key={i}>
            {fill && row.length > 1 && (
              <polygon
                fill={fill}
                fillOpacity={0.45}
                points={[[row[0][0], 0], ...row, [row.at(-1)![0], 0]]
                  .map(([a, b]) => [(4 * a) / x, (-2.25 * b) / y])
                  .join(" ")}
              />
            )}
            <polyline
              pathLength="100"
              strokeDasharray="100 100"
              strokeDashoffset="var(--draw-offset, 0)"
              key={i}
              points={row
                .map(([a, b]) => [(4 * a) / x, (-2.25 * b) / y])
                .join(" ")}
              fill="none"
              stroke={color}
              strokeWidth={((thickness ?? 4) * 0.047) / 4}
            />
          </g>
        ))}
      {line.length > 0 && (
        <polyline
          points={line
            .map(([a, b]) => [(a * 4) / x, (-b * 2.25) / y])
            .join(" ")}
          stroke={color}
          strokeWidth=".026"
        />
      )}
      {points.map(([a, b], i) => (
        <circle
          key={i}
          cx={(4 * a) / x}
          cy={(-2.25 * b) / y}
          r=".09"
          fill={color}
          stroke="#202020"
          strokeWidth=".014"
        />
      ))}
    </g>
  );
});
export function MathFields({
  layer,
  save,
}: {
  layer: Layer;
  save: (l: Layer) => void;
}) {
  const [draft, set] = useState<Settings | null>(null);
  const m = draft ?? layer.math!,
    vector = layer.kind === "Vector";
  let error = "";
  try {
    checkMath(layer.kind, m);
  } catch (e) {
    error = (e as Error).message.slice(0, 120);
  }
  let params: Record<string, number> = {};
  if (layer.kind === "Graph" && m.formula && !m.formula.startsWith("data:")) {
    try {
      params = parsePlot(m.formula, m.params).params;
    } catch {
      /* checkMath reports syntax errors above */
    }
  }
  function commit() {
    if (draft && !error) {
      save({
        ...layer,
        math:
          layer.kind === "Graph"
            ? {
                ...draft,
                params: Object.keys(params).length ? params : undefined,
              }
            : draft,
      });
      set(null);
    }
  }
  return (
    <section
      className="mathFields"
      onKeyDown={(e) => {
        if (e.key === "Enter" && !(e.target instanceof HTMLTextAreaElement)) {
          e.preventDefault();
          e.currentTarget
            .querySelector<HTMLInputElement>("input:focus")
            ?.blur();
        }
        if (e.key === "Escape") {
          e.stopPropagation();
          set(null);
        }
      }}
    >
      {layer.kind === "Equation" && (
        <SymbolsButton
          initial={m.formula}
          save={(formula) => {
            save({ ...layer, math: { ...m, formula } });
            set(null);
          }}
        />
      )}
      {m.formula?.startsWith("data:") ? (
        <label className="pointData">
          Data · x,y
          <textarea
            aria-label="Data points"
            value={m.formula.slice(5).replaceAll(";", "\n")}
            onChange={(e) =>
              set({
                ...m,
                formula: "data:" + e.target.value.replaceAll("\n", ";"),
              })
            }
            onBlur={commit}
          />
        </label>
      ) : layer.kind === "Graph" && m.formula !== undefined ? (
        <FunctionField
          value={m.formula}
          change={(formula) => set({ ...m, formula })}
          commit={commit}
        />
      ) : (
        m.formula !== undefined && (
          <label>
            {layer.kind === "Equation" ? "LaTeX" : "f(x)"}
            <input
              maxLength={160}
              spellCheck={false}
              value={m.formula}
              onChange={(e) =>
                set({
                  ...m,
                  formula:
                    layer.kind === "Equation"
                      ? e.target.value.replaceAll("²", "^2")
                      : e.target.value,
                })
              }
              onBlur={commit}
            />
          </label>
        )
      )}
      {Object.entries(params).map(([name, value], i) => {
        function update(v: number) {
          const math = { ...m, params: { ...params, [name]: v } };
          try {
            checkMath("Graph", math);
            save({ ...layer, math });
            set(null);
          } catch {
            set(math);
          }
        }
        return (
          <label key={name} className="param">
            <i>{name}</i>
            <input
              type="number"
              step="any"
              aria-label={"Value " + name}
              key={value}
              defaultValue={+value.toFixed(5)}
              onBlur={(e) => {
                if (e.target.value && +e.target.value !== +value.toFixed(5))
                  update(+e.target.value);
                else e.target.value = String(+value.toFixed(5));
              }}
            />
            <input
              type="range"
              aria-label={"Slide " + name}
              min={Math.min(-5, value)}
              max={Math.max(5, value)}
              step=".01"
              style={{ accentColor: ["#16a34a", "#2563eb", "#9333ea"][i % 3] }}
              value={value}
              onChange={(e) => update(+e.target.value)}
            />
          </label>
        );
      })}
      {layer.kind !== "Equation" &&
        (["horizontal", "vertical"] as const).map((prop, i) => (
          <label key={prop}>
            {(vector ? "Vector " : "Limit ±") + (i ? "Y" : "X")}
            <input
              type="number"
              step="any"
              value={Number.isFinite(m[prop]) ? m[prop] : ""}
              onChange={(e) => set({ ...m, [prop]: e.target.valueAsNumber })}
              onBlur={commit}
            />
          </label>
        ))}
      {layer.kind === "Graph" && !m.formula?.startsWith("data:") && (
        <details>
          <summary>Domain, labels & annotations</summary>
          <label>
            Intersect g(x)
            <input
              maxLength={160}
              placeholder="e.g. 2x + 1"
              value={m.compareWith ?? ""}
              onChange={(e) =>
                set({ ...m, compareWith: e.target.value || undefined })
              }
              onBlur={commit}
            />
          </label>
          {(["from", "to"] as const).map((k, i) => (
            <label key={k}>
              {i ? "Domain end" : "Domain start"}
              <input
                type="number"
                step="any"
                placeholder={String((i ? 1 : -1) * m.horizontal!)}
                value={m[k] ?? ""}
                onChange={(e) =>
                  set({
                    ...m,
                    [k]: e.target.value ? +e.target.value : undefined,
                  })
                }
                onBlur={commit}
              />
            </label>
          ))}
          {(["xlabel", "ylabel"] as const).map((k, i) => (
            <label key={k}>
              {i ? "Y label" : "X label"}
              <input
                maxLength={8}
                value={m[k] ?? (i ? "y" : "x")}
                onChange={(e) => set({ ...m, [k]: e.target.value })}
                onBlur={commit}
              />
            </label>
          ))}
          {(["grid", "intercepts", "point", "tangent"] as const).map((k, i) => (
            <label key={k}>
              {["Gridlines", "X intercepts", "Point", "Tangent"][i]}
              <input
                type="checkbox"
                disabled={!!error || (k === "tangent" && m.point === undefined)}
                checked={k === "point" ? m.point !== undefined : !!m[k]}
                onChange={(e) =>
                  save({
                    ...layer,
                    math: {
                      ...m,
                      [k]:
                        k === "point"
                          ? e.target.checked
                            ? Math.min(
                                m.to ?? m.horizontal!,
                                Math.max(m.from ?? -m.horizontal!, 0),
                              )
                            : undefined
                          : e.target.checked,
                    },
                  })
                }
              />
            </label>
          ))}
          {m.point !== undefined && (
            <label>
              Point x
              <input
                type="range"
                min={m.from ?? -m.horizontal!}
                max={m.to ?? m.horizontal}
                step=".01"
                value={m.point}
                onChange={(e) =>
                  save({ ...layer, math: { ...m, point: +e.target.value } })
                }
              />
              {m.point}
            </label>
          )}
        </details>
      )}
      {error ? (
        <small role="alert">{error} Esc resets.</small>
      ) : layer.kind === "Graph" && m.formula?.startsWith("data:") ? (
        <small>Drag a point on the canvas to edit it.</small>
      ) : null}
    </section>
  );
}
