import { FileCode2, Layers3 } from "lucide-react";
const gold = "#ffbf51",
  mint = "#64ded2",
  blue = "#89b4ff",
  purple = "#ae99ff";
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
function line(fn: (x: number) => number, from = 32, to = 367) {
  return range(to - from + 1)
    .map((i) => from + i + "," + fn(i + from))
    .join(" ");
}
export function Cover({ art, visual }: { art?: string; visual?: boolean }) {
  const exp = (x: number) => 120 - 32 * Math.exp((x - 47) / 299);
  if (!art) {
    const Icon = visual ? Layers3 : FileCode2;
    return (
      <div className="cover generic">
        <Icon />
      </div>
    );
  }
  return (
    <svg
      className="cover"
      viewBox="0 0 400 146"
      aria-hidden
      preserveAspectRatio="xMidYMid meet"
      fill="none"
      strokeWidth="1.65"
    >
      <g stroke="#b9c4db" strokeWidth="1.1">
        {["demo", "arc", "euler", "fourier"].includes(art) && (
          <path
            d={
              art === "fourier"
                ? "M19 73H380m-6 -3 6 3-6 3M40 128V14l-3 6m3-6 3 6"
                : "M28 120H378l-6 -3m6 3-6 3M47 133V12l-3 6m3-6 3 6"
            }
          />
        )}
      </g>
      <g
        fontFamily="Cambria Math, Georgia, serif"
        fontStyle="italic"
        fontSize="18"
        fill="#f6f8ff"
      >
        {art === "demo" && (
          <>
            {range(4).map((i) => {
              const x = 47 + i * 75;
              return (
                <path
                  key={i}
                  d={`M${x} 120V${exp(x)} L${x + 75} ${exp(x + 75)}V120Z`}
                  fill={mint}
                  fillOpacity={0.32 + i * 0.043}
                  stroke="#92d5d5"
                  strokeWidth="1.15"
                />
              );
            })}
            <polyline
              stroke={gold}
              strokeWidth="2.8"
              fill="none"
              points={line(exp, 47, 347)}
            />
            {range(5).map((i) => (
              <circle key={i} cx={47 + i * 75} cy={exp(47 + i * 75)} r="3.4" />
            ))}
            <text x="122" y="46" fontSize="24">
              f(x) = e
              <tspan dy="-10" fontSize="15">
                x
              </tspan>
            </text>
            <text x="59" y="22">
              y
            </text>
            <text x="377" y="138">
              x
            </text>
            <text x="22" y="92">
              1
            </text>
            <text x="340" y="139">
              1
            </text>
            <text x="23" y="40">
              e
            </text>
          </>
        )}
        {art === "orbit" && (
          <>
            <ellipse
              cx="200"
              cy="73"
              rx="121"
              ry="52"
              stroke={gold}
              strokeDasharray="8 8"
              fill="none"
              transform="rotate(-5 200 73)"
            />
            <circle cx="80" cy="80" r="14" fill={gold} />
            <circle cx="319" cy="59" r="11" fill={mint} />
            <rect
              width="54"
              height="54"
              x="173"
              y="46"
              transform="rotate(12 200 73)"
              fill={purple}
            />
          </>
        )}
        {art === "fourier" && (
          <>
            <path
              d="M40 101V45H119V101H198V45H277V101H356V73"
              stroke={gold}
              fill="none"
              strokeWidth="2"
            />
            {[1, 3, 9].map((n, i) => (
              <polyline
                key={n}
                stroke={[blue, "#6e85fa", purple][i]}
                strokeWidth="2"
                opacity={i === 2 ? 1 : 0.67}
                fill="none"
                points={line(
                  (x) =>
                    73 -
                    35 *
                      range(n).reduce(
                        (s, j) =>
                          s +
                          Math.sin(((2 * j + 1) * (x - 40) * Math.PI) / 79) /
                            (2 * j + 1),
                        0,
                      ),
                  40,
                  356,
                )}
              />
            ))}
            <text fontSize="16" x="142" y="23">
              4/π ∑ sin(nx)/n
            </text>
          </>
        )}
        {art === "fields" && (
          <>
            {range(121).map((i) => {
              const x = (i % 11) - 5,
                y = Math.floor(i / 11) - 5,
                r = Math.hypot(x, y);
              return (
                r > 0 &&
                r < 5.55 && (
                  <path
                    key={i}
                    transform={`translate(${118 + x * 16} ${73 + y * 12}) rotate(${(Math.atan2(-x, y) * 180) / Math.PI})`}
                    d="M-6 0H5L1 -2.5M5 0L1 2.5"
                    stroke={r < 2 ? mint : r < 4 ? blue : "#819aff"}
                    fill="none"
                    strokeWidth="1.35"
                  />
                )
              );
            })}
            <text x="235" y="81" fontSize="22">
              F(x,y) = (−y, x)
            </text>
          </>
        )}
        {art === "arc" && (
          <>
            <polyline
              points={line((x) => 120 - ((x - 47) * (347 - x)) / 242, 47, 347)}
              stroke={gold}
              fill="none"
              strokeWidth="2.6"
            />
            <path
              d="M197 26V120M47 27H197"
              stroke="#a4b3c9"
              strokeDasharray="5 5"
            />
            <path
              d="M47 120L117 33l-9 5m9-5-3 10"
              stroke={mint}
              strokeWidth="2.6"
            />
            <circle cx="197" cy="27" r="4" fill={gold} />
            <text x="210" y="76">
              h
              <tspan dy="5" fontSize="13">
                max
              </tspan>
            </text>
            <text x="78" y="42">
              v₀
            </text>
            <text x="245" y="23">
              y = x tan θ − …
            </text>
          </>
        )}
        {art === "euler" && (
          <>
            <polyline
              points={line((x) => 120 - 94 * Math.exp(-(x - 47) / 65), 47, 357)}
              stroke={blue}
              fill="none"
              strokeWidth="2.5"
            />
            <polyline
              points={range(10)
                .map((i) => 47 + i * 34 + "," + (120 - 94 * 0.5 ** i))
                .join(" ")}
              fill="none"
              stroke={gold}
              strokeWidth="2.2"
            />
            {range(10).map((i) => (
              <circle
                key={i}
                cx={47 + i * 34}
                cy={120 - 94 * 0.5 ** i}
                r="3.7"
                fill={mint}
              />
            ))}
            <text x="146" y="44" fontSize="21">
              yₙ₊₁ = yₙ + h f(xₙ, yₙ)
            </text>
          </>
        )}
        {art === "complex" && (
          <>
            <path d="M47 73H214M127 7V139" stroke="#b5c2db" />
            <circle cx="127" cy="73" r="56" stroke={blue} fill="none" />
            <path
              d="M127 73L160 28l-9 4m9-4-1 10"
              stroke={mint}
              strokeWidth="2.7"
            />
            <path d="M148 73Q149 61 139 56" stroke={gold} fill="none" />
            <circle cx="160" cy="28" r="4" fill={mint} />
            <text x="155" y="65">
              θ
            </text>
            <text x="237" y="80" fontSize="23">
              z = re
              <tspan dy="-9" fontSize="16">
                iθ
              </tspan>
            </text>
            <text x="185" y="92" fontSize="14">
              Re
            </text>
            <text x="138" y="16" fontSize="14">
              Im
            </text>
          </>
        )}
      </g>
    </svg>
  );
}
