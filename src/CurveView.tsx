import { curves, insert, type Layer, type Key } from "./motion";
import { stops } from "./mathTimeline";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
export function CurveView({
  layer,
  frame,
  jump,
  save,
  locked,
}: {
  layer: Layer;
  frame: number;
  jump: (f: number) => void;
  save: (l: Layer) => void;
  locked: boolean;
}) {
  const [parameter, choose] = useState("");
  const [zoom, setZoom] = useState(1);
  const names = [
    ...new Set(stops(layer).flatMap((k) => Object.keys(k.math.params ?? {}))),
  ];
  const name = names.includes(parameter) ? parameter : names[0];
  const keys = name ? stops(layer) : layer.keys;
  if (keys.length < 2)
    return (
      <div className="curveView">Add another graph key to edit its curve.</div>
    );
  const index = Math.min(
    keys.length - 2,
    Math.max(
      0,
      keys.findLastIndex((k) => k.frame <= frame),
    ),
  );
  const current = keys[index],
    next = keys[index + 1];
  const values = keys.map((k) =>
    name ? (k.math?.params?.[name] ?? 1) : k.opacity,
  );
  const min = Math.min(...values),
    max = Math.max(...values);
  const y = (n: number) =>
    max === min ? 50 : 94 - (88 * (n - min)) / (max - min);
  const start = keys[0].frame,
    finish = keys.at(-1)!.frame;
  const span = Math.max((finish - start) / zoom, next.frame - current.frame);
  const left = Math.max(
    start,
    Math.min(finish - span, (current.frame + next.frame - span) / 2),
  );
  const x = (f: number) => (1000 * (f - left)) / span;
  const segments = keys.slice(0, -1).flatMap((k, i) => {
    const n = keys[i + 1];
    if (k.frame > left + span || n.frame < left) return [];
    const a = x(k.frame),
      b = x(n.frame),
      h = y(values[i]),
      v = y(values[i + 1]),
      d = (b - a) / 3;
    const path = [
      "C" + [a + d, h, b - d, v, b, v],
      "L" + [b, v],
      "Q" + [(a + b) / 2, h, b, v],
      "Q" + [(a + b) / 2, v, b, v],
      "H" + b + "V" + v,
    ][curves.indexOf(k.ease)];
    return ["M" + [a, h] + path];
  });
  return (
    <div className="curveView">
      <section>
        <select
          aria-label="Graph channel"
          value={name ?? "Opacity"}
          onChange={(e) => choose(e.target.value)}
        >
          {(names.length ? names : ["Opacity"]).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <button
          title="Previous interval"
          disabled={!index}
          onClick={() => jump(keys[index - 1].frame)}
        >
          <ChevronLeft />
        </button>
        <span>
          {current.frame} – {next.frame} f
        </span>
        <button
          title="Next interval"
          disabled={index >= keys.length - 2}
          onClick={() => jump(next.frame)}
        >
          <ChevronRight />
        </button>
        <select
          aria-label="Interval easing"
          disabled={locked}
          value={current.ease}
          onChange={(e) =>
            save({
              ...layer,
              keys: insert(layer.keys, {
                ...layer.keys.find((k) => k.frame === current.frame)!,
                ease: e.target.value as Key["ease"],
              }),
            })
          }
        >
          {curves.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <label>
          Zoom{" "}
          <input
            type="range"
            min={1}
            max={Math.max(4, keys.length)}
            value={zoom}
            onChange={(e) => setZoom(+e.target.value)}
          />
        </label>
      </section>
      <div>
        <span>{+max.toFixed(3)}</span>
        <span>{+min.toFixed(3)}</span>
        <svg
          viewBox="0 0 1000 100"
          preserveAspectRatio="none"
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            jump(Math.round(left + (span * (e.clientX - r.left)) / r.width));
          }}
        >
          <rect
            x={x(current.frame)}
            width={x(next.frame) - x(current.frame)}
            height="100"
            fill="#16a34a1a"
          />
          <path
            d={segments.join(" ")}
            vectorEffect="non-scaling-stroke"
            strokeWidth="2"
            stroke="#16a34a"
            fill="none"
          />
          <path
            d={"M" + x(frame) + " 0v100"}
            stroke="currentColor"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
    </div>
  );
}
