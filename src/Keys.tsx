import { Fragment } from "react";
import { tween, stops } from "./mathTimeline";
import { context } from "./context";
import { sample, insert } from "./motion";
import { Action } from "./Controls";
import { Slider } from "@astryxdesign/core/Slider";
import { useLayoutEffect } from "react";
import { useRef, useState, useEffect, type PointerEvent } from "react";
import { Minus, Plus, Copy, Trash2, Clipboard, Maximize2 } from "lucide-react";
import { clamp, fps, type Layer, type Key } from "./motion";
import { notice } from "./dialog";
type Ref = { id: string; key: Key };
const token = (id: string, f: number) => JSON.stringify([id, f]);
export function Keys({
  deleteLayer,
  resizeEnd,
  layers,
  end,
  frame,
  jump,
  active,
  select,
  apply,
  playing,
  dropMath,
}: {
  deleteLayer: (id: string) => void;
  resizeEnd: (n: number) => void;
  layers: Layer[];
  end: number;
  frame: number;
  jump: (n: number) => void;
  active?: string;
  select: (id: string) => void;
  apply: (next: Layer[]) => void;
  playing: boolean;
  dropMath: (dt: DataTransfer, frame: number, target?: Layer) => void;
}) {
  const [zoom, scale] = useState(1),
    [picked, mark] = useState(new Set<string>()),
    [delta, offset] = useState(0);
  const [box, rect] = useState<number[] | null>(null);
  const [copy, store] = useState<Ref[]>([]);
  const panel = useRef<HTMLDivElement>(null),
    ruler = useRef<HTMLDivElement>(null),
    anchor = useRef<Ref | null>(null);
  const order = layers.slice().reverse();
  const refs = layers.flatMap((l) => l.keys.map((key) => ({ id: l.id, key })));
  const selected = refs.filter((r) => picked.has(token(r.id, r.key.frame)));
  useEffect(() => {
    if (picked.size && !selected.some((r) => r.id === active)) {
      mark(new Set());
      anchor.current = null;
    }
  }, [active]);
  const windowRef = useRef<HTMLDivElement>(null);
  const [width, measure] = useState(900);
  const pivot = useRef<{ fraction: number; x: number } | null>(null);
  const win = windowRef;
  function zoomTo(n: number, client?: number) {
    const line = ruler.current!,
      viewport = win.current!;
    const box = line.getBoundingClientRect(),
      gutter = line.offsetLeft;
    const x =
      client === undefined
        ? clamp(
            (frame / end) * box.width - viewport.scrollLeft,
            0,
            viewport.clientWidth - gutter - 25,
          )
        : client - box.left - viewport.scrollLeft;
    pivot.current = {
      fraction:
        client === undefined ? frame / end : (client - box.left) / box.width,
      x,
    };
    scale(clamp(n, 1, 32));
  }
  useLayoutEffect(() => {
    const viewport = win.current!;
    const observer = new ResizeObserver(() => measure(viewport.clientWidth));
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const viewport = win.current!,
      line = ruler.current!;
    if (pivot.current) {
      viewport.scrollLeft =
        pivot.current.fraction * line.clientWidth - pivot.current.x;
      pivot.current = null;
    }
  }, [zoom]);
  useEffect(() => {
    const viewport = win.current!;
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        e.preventDefault();
        zoomTo(zoom * Math.exp(-e.deltaY * 0.003), e.clientX);
      } else if (
        e.shiftKey ||
        (viewport.scrollHeight === viewport.clientHeight && zoom > 1)
      ) {
        e.preventDefault();
        viewport.scrollLeft += e.deltaX || e.deltaY;
      }
    }
    viewport.addEventListener("wheel", wheel, { passive: false });
    return () => viewport.removeEventListener("wheel", wheel);
  }, [zoom, frame, end]);
  useLayoutEffect(() => {
    const viewport = win.current!,
      line = ruler.current!;
    const x = (frame / end) * line.clientWidth;
    const room = viewport.clientWidth - line.offsetLeft - 25;
    if (
      !playing &&
      room > 0 &&
      (x < viewport.scrollLeft || x > viewport.scrollLeft + room)
    )
      viewport.scrollLeft = x - room / 2;
  }, [frame, end, playing]);
  const step =
    [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 2400, 3600].find(
      (n) => end / n <= Math.max(3, ((width - 225) * zoom) / 68),
    ) || 3600;
  const pct = (n: number) => (100 * n) / end + "%";
  const pos = (x: number) =>
    clamp(
      Math.round(
        ((x - ruler.current!.getBoundingClientRect().left) * end) /
          ruler.current!.clientWidth,
      ),
      0,
      end,
    );
  function drag(
    e: PointerEvent,
    update: (x: number, y: number) => void,
    finish: (ok: boolean) => void = () => {},
  ) {
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    el.onpointermove = (v) => update(v.clientX, v.clientY);
    el.onpointerup =
      el.onpointercancel =
      el.onlostpointercapture =
        (v) => {
          el.onpointermove =
            el.onpointerup =
            el.onpointercancel =
            el.onlostpointercapture =
              null;
          finish(v.type === "pointerup");
        };
  }
  const removable = selected.some(
    (r) =>
      r.key &&
      layers
        .find((l) => l.id === r.id)!
        .keys.some((k) => !picked.has(token(r.id, k.frame))),
  );
  useEffect(() => {
    const clear = (e: Event) => {
      if (!(e.target as Element).closest(".timeline")) mark(new Set());
    };
    window.addEventListener("pointerdown", clear, true);
    return () => window.removeEventListener("pointerdown", clear, true);
  }, []);
  function remove() {
    if (!selected.length) return;
    const next = layers.map((l) => {
      const keys = l.keys.filter((k) => !picked.has(token(l.id, k.frame)));
      return { ...l, keys: keys.length ? keys : [l.keys[0]] };
    });
    if (next.some((l, n) => l.keys.length !== layers[n].keys.length))
      apply(next);
    mark(new Set());
  }
  function move(group: Ref[], shift: number, paste = false) {
    if (!group.length || (!paste && !shift)) return;
    const next = layers.map((l) => ({
      ...l,
      keys: l.keys.filter(
        (k) =>
          paste || !group.some((r) => r.id === l.id && r.key.frame === k.frame),
      ),
    }));
    const result = new Set<string>();
    for (const { id, key } of group) {
      const l = next.find((l) => l.id === id),
        f = key.frame + shift;
      if (!l || f < 0 || f > end || l.keys.some((k) => k.frame === f)) {
        notice("Choose empty frames inside the timeline.");
        return;
      }
      l.keys.push({ ...key, frame: f });
      result.add(token(id, f));
    }
    next.forEach((l) => l.keys.sort((a, b) => a.frame - b.frame));
    if (
      next.some(
        (l) => l.outFrame !== undefined && l.keys[0].frame >= l.outFrame,
      )
    ) {
      notice("Move the out frame after the first key.");
      return;
    }
    apply(next);
    mark(result);
  }
  function paste() {
    move(copy, frame - Math.min(...copy.map((c) => c.key.frame)), true);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        panel.current?.closest(".designing") ||
        document.querySelector("dialog[open],.renderOverlay,.shade,.popup") ||
        (e.target as HTMLElement).closest(
          "input,select,textarea,[contenteditable]",
        )
      )
        return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.code === "KeyA")
        mark(new Set(refs.map((r) => token(r.id, r.key.frame))));
      else if (ctrl && e.code === "KeyC" && selected.length) {
        store(selected);
        notice("Copied " + selected.length + " keys");
      } else if (ctrl && e.code === "KeyV" && copy.length) paste();
      else if (
        (e.key === "Backspace" || e.key === "Delete") &&
        selected.length
      ) {
        if (removable) remove();
        else if (active) {
          mark(new Set());
          deleteLayer(active);
        }
      } else if (e.key === "Escape") mark(new Set());
      else if (
        e.shiftKey &&
        selected.length &&
        ["ArrowLeft", "ArrowRight"].includes(e.key)
      )
        move(selected, e.key === "ArrowLeft" ? -1 : 1);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  function begin(e: PointerEvent, l: Layer, k: Key) {
    e.stopPropagation();
    const t = token(l.id, k.frame);
    let next = new Set(picked);
    if (e.shiftKey && anchor.current) {
      const a = anchor.current;
      const rows = [layers.findIndex((v) => v.id === a.id), layers.indexOf(l)];
      for (const r of refs) {
        const n = layers.findIndex((v) => v.id === r.id);
        if (
          n >= Math.min(...rows) &&
          n <= Math.max(...rows) &&
          r.key.frame >= Math.min(a.key.frame, k.frame) &&
          r.key.frame <= Math.max(a.key.frame, k.frame)
        )
          next.add(token(r.id, r.key.frame));
      }
    } else if (e.ctrlKey || e.metaKey) {
      if (next.has(t)) next.delete(t);
      else next.add(t);
    } else if (!next.has(t)) next = new Set([t]);
    anchor.current = { id: l.id, key: k };
    select(l.id);
    mark(next);
    jump(k.frame);
    if (!next.has(t)) return;
    const group = refs.filter((r) => next.has(token(r.id, r.key.frame)));
    const min = Math.min(...group.map((r) => r.key.frame)),
      max = Math.max(...group.map((r) => r.key.frame));
    const occupied = new Set(
      refs.map((r) => token(r.id, r.key.frame)).filter((v) => !next.has(v)),
    );
    let d = 0;
    drag(
      e,
      (x) => {
        d = clamp(
          Math.round(((x - e.clientX) * end) / ruler.current!.clientWidth),
          -min,
          end - max,
        );

        if (!e.altKey && d) {
          const target = k.frame + d;
          const snapped = [
            0,
            end,
            frame,
            ...refs.filter((r) => r.id !== l.id).map((r) => r.key.frame),
          ].sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0];
          if (
            (Math.abs(snapped - target) * ruler.current!.clientWidth) / end <=
            5
          )
            d = clamp(snapped - k.frame, -min, end - max);
        }
        while (
          d &&
          group.some((r) => occupied.has(token(r.id, r.key.frame + d)))
        )
          d -= Math.sign(d);
        offset(d);
        panel.current!.style.setProperty("--drag-time", pct(k.frame + d));
      },
      (ok) => {
        panel.current!.style.removeProperty("--drag-time");
        offset(0);
        if (ok && d) {
          move(group, d);
          jump(k.frame + d);
        }
      },
    );
  }
  function marquee(e: PointerEvent, l: Layer) {
    const x = e.clientX,
      y = e.clientY,
      keep = e.ctrlKey || e.metaKey || e.shiftKey;
    select(l.id);
    jump(pos(x));
    if (!keep) mark(new Set());
    const bounds = panel.current!.getBoundingClientRect();
    const rows = Array.from(
      panel.current!.querySelectorAll(".track:not(.parameterTrack)"),
    ).map((el) => el.getBoundingClientRect());
    const rulerRect = ruler.current!.getBoundingClientRect();
    drag(
      e,
      (xx, yy) => {
        const left = Math.min(x, xx),
          right = Math.max(x, xx),
          top = Math.min(y, yy),
          bottom = Math.max(y, yy);
        rect([
          left - bounds.left,
          top - bounds.top,
          right - left,
          bottom - top,
        ]);
        const group = keep ? new Set(picked) : new Set<string>();
        rows.forEach((row, n) => {
          if (row.top > bottom || row.bottom < top) return;
          for (const k of order[n].keys) {
            const cx = rulerRect.left + (k.frame / end) * rulerRect.width;
            if (cx >= left && cx <= right)
              group.add(token(order[n].id, k.frame));
          }
        });
        mark(group);
      },
      () => rect(null),
    );
  }
  return (
    <>
      <div className="keyTools">
        <span>
          {selected.length
            ? selected.length + " selected"
            : "Middle-drag to pan"}
        </span>
        <div className="keyActions">
          <Action
            name="Copy keys"
            compact
            icon={<Copy />}
            disabled={!selected.length}
            onClick={() => store(selected)}
          />
          <Action
            name="Paste keys at playhead"
            compact
            icon={<Clipboard />}
            disabled={!copy.length}
            onClick={paste}
          />
          <Action
            name={removable ? "Delete selected keys" : "Delete layer"}
            compact
            icon={<Trash2 />}
            disabled={!removable && !active}
            onClick={() => {
              if (removable) remove();
              else if (active) {
                mark(new Set());
                deleteLayer(active);
              }
            }}
          />
        </div>
        <Action
          name="Zoom out"
          compact
          icon={<Minus />}
          disabled={zoom <= 1}
          onClick={() => zoomTo(zoom / 1.5)}
        />
        <div className="zoomScale">
          <Slider
            label="Timeline zoom"
            isLabelHidden
            min={0}
            max={5}
            step={0.05}
            valueDisplay="none"
            value={Math.log2(zoom)}
            onChange={(n: number) => zoomTo(2 ** n)}
          />
        </div>
        <Action
          name="Zoom in"
          compact
          icon={<Plus />}
          disabled={zoom >= 32}
          onClick={() => zoomTo(zoom * 1.5)}
        />
        <Action
          name="Fit timeline"
          compact
          icon={<Maximize2 />}
          onClick={() => zoomTo(1)}
        />
      </div>
      <div
        className="keyWindow"
        onContextMenu={(e) => {
          const row = (e.target as Element).closest<HTMLElement>(
            "[data-track]",
          );
          const l = layers.find((v) => v.id === (row?.dataset.track ?? active));
          const f = Number(
            (e.target as Element).closest<HTMLElement>("[data-frame]")?.dataset
              .frame ?? pos(e.clientX),
          );
          const hit = l?.keys.find((k) => k.frame === f);
          if (l) select(l.id);
          context(e, {
            ...(l && row
              ? {
                  "Trim start here":
                    f > l.keys[0].frame &&
                    f < (l.outFrame ?? Infinity) &&
                    !l.math &&
                    !l.redraw
                      ? () =>
                          apply(
                            layers.map((v) =>
                              v === l
                                ? {
                                    ...l,
                                    intro: undefined,
                                    keys: [
                                      sample(l.keys, f),
                                      ...l.keys.filter((k) => k.frame > f),
                                    ],
                                  }
                                : v,
                            ),
                          )
                      : false,
                  "Trim end here":
                    f > l.keys[0].frame
                      ? () =>
                          apply(
                            layers.map((v) =>
                              v === l ? { ...l, outFrame: f } : v,
                            ),
                          )
                      : false,
                  "Extend to scene end":
                    l.outFrame !== undefined
                      ? () =>
                          apply(
                            layers.map((v) =>
                              v === l ? { ...l, outFrame: undefined } : v,
                            ),
                          )
                      : false,
                  "Delete layer": () => {
                    mark(new Set());
                    deleteLayer(l.id);
                  },
                }
              : {}),
            ["Go to frame " + f]: () => jump(f),
            [hit ? "Delete key" : "Add key"]:
              l && (!hit || l.keys.length > 1)
                ? () => {
                    apply(
                      layers.map((v) =>
                        v === l
                          ? {
                              ...l,
                              keys: hit
                                ? l.keys.filter((k) => k !== hit)
                                : insert(l.keys, sample(l.keys, f)),
                            }
                          : v,
                      ),
                    );
                    jump(f);
                  }
                : false,
            "Copy keys": hit
              ? () => store([{ id: l!.id, key: hit }])
              : selected.length
                ? () => store(selected)
                : false,
            "Paste keys here": copy.length
              ? () =>
                  move(
                    copy,
                    f - Math.min(...copy.map((c) => c.key.frame)),
                    true,
                  )
              : false,
            "Extend by 1 second":
              end < 36000 ? () => resizeEnd(end + fps) : false,
            "Extend by 5 seconds":
              end < 36000 ? () => resizeEnd(end + 5 * fps) : false,
            "Set end here": () => resizeEnd(f),
            "Fit timeline": () => zoomTo(1),
          });
        }}
        ref={windowRef}
        onPointerDownCapture={(e) => {
          if (e.button === 2) {
            e.stopPropagation();
            return;
          }
          if (e.button !== 1) return;
          e.preventDefault();
          e.stopPropagation();
          const el = e.currentTarget,
            start = el.scrollLeft,
            top = el.scrollTop,
            origin = e.clientX - ruler.current!.getBoundingClientRect().left;
          let expanded = false;
          el.style.cursor = "grabbing";
          drag(
            e,
            (x, y) => {
              if (zoom === 1 && !expanded && Math.abs(x - e.clientX) > 4) {
                expanded = true;
                scale(2);
              }
              el.scrollTop = top + e.clientY - y;
              const left = start + (expanded ? origin : 0) + e.clientX - x;
              if (expanded && el.scrollWidth === el.clientWidth)
                requestAnimationFrame(() => {
                  el.scrollLeft = left;
                });
              else el.scrollLeft = left;
            },
            () => {
              el.style.cursor = "";
            },
          );
        }}
      >
        <div
          className="tracks"
          style={
            {
              width: zoom * 100 + "%",
              "--time": pct(frame),
              "--grid": pct(step),
            } as React.CSSProperties
          }
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          }}
          onDrop={(e) => {
            e.preventDefault();
            const row = (e.target as Element).closest<HTMLElement>(
              "[data-track]",
            );
            dropMath(
              e.dataTransfer,
              pos(e.clientX),
              layers.find((l) => l.id === row?.dataset.track),
            );
          }}
          ref={panel}
        >
          <div>
            <span>
              Timeline{" "}
              <small>
                {layers.length} {layers.length === 1 ? "layer" : "layers"}
              </small>
            </span>
            <div
              className="ruler"
              ref={ruler}
              onPointerDown={(e) => {
                mark(new Set());
                jump(pos(e.clientX));
                let raf = 0,
                  pointer = e.clientX;
                const viewport = win.current!,
                  line = ruler.current!;
                const scrub = () => {
                  raf = 0;
                  const bounds = viewport.getBoundingClientRect();
                  const left = bounds.left + line.offsetLeft,
                    right = bounds.right - 25;
                  const speed = clamp(
                    pointer - clamp(pointer, left, right),
                    -36,
                    36,
                  );
                  const previous = viewport.scrollLeft;
                  if (speed) viewport.scrollLeft += speed;
                  jump(pos(clamp(pointer, left, right)));
                  if (viewport.scrollLeft !== previous)
                    raf = requestAnimationFrame(scrub);
                };
                drag(
                  e,
                  (x) => {
                    pointer = x;
                    if (!raf) raf = requestAnimationFrame(scrub);
                  },
                  (ok) => {
                    cancelAnimationFrame(raf);
                    const bounds = viewport.getBoundingClientRect();
                    jump(
                      ok
                        ? pos(
                            clamp(
                              pointer,
                              bounds.left + line.offsetLeft,
                              bounds.right - 25,
                            ),
                          )
                        : frame,
                    );
                  },
                );
              }}
            >
              {Array.from({ length: Math.floor(end / step) + 1 }, (_, i) => (
                <small key={i} style={{ left: pct(i * step) }}>
                  {Math.floor((i * step) / fps)}:
                  {String((i * step) % fps).padStart(2, "0")}
                </small>
              ))}
              <input
                aria-label="Playhead"
                type="range"
                min={0}
                max={end}
                value={frame}
                onChange={(e) => jump(+e.target.value)}
              />
              <i />
            </div>
          </div>
          {order.map((l) => (
            <Fragment key={l.id}>
              <div
                data-track={l.id}
                key={l.id}
                className={active === l.id ? "chosen" : ""}
              >
                <button
                  onClick={() => {
                    select(l.id);
                    mark(new Set());
                  }}
                >
                  <b style={{ background: l.color }} />
                  <span style={{ paddingLeft: (l.groups?.length ?? 0) * 10 }}>
                    {l.groups?.length ? l.groups.join(" / ") + " / " : ""}
                    {l.name}
                  </span>
                </button>
                <div className="track" onPointerDown={(e) => marquee(e, l)}>
                  <div
                    className="spanbar"
                    style={{
                      left: pct(l.keys[0].frame),
                      right: pct(Math.max(0, end - (l.outFrame ?? end))),
                      background: l.color,
                    }}
                  />
                  {l.keys.map((k) => {
                    const chosen = picked.has(token(l.id, k.frame));
                    return (
                      <button
                        key={k.frame}
                        data-frame={k.frame}
                        data-math={k.math ? "true" : undefined}
                        aria-pressed={chosen}
                        title={l.name + " at frame " + k.frame}
                        style={{
                          left: pct(k.frame + (chosen ? delta : 0)),
                          background: chosen ? "#fff" : l.color,
                        }}
                        onPointerDown={(e) => begin(e, l, k)}
                        onClick={(e) => {
                          if (e.detail === 0) {
                            jump(k.frame);
                            select(l.id);
                            mark(new Set([token(l.id, k.frame)]));
                          }
                        }}
                      />
                    );
                  })}
                  <i />
                </div>
              </div>
              {active === l.id &&
                l.kind === "Graph" &&
                Object.entries(tween(l, frame).m.params ?? {}).map(
                  ([name, value], index) => (
                    <div key={name} data-track={l.id} className="parameterRow">
                      <button
                        title="Jump to the next shared graph key"
                        onClick={() =>
                          jump(
                            stops(l).find((k) => k.frame > frame)?.frame ??
                              l.keys[0].frame,
                          )
                        }
                      >
                        <b
                          style={{
                            background: ["#16a34a", "#2563eb", "#9333ea"][
                              index % 3
                            ],
                          }}
                        />
                        {name} · {value.toFixed(2)}
                      </button>
                      <div
                        className="track parameterTrack"
                        onPointerDown={(e) => jump(pos(e.clientX))}
                      >
                        <div
                          className="spanbar"
                          style={{
                            left: pct(l.keys[0].frame),
                            right: pct(end - stops(l).at(-1)!.frame),
                            background: "#b794da",
                          }}
                        />
                        {stops(l).map((k) => (
                          <button
                            key={k.frame}
                            data-frame={k.frame}
                            title={
                              name +
                              " = " +
                              (k.math.params?.[name] ?? "—") +
                              " · shared graph key"
                            }
                            style={{ left: pct(k.frame), background: "white" }}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              jump(k.frame);
                            }}
                            onClick={() => jump(k.frame)}
                          />
                        ))}
                        <i />
                      </div>
                    </div>
                  ),
                )}
            </Fragment>
          ))}
          {box && (
            <section
              className="marquee"
              style={{
                left: box[0],
                top: box[1],
                width: box[2],
                height: box[3],
              }}
            />
          )}
        </div>
      </div>
    </>
  );
}
