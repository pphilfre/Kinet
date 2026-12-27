import { useLayoutEffect, useRef, useState } from "react";
import { evaluate } from "./redraw";
import type { Layer } from "./motion";

export function RedrawSprite({
  layer,
  frame,
}: {
  layer: Layer;
  frame: number;
}) {
  const group = useRef<SVGGElement>(null);
  const [time, update] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = group.current!.parentElement!;
    const tick = (e: Event) => update((e as CustomEvent<number | null>).detail);
    el.addEventListener("math-frame", tick);
    return () => el.removeEventListener("math-frame", tick);
  }, []);
  const p = layer.redraw!,
    b = p.basis;
  return (
    <g
      ref={group}
      transform={`scale(${1 / b.size}) translate(${-b.x} ${-b.y})`}
    >
      {evaluate(p, time ?? frame).map(
        ({ color, points, radius, width, opacity, dash, fill }, i) => {
          const ink = layer.color === b.color ? color : layer.color;
          if (points.length === 1)
            return (
              <g key={i}>
                {time === null && (
                  <circle
                    cx={points[0][0]}
                    cy={points[0][1]}
                    r={radius}
                    stroke="transparent"
                    strokeWidth={12}
                    fill="none"
                  />
                )}
                <circle
                  cx={points[0][0]}
                  cy={points[0][1]}
                  r={radius}
                  stroke={ink}
                  strokeWidth={width}
                  fill={fill ? ink : "none"}
                  fillOpacity={fill}
                  opacity={opacity}
                />
              </g>
            );
          const path = points
            .map(([x, y]) => x.toFixed(3) + "," + y.toFixed(3))
            .join(" ");
          return (
            <g key={i}>
              {time === null && (
                <polyline
                  points={path}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={12}
                />
              )}
              <polyline
                points={path}
                fill="none"
                stroke={ink}
                strokeWidth={width}
                opacity={opacity}
                strokeDasharray={dash || undefined}
                strokeLinejoin="round"
              />
            </g>
          );
        },
      )}
    </g>
  );
}
