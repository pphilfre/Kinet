import type { Shape } from "./pluginLayout";
const slots = (n: number) => Array.from({ length: n }, (_, i) => i);
export function nodes(shape: Shape) {
  const k = shape.h / (0.26 + 0.3 * (shape.count - 1));
  return slots(shape.count).map(
    (i) => shape.y + (i - (shape.count - 1) / 2) * 0.3 * k,
  );
}

export function DraftArtwork({
  shape: s,
  unit,
}: {
  shape: Shape;
  unit: number;
}) {
  const w = s.w * unit,
    h = s.h * unit;
  const ink = s.color;
  if (s.kind === "FeedForwardLayer") {
    return (
      <g fill="#0b1620" stroke={ink} strokeWidth="1.7">
        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          rx={3}
          stroke="#e1eaf4"
        />
        {nodes(s).map((y, i) => (
          <circle key={i} cy={(s.y - y) * unit} r={w * 0.31} />
        ))}
      </g>
    );
  }
  if (s.kind === "Convolutional2DLayer") {
    const slice = Math.min(h * 0.274, w);
    return (
      <g stroke={ink} strokeWidth="1.5">
        {slots(s.count).map((i) => {
          const x = -w / 2 + (i * (w - slice)) / Math.max(1, s.count - 1);
          return (
            <path
              key={i}
              fill={ink}
              fillOpacity={0.19}
              d={
                "M" +
                x +
                " " +
                -h / 2 +
                " l" +
                slice +
                " " +
                h * 0.026 +
                " v" +
                h * 0.95 +
                " l" +
                -slice +
                " " +
                h * 0.024 +
                " Z"
              }
            />
          );
        })}
      </g>
    );
  }
  if (["Star", "Planet", "Circle", "BohrAtom"].includes(s.kind)) {
    return (
      <g stroke={ink} fill={ink} fillOpacity=".24">
        <circle r={w / 2} />
        {s.kind === "BohrAtom" && (
          <>
            <circle r={w * 0.27} />
            <circle cx={w * 0.5} r={w * 0.06} fillOpacity="1" />
          </>
        )}
      </g>
    );
  }
  if (s.kind === "MArray")
    return (
      <g>
        {slots(5).map((i) => (
          <rect
            key={i}
            x={-w / 2 + (i * w) / 5}
            y={-h / 2}
            width={w / 5}
            height={h}
            fill="#20364b"
            stroke={ink}
          />
        ))}
      </g>
    );
  return (
    <rect
      x={-w / 2}
      y={-h / 2}
      width={w}
      height={h}
      rx={Math.min(w / 5, 8)}
      stroke={ink}
      fill={ink}
      fillOpacity={0.17}
    />
  );
}
