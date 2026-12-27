import { Formula } from "./FunctionField";
import { memo } from "react";
import { stops } from "./mathTimeline";
import { equation } from "./maths";
import type { Layer } from "./motion";
const Mini = memo(({ tex }: { tex: string }) => (
  <span
    className="stepMath"
    dangerouslySetInnerHTML={{ __html: equation(tex) }}
  />
));
export const StepList = memo(function StepList({
  layer,
  frame,
  jump,
}: {
  layer: Layer;
  frame: number;
  jump: (n: number) => void;
}) {
  const list = stops(layer);
  const current = list.findLastIndex((k) => k.frame <= frame);
  return (
    <section className="stepList">
      <strong>
        Steps <small>{list.length}</small>
      </strong>
      {list.map(({ math: m, frame: f }, i) => {
        const previous = list[i - 1]?.math.formula;
        const extra =
          previous && m.formula?.startsWith(previous + "+")
            ? m.formula.slice(previous.length + 1)
            : undefined;
        return (
          <button
            key={f}
            aria-current={current === i ? "step" : undefined}
            title={"Go to step " + (i + 1) + " at frame " + f}
            onClick={() => jump(f)}
          >
            <small>{String(i + 1).padStart(2, "0")}</small>
            {layer.kind === "Equation" ? (
              <Mini tex={m.formula!} />
            ) : (
              <span className="stepMath">
                {extra && <small>+</small>}
                {m.formula?.startsWith("data:") ? (
                  m.formula.split(";").length + " points"
                ) : m.formula ? (
                  <Formula value={extra ?? m.formula} />
                ) : (
                  [m.horizontal, m.vertical].join(", ")
                )}
              </span>
            )}
            <small>{f}f</small>
          </button>
        );
      })}
    </section>
  );
});
