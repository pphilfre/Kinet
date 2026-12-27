import {
  type PluginStudio,
  PluginInspector,
  PluginObject,
  Connections,
} from "./pluginStudio";
import { CurveView } from "./CurveView";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { RedrawSprite } from "./RedrawSprite";
import { previewFrame, redrawBounds } from "./redraw";
import type { Parameter } from "./translation";
import {
  Group,
  Ungroup,
  ChevronRight,
  ChevronDown as Fold,
  Folder,
} from "lucide-react";
import { Fragment } from "react";
import { transformGroup } from "./groups";
import { context } from "./context";
import { Action, Field } from "./Controls";
import {
  Hand,
  Maximize2,
  Minus as ZoomOut,
  Plus as ZoomIn,
  Grid2X2,
  Magnet,
  AlignCenterHorizontal,
  AlignCenterVertical,
  StepBack,
  StepForward,
  GripHorizontal,
  DiamondPlus,
  Layers3,
  Upload,
  Focus,
} from "lucide-react";
import { ask, notice } from "./dialog";
import { StepList } from "./StepList";
import { CodeDock, literal } from "./CodeDock";
import { tween, mathKey, changeMath, parseDrop } from "./mathTimeline";
import { MathSprite, MathFields } from "./MathArtwork";
import { MathHandles } from "./MathHandles";
import { PartsPanel, adjust } from "./EquationParts";
import { hasParts, parts, simplify } from "./parts";
import { Code2, MousePointer2, Component } from "lucide-react";
import { Sigma, ChartSpline, Axis3D, MoveUpRight } from "lucide-react";
import { maths } from "./maths";
import { Keys } from "./Keys";
import {
  RectangleHorizontal,
  CircleDashed,
  ChartPie,
  ArrowLeftRight,
  Spline,
  Octagon,
  SquareRoundCorner,
  UnfoldHorizontal,
  Diamond as Gem,
  Hexagon,
  Pentagon,
  Star,
  ArrowRight,
  Minus,
  Plus,
  TriangleRight,
  Shapes,
} from "lucide-react";
import { shapes } from "./motion";
import { useState, useEffect, useRef, type PointerEvent } from "react";
import {
  Circle,
  Square,
  Triangle,
  Type,
  Eye,
  EyeOff,
  Copy,
  Trash2,
  ChevronUp,
  ChevronDown,
  Play,
  Pause,
  Repeat,
  Undo2,
  Redo2,
  Diamond,
  SkipBack,
  SkipForward,
} from "lucide-react";
import {
  type Board,
  type Layer,
  type Pose,
  type Key,
  kinds,
  curves,
  limits,
  sample,
  retime,
  insert,
  clamp,
  layer,
  fps,
} from "./motion";
import "./motion.css";
const icons = {
  Equation: Sigma,
  Graph: ChartSpline,
  Axes: Axis3D,
  Vector: MoveUpRight,
  Circle,
  Box: Square,
  Triangle,
  Text: Type,
  Rectangle: RectangleHorizontal,
  Ellipse: Circle,
  Star,
  Diamond: Gem,
  Pentagon,
  Hexagon,
  Arrow: ArrowRight,
  Line: Minus,
  Cross: Plus,
  "Right triangle": TriangleRight,
  Arc: CircleDashed,
  Sector: ChartPie,
  "Rounded rectangle": SquareRoundCorner,
  "Double arrow": ArrowLeftRight,
  "Dashed line": UnfoldHorizontal,
  Polygon: Octagon,
  "Cubic Bézier": Spline,
};
export function transform(p: Key) {
  return (
    "translate(" +
    p.x +
    " " +
    p.y +
    ") rotate(" +
    p.angle +
    ") scale(" +
    p.size +
    ")"
  );
}
function visibility(l: Layer, p: Key) {
  const [start, end] = l.keys;
  if (
    p.frame < start.frame ||
    (l.outFrame !== undefined && p.frame >= l.outFrame)
  )
    return 0;
  const fade =
    l.intro && end
      ? Math.min(1, (p.frame - start.frame) / (end.frame - start.frame))
      : 1;
  return (fade * p.opacity) / 100;
}
export function Artwork({ l, p }: { l: Layer; p: Key }) {
  if (l.redraw) return <RedrawSprite layer={l} frame={p.frame} />;
  if (l.contours)
    return (
      <g
        stroke={l.color}
        strokeWidth={(l.strokeWidth ?? 2.4) / p.size}
        strokeLinejoin="round"
        fill={l.closed ? l.color : "none"}
        fillOpacity={l.fillAlpha ?? 0}
      >
        {l.contours.map((row, i) => (
          <path
            key={i}
            stroke={l.contourColors?.[i]}
            d={"M" + row.join("L") + (l.closed ? "Z" : "")}
          />
        ))}
      </g>
    );
  if (l.kind === "Line" && l.strokeWidth !== undefined)
    return (
      <>
        <line
          x1={-0.5}
          x2={0.5}
          stroke="transparent"
          strokeWidth={12 / p.size}
        />
        <line
          x1={-0.5}
          x2={0.5}
          stroke={l.color}
          strokeWidth={l.strokeWidth / p.size}
        />
      </>
    );
  if (l.math) return <MathSprite layer={l} frame={p.frame} />;
  const s = 1;
  if (l.kind === "Ellipse") return <ellipse rx=".5" ry=".2875" />;
  if (shapes[l.kind])
    return (
      <polygon points={shapes[l.kind]!.map((v) => v.join(",")).join(" ")} />
    );
  if (l.kind === "Circle") return <circle r={s / 2} />;
  if (l.kind === "Box")
    return <rect x={-s / 2} y={-s / 2} width={s} height={s} />;
  if (l.kind === "Triangle")
    return (
      <polygon
        points={`0,${-s * 0.433} ${s / 2},${s * 0.433} ${-s / 2},${s * 0.433}`}
      />
    );
  return (
    <text
      textAnchor="middle"
      dominantBaseline="central"
      fontFamily={l.bold === undefined ? "Arial" : "Times New Roman"}
      fontWeight={l.bold ? 700 : 400}
      fontSize={s / Math.max(0.6, l.name.length * 0.55)}
      textLength={s}
      lengthAdjust="spacingAndGlyphs"
    >
      {l.name}
    </text>
  );
}
import { Clapperboard, Images, Library, Puzzle, Settings2 } from "lucide-react";
import { solve } from "./solve";
import { Plugins } from "./Plugins";
export function Motion({
  plugin,
  targetKey,
  clearTarget,
  film,
  loading,
  autoPlay,
  played,
  clearFilm,
  downloadFilm,
  nativePlay,
  sync,
  editSource,
  bindings,
  parameters,
  changeParameter,
  revision,
  sceneList,
  animate,
  mode,
  board,
  visible,
  source,
  positions,
  session,
  save,
}: {
  plugin?: PluginStudio;
  targetKey?: { id: string; frame: number };
  clearTarget: () => void;
  board: Board;
  sceneList: React.ReactNode;
  film?: string;
  loading: boolean;
  autoPlay: boolean;
  played: () => void;
  clearFilm: () => void;
  downloadFilm: () => void;
  nativePlay: () => void;
  sync: string;
  editSource: (source: string) => void;
  bindings?: import("./translation").SceneMap["plan"]["bindings"];
  parameters?: Parameter[];
  changeParameter: (p: Parameter, v: string) => void;
  revision: number;
  animate: boolean;
  mode: (value: boolean) => void;
  visible: boolean;
  source: string;
  positions: Map<string, number>;
  session: string;
  save: (b: Board) => boolean;
}) {
  const program = board.layers.find((l) => l.redraw)?.redraw;
  const poseMode = animate && !program;
  const [id, select] = useState(
      board.layers.findLast((l) => l.keys[0].frame === 0)?.id ??
        board.layers.at(-1)?.id,
    ),
    [frame, seek] = useState(() =>
      Math.min(
        board.end,
        positions.get(session) ?? (program ? previewFrame(program) : 0),
      ),
    ),
    [playing, play] = useState(false),
    [loop, repeat] = useState(localStorage["Loop playback"] !== "off");
  const [preview, show] = useState<Layer | null>(null);
  const [compare, setCompare] = useState(false);
  const [graphView, setGraphView] = useState(false);
  const [plugins, setPlugins] = useState(false);
  const [collapsedPanel, setFold] = useState("");
  const [library, tab] = useState("Layers"),
    [hand, tool] = useState(false),
    [snapping, magnet] = useState(localStorage["Snap to centre"] !== "off"),
    [grid, dots] = useState(localStorage["Canvas grid"] !== "off"),
    [zoom, scale] = useState(1),
    [pan, scroll] = useState({ x: 0, y: 0 }),
    [trackSize, resizeTimeline] = useState(0);
  const surface = useRef<HTMLDivElement>(null);
  const [more, menu] = useState(false);
  const [dock, setDock] = useState(false);
  useEffect(() => {
    if (!visible) setDock(false);
  }, [visible]);
  const [editId, editParts] = useState("");
  const [picked, pick] = useState<number[]>([]);
  const clock = useRef(frame);
  useEffect(() => {
    clock.current = frame;
    return () => {
      positions.set(session, clock.current);
    };
  }, [frame, positions, session]);
  const root = useRef<HTMLDivElement>(null);
  const past = useRef<Board[]>([]),
    future = useRef<Board[]>([]);
  useEffect(() => {
    past.current = [];
    future.current = [];
    play(false);
    show(null);
  }, [revision, session]);
  const svg = useRef<SVGSVGElement>(null);
  const dragSelection = useRef<string[] | null>(null);
  const [selection, choose] = useState<string[]>([]);
  const [group, focusGroup] = useState("");
  const [folded, fold] = useState<string[]>([]);
  const selected = selection.includes(id || "") ? selection : [id || ""];
  useEffect(() => {
    seek((f) => Math.min(f, board.end));
    if (!board.layers.some((l) => l.id === id)) select(board.layers.at(-1)?.id);
  }, [board]);
  const members = board.layers.filter((l) => selected.includes(l.id));
  function chosen(l: Layer, multi = false, solo = false) {
    const g = solo ? undefined : l.groups?.[0];
    const ids = g
      ? board.layers.filter((a) => a.groups?.includes(g)).map((a) => a.id)
      : [l.id];
    const list = multi
      ? selected.includes(l.id)
        ? selected.filter((i) => !ids.includes(i))
        : [...new Set([...selected, ...ids])]
      : ids;
    choose(list);
    select(list.includes(l.id) ? l.id : list.at(-1));
    focusGroup((!multi && g) || "");
  }
  function makeGroup() {
    if (members.length < 2) return;
    if (
      members.some((m) =>
        m.groups?.some((g) =>
          board.layers.some(
            (a) => a.groups?.includes(g) && !selected.includes(a.id),
          ),
        ),
      )
    )
      return notice("Select the parent group or ungroup it first.");
    const names = board.layers.flatMap((l) => l.groups || []);
    let n = 1;
    while (names.includes("Group " + n)) n++;
    const name = "Group " + n;
    const grouped = members.map((l) => ({
      ...l,
      groups: [name, ...(l.groups || [])],
    }));
    const rest = board.layers.filter((l) => !selected.includes(l.id));
    rest.splice(board.layers.indexOf(members[0]), 0, ...grouped);
    if (commit({ ...board, layers: rest })) focusGroup(name);
  }
  function ungroup() {
    const g = group || active?.groups?.[0];
    if (
      g &&
      commit({
        ...board,
        layers: board.layers.map((l) => ({
          ...l,
          groups: l.groups?.filter((v) => v !== g),
        })),
      })
    ) {
      choose([]);
      focusGroup("");
    }
  }
  function changed(l: Layer) {
    const ids = dragSelection.current || selected;
    return board.layers.map((a) =>
      a.id === l.id
        ? l
        : ids.includes(l.id) && ids.includes(a.id)
          ? transformGroup(
              a,
              board.layers.find((v) => v.id === l.id)!,
              l,
              frame,
              poseMode,
            )
          : a,
    );
  }
  const layers = preview ? changed(preview) : board.layers;
  useEffect(() => {
    const update = (e: Event) => {
      switch ((e as CustomEvent).detail) {
        case "Canvas grid":
          dots(localStorage["Canvas grid"] !== "off");
          break;
        case "Snap to centre":
          magnet(localStorage["Snap to centre"] !== "off");
          break;
        case "Loop playback":
          repeat(localStorage["Loop playback"] !== "off");
      }
    };
    window.addEventListener("preferences", update);
    return () => window.removeEventListener("preferences", update);
  }, []);
  useEffect(() => {
    const stage = surface.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const z = clamp(zoom * Math.exp(-e.deltaY * 0.0015), 0.25, 6);
      const bounds = svg.current!.getBoundingClientRect();
      const factor = z / zoom - 1;
      scroll({
        x: pan.x - (e.clientX - bounds.left - bounds.width / 2) * factor,
        y: pan.y - (e.clientY - bounds.top - bounds.height / 2) * factor,
      });
      scale(z);
    }
    stage.addEventListener("wheel", wheel, { passive: false });
    return () => stage.removeEventListener("wheel", wheel);
  }, [zoom, pan]);

  const active = layers.find((l) => l.id === id),
    pose = active && sample(active.keys, frame);
  useEffect(() => {
    if (active?.kind !== "Graph") setGraphView(false);
  }, [active?.kind]);
  const keyed = active?.keys.some((k) => k.frame === frame);
  const partMode =
    active?.kind === "Equation" && editId === active.id && hasParts(active);
  const currentTex = partMode ? tween(active!, frame).m.formula : "";
  const simpler = currentTex ? simplify(currentTex) : undefined;
  useEffect(() => pick([]), [id, currentTex]);
  useEffect(() => {
    root.current
      ?.querySelectorAll<HTMLElement>(".symbolRow:first-child [data-part]")
      .forEach((el) => {
        el.classList.toggle(
          "pickedSymbol",
          !!el.closest(".partEditing") &&
            picked.includes(Number(el.dataset.part)),
        );
      });
  }, [picked, id, currentTex, partMode, playing]);
  function enableParts() {
    if (!active) return;
    try {
      for (const m of [
        active.math!,
        ...active.keys.flatMap((k) => (k.math ? [k.math] : [])),
      ])
        parts(m.formula!);
      if (!hasParts(active))
        replace({ ...active, math: { ...active.math, parts: {} } });
      editParts(active.id);
    } catch {
      notice(
        "This expression cannot be separated. Try grouping the scripts with braces.",
      );
    }
  }
  const order = layers.indexOf(active!);
  const bounds =
    active?.redraw && !playing ? redrawBounds(active.redraw, frame) : null;
  const basis = active?.redraw?.basis;
  const factor = pose && basis ? pose.size / basis.size : 1;
  const boxSize = bounds ? bounds.size * factor : (pose?.size ?? 0);
  const boxOffset =
    bounds && basis
      ? " translate(" +
        (bounds.x - basis.x) * factor +
        " " +
        (bounds.y - basis.y) * factor +
        ")"
      : "";
  const ratio = bounds
    ? bounds.height / bounds.size
    : (active?.aspect ??
      (active?.kind === "Graph" || active?.kind === "Axes" ? 0.5625 : 1));
  const { end } = board;
  const artWidth =
    board.aspect === "9:16" ? 405 : board.aspect === "1:1" ? 720 : 1280;
  const artStyle = {
    aspectRatio: artWidth + "/720",
    width: "min(100cqw, " + artWidth / 7.2 + "cqh)",
  };
  function commit(next: Board) {
    play(false);
    positions.set(session, frame);
    if (save(next)) {
      past.current = [...past.current.slice(-59), board];
      future.current = [];
      seek(Math.min(frame, next.end));
      return true;
    }
    return false;
  }
  function history(redo = false) {
    const [from, to] = redo ? [future, past] : [past, future];
    const next = from.current.at(-1);
    if (next && save(next)) {
      play(false);
      from.current.pop();
      to.current.push(board);
      seek(Math.min(frame, next.end));
      if (!next.layers.some((l) => l.id === id)) select(next.layers.at(-1)?.id);
    }
  }
  function replace(l: Layer) {
    commit({
      ...board,
      layers: changed(l),
    });
  }
  function add(l: Layer) {
    const start = playing ? clock.current : frame;
    if (
      (l.kind === "Text" || l.kind === "Equation") &&
      !l.intro &&
      l.keys.length === 1 &&
      l.nativeText
    ) {
      l.intro = "Write";
      l.keys.push({ ...l.keys[0], frame: l.keys[0].frame + 60 });
    }
    const shift = start - l.keys[0].frame;
    l.keys = l.keys
      .map((k) => ({ ...k, frame: k.frame + shift }))
      .filter((k) => k.frame <= 36000);
    if (!l.keys.length) return;
    if (
      !commit({
        ...board,
        end: Math.max(end, l.keys.at(-1)!.frame, Math.min(36000, start + 1)),
        layers: [...board.layers, l],
      })
    )
      return;
    menu(false);
    seek(start);
    choose([]);
    focusGroup("");
    select(l.id);
  }
  function remove() {
    commit({
      ...board,
      layers: board.layers.filter((l) => !selected.includes(l.id)),
    });
    choose([]);
    focusGroup("");
    select(layers.find((l) => !selected.includes(l.id))?.id);
  }
  function change(l: Layer, patch: Partial<Pose>): Layer {
    const p = sample(l.keys, frame);
    const keys = poseMode
      ? insert(l.keys, { ...p, ...patch })
      : l.keys.map((k) => {
          const next = { ...k };
          for (const prop of Object.keys(patch) as (keyof Pose)[])
            next[prop] = clamp(
              k[prop] + patch[prop]! - p[prop],
              limits[prop][0],
              limits[prop][1],
            );
          return next;
        });
    return { ...l, keys };
  }
  function toggleKey() {
    if (program) return;
    if (!active || !pose) return;
    if (!keyed) {
      try {
        replace(
          active.math
            ? mathKey(active, frame, tween(active, frame).m)
            : { ...active, keys: insert(active.keys, pose) },
        );
      } catch (e) {
        notice((e as Error).message);
      }
    } else if (active.keys.length > 1)
      replace({
        ...active,
        keys: active.keys.filter((k) => k.frame !== frame),
      });
  }
  function move(i: number) {
    const next = [...layers];
    next.splice(i, 0, ...next.splice(order, 1));
    commit({ ...board, layers: next });
  }
  function jump(f: number) {
    play(false);
    seek(clamp(f, 0, end));
  }
  useEffect(() => {
    if (visible && targetKey) {
      choose([]);
      focusGroup("");
      select(targetKey.id);
      jump(targetKey.frame);
      clearTarget();
    }
  }, [targetKey, visible]);
  const media = useRef<HTMLVideoElement>(null);
  const showFilm = !!film && !preview && !partMode;
  useEffect(() => {
    const v = media.current;
    if (!v) return;
    if (playing && showFilm && visible) {
      v.play().catch(() => play(false));
    } else {
      v.pause();
      if (v.readyState)
        v.currentTime = Math.min(
          frame / fps,
          Math.max(0, v.duration - 1 / fps),
        );
    }
  }, [playing, frame, film, showFilm, visible]);
  function toggle() {
    if (!film && !playing && !program) {
      if (visible && !loading) nativePlay();
      return;
    }
    if (!animate) {
      mode(true);
      return;
    }
    if (playing) {
      jump(clock.current);
      return;
    }
    if (frame === end) {
      seek(0);
      if (media.current) media.current.currentTime = 0;
    }
    play(true);
  }
  useEffect(() => {
    if (!visible || !animate) {
      if (playing) jump(clock.current);
      play(false);
      return;
    }
    if (!playing) return;
    const start = performance.now(),
      first = frame === end ? 0 : frame;
    const rows = Array.from(
      svg.current!.querySelectorAll<SVGGElement>("[data-layer]"),
    ).map((el) => ({ el, l: layers.find((l) => l.id === el.dataset.layer)! }));
    const tracks = root.current!.querySelector<HTMLElement>(".tracks")!;
    const readout = root.current!.querySelector("output")!;
    const input =
      root.current!.querySelector<HTMLInputElement>(".transport input")!;
    let raf = 0;
    function tick(now: number) {
      const raw =
        film && media.current
          ? media.current.currentTime * fps
          : first + (Math.max(0, now - start) * fps) / 1000;
      if (!film && raw >= end && !loop) {
        jump(end);
        return;
      }
      const t = film ? Math.min(end, raw) : raw % end;
      clock.current = Math.floor(t);
      for (const { el, l } of rows) {
        const p = sample(l.keys, t);
        el.setAttribute("transform", transform(p));
        if ((l.redraw && !film) || l.keys.some((k) => k.math))
          el.dispatchEvent(new CustomEvent("math-frame", { detail: t }));
        if (l.kind === "Graph")
          el.style.setProperty("--draw-offset", String(100 - (p.draw ?? 100)));
        el.setAttribute("opacity", String(visibility(l, p)));
      }
      tracks.style.setProperty("--playing-time", (t / end) * 100 + "%");
      input.value = String(clock.current);
      const viewport = tracks.parentElement!;
      if (tracks.clientWidth > viewport.clientWidth) {
        const gutter = tracks.querySelector<HTMLElement>(".ruler")!.offsetLeft;
        const x = gutter + ((tracks.clientWidth - gutter - 25) * t) / end;
        if (
          x > viewport.scrollLeft + viewport.clientWidth - 16 ||
          x < viewport.scrollLeft + gutter
        )
          viewport.scrollLeft = x - gutter - 20;
      }
      readout.textContent =
        (t / fps).toFixed(2) +
        " / " +
        (end / fps).toFixed(2) +
        " s · " +
        fps +
        " fps";
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      for (const { el } of rows)
        el.dispatchEvent(new CustomEvent("math-frame", { detail: null }));
      tracks.style.removeProperty("--playing-time");
    };
  }, [playing, loop, end, visible, animate, film]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        document.querySelector("dialog[open],.renderOverlay,.shade,.popup") ||
        (e.target as Element).closest?.(
          "input,select,textarea,[contenteditable]",
        ) ||
        preview
      )
        return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "g") {
        e.preventDefault();
        if (e.shiftKey) ungroup();
        else makeGroup();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z")
        history(e.shiftKey);
      else if (e.ctrlKey || e.metaKey || e.altKey) return;
      else if (e.code === "Space") toggle();
      else if (e.key === "ArrowLeft" || e.key === ",")
        jump((playing ? clock.current : frame) - 1);
      else if (e.key === "ArrowRight" || e.key === ".")
        jump((playing ? clock.current : frame) + 1);
      else if (e.key === "Escape" && partMode && picked.length) pick([]);
      else if (e.key === "Escape" && dock) setDock(false);
      else if (e.key === "Escape") select(undefined);
      else if (animate && active && e.key.toLowerCase() === "k") toggleKey();
      else if (partMode && picked.length && e.key === "Delete") {
        const button = root.current?.querySelector<HTMLButtonElement>(
          ".partReplace button",
        );
        if (button?.textContent === "Remove" && !button.disabled)
          button.click();
        else
          notice(
            "Select adjacent symbols and clear the replacement field first.",
          );
      } else if (active && e.key === "Delete") remove();
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function drag(e: PointerEvent<SVGElement>, l: Layer, handle = "move") {
    if (e.button !== 0) return;
    e.stopPropagation();
    play(false);
    if (!partMode && (e.shiftKey || e.ctrlKey)) {
      chosen(l, true);
      return;
    }
    if (!selected.includes(l.id) || (!selection.length && l.groups?.length)) {
      chosen(l);
      dragSelection.current = l.groups?.length
        ? board.layers
            .filter((a) => a.groups?.includes(l.groups![0]))
            .map((a) => a.id)
        : [l.id];
    } else {
      select(l.id);
      dragSelection.current = selected;
    }
    const matrix = svg.current!.getScreenCTM()!.inverse();
    const point = (event: { clientX: number; clientY: number }) =>
      new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
    const start = point(e),
      p = sample(l.keys, frame);
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    let latest: Layer | null = null;
    const atom =
      partMode && id === l.id
        ? (e.target as Element).closest<HTMLElement>("[data-part]")
        : null;
    const index = Number(atom?.dataset.part);
    const ids = atom
      ? e.shiftKey
        ? picked.includes(index)
          ? picked.filter((n) => n !== index)
          : [...picked, index]
        : picked.includes(index)
          ? picked
          : [index]
      : [];
    if (atom) pick(ids);
    target.onpointermove = (ev) => {
      const q = point(ev);
      if (atom) {
        if (!ids.length || Math.hypot(q.x - start.x, q.y - start.y) < 1) return;
        const rad = (-p.angle * Math.PI) / 180,
          dx = (q.x - start.x) / p.size,
          dy = (q.y - start.y) / p.size;
        latest = adjust(
          l,
          frame,
          ids,
          {
            x: dx * Math.cos(rad) - dy * Math.sin(rad),
            y: dx * Math.sin(rad) + dy * Math.cos(rad),
          },
          animate,
          true,
        );
        show(latest);
        return;
      }
      const delta =
        Math.atan2(q.y - p.y, q.x - p.x) -
        Math.atan2(start.y - p.y, start.x - p.x);
      latest = change(
        l,
        handle === "size"
          ? {
              size: clamp(
                Math.round(
                  l.redraw
                    ? (p.size * Math.hypot(q.x - p.x, q.y - p.y)) /
                        Math.max(1, Math.hypot(start.x - p.x, start.y - p.y))
                    : (Math.hypot(q.x - p.x, q.y - p.y) * 2) /
                        Math.hypot(1, ratio),
                ),
                2,
                2560,
              ),
            }
          : handle === "rotate"
            ? {
                angle: clamp(
                  Math.round(
                    p.angle +
                      (Math.atan2(Math.sin(delta), Math.cos(delta)) * 180) /
                        Math.PI,
                  ),
                  -3600,
                  3600,
                ),
              }
            : {
                x: snap(
                  clamp(Math.round(p.x + q.x - start.x), -1280, 2560),
                  640,
                ),
                y: snap(
                  clamp(Math.round(p.y + q.y - start.y), -720, 1440),
                  360,
                ),
              },
      );
      show(latest);
    };
    target.onlostpointercapture =
      target.onpointercancel =
      target.onpointerup =
        (ev) => {
          target.onpointermove =
            target.onpointercancel =
            target.onpointerup =
            target.onlostpointercapture =
              null;
          show(null);
          if (latest && ev.type === "pointerup") replace(latest);
          else if (atom && !e.shiftKey && ev.type === "pointerup")
            pick([index]);
          dragSelection.current = null;
        };
  }
  const latest = useRef(board);
  latest.current = board;
  async function dropMath(dt: DataTransfer, start: number, target?: Layer) {
    try {
      const file = dt.files[0];
      if (dt.files.length > 1) throw Error("Import one file at a time.");
      if (file && file.size > 64000)
        throw Error("Use a text or CSV file under 64 KB.");
      const text = file ? await file.text() : dt.getData("text/plain");
      if (latest.current !== board) throw Error("Project changed. Drop again.");
      const { kind, values } = parseDrop(
        text,
        file?.name ?? "",
        target
          ? {
              ...target,
              math: target.math ? tween(target, start).m : undefined,
            }
          : undefined,
      );
      const last = start + fps * (values.length - 1);
      if (last >= 36000) throw Error("Sequence exceeds ten minutes.");
      let l =
        target ??
        layer(
          kind,
          kind === "Graph"
            ? "#16a34a"
            : board.bg.toLowerCase() === "#ffffff"
              ? "#181818"
              : "#fffaff",
          640,
          360,
          kind === "Graph" ? 680 : 360,
        );
      if (!target)
        l = { ...l, math: values[0], keys: [{ ...l.keys[0], frame: start }] };
      for (let i = 0; i < values.length; i++)
        l = mathKey(l, start + i * fps, values[i]);
      if (
        !commit({
          ...board,
          end: Math.max(end, Math.min(36000, last + fps)),
          layers: target
            ? layers.map((a) => (a.id === target.id ? l : a))
            : [...layers, l],
        })
      )
        return;
      seek(start);
      select(l.id);
      mode(true);
      menu(false);
      notice(
        values.length +
          " maths step" +
          (values.length === 1 ? "" : "s") +
          " added",
      );
    } catch (e) {
      notice((e as Error).message);
    }
  }
  function snap(n: number, center: number) {
    if (!snapping) return n;
    const axis = center === 640 ? "x" : "y";
    const anchors = [
      center,
      ...board.layers
        .filter(
          (l) =>
            !l.hidden &&
            !selected.includes(l.id) &&
            l.id !== id &&
            frame >= l.keys[0].frame &&
            frame < (l.outFrame ?? Infinity),
        )
        .map((l) => sample(l.keys, frame)[axis]),
    ];
    const nearest = anchors.reduce((best, a) =>
      Math.abs(n - a) < Math.abs(n - best) ? a : best,
    );
    return Math.abs(n - nearest) < 6 / zoom ? nearest : n;
  }
  function fit() {
    scale(1);
    scroll({ x: 0, y: 0 });
  }
  function create(kind: Layer["kind"], x = 640, y = 360) {
    const color =
      (
        {
          Circle: "#70e4d1",
          Box: "#aa97ff",
          Triangle: "#ffac76",
          Text: "#fffaff",
          Equation: "#fffaff",
          Graph: "#6ce2db",
          Axes: "#aec4df",
          Vector: "#ffd967",
          Star: "#ffd967",
        } as Partial<Record<Layer["kind"], string>>
      )[kind] ?? "#78b6ff";
    const fresh = layer(
      kind,
      color,
      x,
      y,
      kind === "Graph" || kind === "Axes"
        ? 720
        : kind === "Vector" || kind === "Equation"
          ? 360
          : 180,
    );
    if (kind === "Text" || kind === "Equation") {
      fresh.intro = "Write";
      fresh.keys.push({ ...fresh.keys[0], frame: 60 });
    }
    add(fresh);
    tool(false);
    tab("Layers");
  }
  function palette(items: readonly Layer["kind"][]) {
    return items.map((kind) => {
      const Icon = icons[kind];
      return (
        <div
          key={kind}
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData("application/x-kinet-kind", kind);
            e.dataTransfer.effectAllowed = "copy";
          }}
        >
          <Action
            name={kind}
            title={"Add " + kind}
            icon={<Icon />}
            onClick={() => create(kind)}
          />
        </div>
      );
    });
  }
  const clipboard = useRef<Layer | null>(null);
  function duplicate(l: Layer) {
    if (selected.includes(l.id) && members.length > 1) {
      const used = new Set(layers.flatMap((a) => a.groups || []));
      const names = new Map<string, string>();
      const cloned = members.map((a) => ({
        ...a,
        id: crypto.randomUUID(),
        groups: a.groups?.map((g) => {
          if (!names.has(g)) {
            let v = g + " copy";
            while (used.has(v)) v += " copy";
            names.set(g, v);
            used.add(v);
          }
          return names.get(g)!;
        }),
        keys: a.keys.map((k) => ({ ...k, x: Math.min(2560, k.x + 40) })),
      }));
      if (commit({ ...board, layers: [...board.layers, ...cloned] })) {
        choose(cloned.map((a) => a.id));
        select(cloned[0].id);
        focusGroup(cloned[0].groups?.[0] || "");
      }
      return;
    }
    add({
      ...l,
      id: crypto.randomUUID(),
      keys: l.keys.map((k) => ({ ...k, x: Math.min(2560, k.x + 40) })),
    });
  }
  function resizeEnd(n: number) {
    const earliest = Math.max(1, ...layers.map((l) => l.keys.at(-1)!.frame));
    if (n < earliest)
      notice(
        "The last key is at frame " +
          earliest +
          ". Use Frames in the inspector to scale all keys.",
      );
    commit({ ...board, end: clamp(Math.round(n), earliest, 36000) });
  }
  function layerMenu(e: React.MouseEvent) {
    const target = e.target as Element;
    if (e.defaultPrevented) return;
    const key = target.closest<HTMLElement>("[data-layer]")?.dataset.layer;
    const l = key
      ? layers.find((v) => v.id === key)
      : target.closest(".inspector")
        ? active
        : undefined;
    if (l) select(l.id);
    function sort(front: boolean) {
      const rest = layers.filter((v) => v !== l);
      commit({ ...board, layers: front ? [...rest, l!] : [l!, ...rest] });
    }
    const paste = clipboard.current;
    context(e, {
      ...(l
        ? {
            "Copy layer": () => {
              clipboard.current = l;
            },
            "Duplicate layer": () => duplicate(l),
          }
        : {}),
      "Paste layer": paste ? () => duplicate(paste) : false,
      ...(l
        ? {
            "Bring to front": () => sort(true),
            "Send to back": () => sort(false),
            [l.hidden ? "Show layer" : "Hide layer"]: () =>
              replace({ ...l, hidden: !l.hidden }),
            "Delete layer": () => {
              commit({ ...board, layers: layers.filter((v) => v !== l) });
              select(undefined);
            },
          }
        : {
            "Add equation": () => create("Equation"),
            "Add graph": () => create("Graph"),
            "Browse assets": () => tab("Assets"),
            "Fit artboard": fit,
          }),
      ...(target.closest(".inspector")
        ? { "Reset background": () => commit({ ...board, bg: "#000000" }) }
        : {}),
      [dock ? "Close code" : "Show code"]: () => setDock(!dock),
    });
  }
  const sorted = layers.slice().reverse();
  function groupedOrder(rows: Layer[], depth = 0): Layer[] {
    const result: Layer[] = [];
    const handled = new Set<string>();
    for (const row of rows) {
      const g = row.groups?.[depth];
      if (!g) result.push(row);
      else if (!handled.has(g)) {
        handled.add(g);
        result.push(
          ...groupedOrder(
            rows.filter((l) => l.groups?.[depth] === g),
            depth + 1,
          ),
        );
      }
    }
    return result;
  }
  const treeOrder = groupedOrder(sorted);
  return (
    <div
      className={
        "motion " +
        (animate ? "animating" : "designing") +
        (dock ? " withCode" : "") +
        " fold" +
        collapsedPanel
      }
      style={
        {
          "--track-height": trackSize
            ? trackSize + "px"
            : "clamp(185px,29vh,340px)",
        } as React.CSSProperties
      }
      ref={root}
      onDragOver={(e) => {
        if (
          e.dataTransfer.types.some((t) => t === "Files" || t === "text/plain")
        )
          e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.defaultPrevented) return;
        e.preventDefault();
        if (e.dataTransfer.files.length || e.dataTransfer.getData("text/plain"))
          dropMath(e.dataTransfer, frame);
      }}
      onContextMenu={layerMenu}
      onPointerDown={(e) => {
        if (!(e.target as Element).closest(".moreShapes")) menu(false);
      }}
    >
      <div className="tools">
        <div className="toolGroup">
          <Action
            name="Undo"
            compact
            icon={<Undo2 />}
            disabled={!past.current.length}
            onClick={() => history()}
          />
          <Action
            name="Redo"
            compact
            icon={<Redo2 />}
            disabled={!future.current.length}
            onClick={() => history(true)}
          />
        </div>
        <div className="toolGroup">
          <Action
            compact
            name="Select"
            active={!hand && !partMode}
            icon={<MousePointer2 />}
            onClick={() => {
              tool(false);
              editParts("");
            }}
          />
          <Action
            compact
            name="Hand"
            active={hand}
            icon={<Hand />}
            onClick={() => tool(true)}
          />
          {active?.kind === "Equation" && (
            <Action
              name="Parts"
              active={partMode && !hand}
              icon={<Component />}
              onClick={() => {
                tool(false);
                enableParts();
              }}
            />
          )}
        </div>
        <div className="toolGroup">
          {kinds.slice(0, 4).map((kind) => {
            const Icon = icons[kind];
            return (
              <Action
                key={kind}
                compact
                name={"Add " + kind}
                icon={<Icon />}
                onClick={() => create(kind)}
              />
            );
          })}
          {maths.slice(0, 2).map((kind) => {
            const Icon = icons[kind];
            return (
              <Action
                key={kind}
                name={kind === "Equation" ? "LaTeX" : "Graph"}
                icon={<Icon />}
                onClick={() => create(kind)}
              />
            );
          })}
          <div className="moreShapes">
            <Action
              name="Insert"
              title="More shapes"
              active={more}
              icon={<Shapes />}
              onClick={() => menu(!more)}
            />
            {more && (
              <div className="shapeMenu">
                <strong>Mathematics</strong>
                {palette(maths)}
                <strong>Geometry</strong>
                {palette(kinds.slice(4, -maths.length))}
              </div>
            )}
          </div>
        </div>
        <div className="toolGroup">
          <Action
            name="Snap to centre"
            compact
            active={snapping}
            icon={<Magnet />}
            onClick={() => magnet(!snapping)}
          />
          <Action
            name="Canvas grid"
            compact
            active={grid}
            icon={<Grid2X2 />}
            onClick={() => dots(!grid)}
          />
          <Action
            name="Source"
            title="Edit Python alongside the canvas"
            active={dock}
            icon={<Code2 />}
            onClick={() => setDock(!dock)}
          />
        </div>
      </div>
      {dock && (
        <CodeDock
          board={board}
          bindings={bindings}
          seek={(id, f) => {
            choose([]);
            select(id);
            jump(f);
          }}
          close={() => setDock(false)}
          sync={sync}
          editSource={editSource}
          source={source}
          active={active}
          frame={frame}
          animate={animate}
          save={replace}
          add={add}
        />
      )}
      <aside className="railNav">
        {(
          [
            ["Scene", Clapperboard],
            ["Assets", Images],
            ["Library", Library],
            ["Plugins", Puzzle],
            ["Settings", Settings2],
          ] as const
        ).map(([name, Icon]) => (
          <button
            key={name}
            aria-pressed={
              !collapsedPanel &&
              (name === "Scene" ? library === "Layers" : library === name)
            }
            onClick={() => {
              if (name === "Settings")
                return document
                  .querySelector<HTMLDialogElement>(".preferences")
                  ?.showModal();
              if (name === "Plugins") return setPlugins(true);
              const next = name === "Scene" ? "Layers" : name;
              setFold(next === library && !collapsedPanel ? "left" : "");
              tab(next);
            }}
          >
            <Icon />
            {name}
          </button>
        ))}
      </aside>
      {plugins && <Plugins close={() => setPlugins(false)} />}
      {(["left", "right"] as const).map((side) => (
        <div
          key={side}
          className={"divider " + side}
          role="separator"
          title="Drag to resize · Double click to collapse or restore"
          onDoubleClick={() => setFold(collapsedPanel === side ? "" : side)}
          onPointerDown={(e) => {
            const el = e.currentTarget,
              panel = el.parentElement!;
            el.setPointerCapture(e.pointerId);
            const bounds = panel.getBoundingClientRect();
            el.onpointermove = (v) => {
              setFold("");
              panel.style.setProperty(
                side === "left" ? "--rail" : "--props",
                clamp(
                  side === "left"
                    ? v.clientX - bounds.left
                    : bounds.right - v.clientX,
                  230,
                  bounds.width * 0.36,
                ) + "px",
              );
            };
            el.onlostpointercapture = () => {
              el.onpointermove = null;
            };
          }}
        />
      ))}
      <div className="stack">
        <div className="browserTitle">
          <strong>{library === "Layers" ? "Project" : library}</strong>{" "}
          <label
            className="assetImport"
            title="Import CSV, LaTeX or plain text"
          >
            <input
              type="file"
              aria-label="Import maths"
              accept=".csv,.tex,.txt"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const dt = new DataTransfer();
                  dt.items.add(file);
                  dropMath(dt, frame);
                  e.target.value = "";
                }
              }}
            />
            <Plus size={15} /> Import
          </label>
        </div>
        {library === "Layers" && sceneList}
        {library === "Library" && (
          <section className="components">
            <strong>Text & captions</strong>
            {palette(["Text"])}
            <div>
              {" "}
              <button
                title="Add a two-second caption at the playhead"
                disabled={!!program || frame >= end}
                onClick={() => {
                  const caption = layer(
                    "Text",
                    board.bg.toLowerCase() === "#ffffff"
                      ? "#161616"
                      : "#ffffff",
                    640,
                    640,
                    400,
                  );
                  caption.name = "Caption";
                  caption.outFrame = Math.min(frame + fps * 2, end);
                  caption.nativeText = false;
                  add(caption);
                }}
              >
                <Type />
                Caption
              </button>
            </div>
            <strong>Mathematics</strong>
            {palette(maths)}
            <strong>Geometry</strong>
            {palette(
              kinds.filter(
                (k) =>
                  k !== "Text" && !(maths as readonly string[]).includes(k),
              ),
            )}
          </section>
        )}
        {library === "Assets" && (
          <section className="assetList">
            <strong>In this scene</strong>
            {layers
              .filter((l) => !l.redraw)
              .map((l) => {
                const Icon = icons[l.kind];
                return (
                  <button
                    key={l.id}
                    title={"Reuse " + l.name}
                    onClick={() => {
                      if (frame >= end)
                        return notice("Move the playhead before the end.");
                      const copy = structuredClone(l);
                      copy.id = crypto.randomUUID();
                      copy.hidden = false;
                      delete copy.groups;
                      if (copy.outFrame !== undefined)
                        copy.outFrame = Math.min(
                          36000,
                          copy.outFrame + frame - copy.keys[0].frame,
                        );
                      copy.keys = copy.keys.map((k) => ({
                        ...k,
                        x: Math.min(2560, k.x + 24),
                      }));
                      add(copy);
                    }}
                  >
                    <Icon style={{ color: l.color }} />
                    <span>
                      {l.name}
                      <small>
                        {l.math?.formula?.startsWith("data:")
                          ? "CSV graph"
                          : l.kind}
                      </small>
                    </span>
                    <Plus />
                  </button>
                );
              })}
          </section>
        )}
        {library === "Layers" && (
          <strong className="stackTitle">
            <Layers3 />
            Objects <small>{layers.length}</small>
            <button
              title="Group selection (Ctrl+G)"
              disabled={members.length < 2}
              onClick={makeGroup}
            >
              <Group />
            </button>
            <button
              title="Ungroup (Ctrl+Shift+G)"
              disabled={!active?.groups?.length}
              onClick={ungroup}
            >
              <Ungroup />
            </button>
          </strong>
        )}
        {library === "Layers" &&
          treeOrder.map((l, index) => {
            const Icon = icons[l.kind];
            const groups = l.groups || [];
            const collapsed = groups.findIndex((g) => folded.includes(g));
            return (
              <Fragment key={l.id}>
                {groups.map((g, i) =>
                  (collapsed >= 0 && i > collapsed) ||
                  treeOrder
                    .slice(0, index)
                    .some((a) => a.groups?.includes(g)) ? null : (
                    <div
                      key={g}
                      className={"groupRow " + (group === g ? "chosen" : "")}
                      style={{ paddingLeft: 12 * i }}
                    >
                      <button
                        title={"Toggle " + g}
                        onClick={() =>
                          fold(
                            folded.includes(g)
                              ? folded.filter((v) => v !== g)
                              : [...folded, g],
                          )
                        }
                      >
                        {folded.includes(g) ? <ChevronRight /> : <Fold />}
                      </button>
                      <button
                        title="Double-click to rename"
                        onDoubleClick={async () => {
                          const next = await ask("Rename group", g);
                          if (!next || next === g) return;
                          if (layers.some((a) => a.groups?.includes(next)))
                            return notice("Group name already used");
                          if (
                            commit({
                              ...board,
                              layers: layers.map((a) => ({
                                ...a,
                                groups: a.groups?.map((v) =>
                                  v === g ? next : v,
                                ),
                              })),
                            })
                          )
                            focusGroup(next);
                        }}
                        onClick={(e) => {
                          const ids = layers
                            .filter((a) => a.groups?.includes(g))
                            .map((a) => a.id);
                          choose(
                            e.shiftKey || e.ctrlKey
                              ? [...new Set([...selected, ...ids])]
                              : ids,
                          );
                          select(l.id);
                          focusGroup(g);
                        }}
                      >
                        <Folder />
                        {g}
                      </button>
                    </div>
                  ),
                )}
                {collapsed < 0 && (
                  <div
                    style={{ paddingLeft: groups.length * 13 }}
                    data-layer={l.id}
                    draggable
                    className={
                      selected.includes(l.id) ? "layerRow chosen" : "layerRow"
                    }
                    onDragStart={(e) =>
                      e.dataTransfer.setData("application/x-layer-id", l.id)
                    }
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const from = layers.findIndex(
                        (a) =>
                          a.id ===
                          e.dataTransfer.getData("application/x-layer-id"),
                      );
                      if (from < 0) return;
                      const next = [...layers];
                      next.splice(
                        layers.indexOf(l),
                        0,
                        ...next.splice(from, 1),
                      );
                      commit({ ...board, layers: next });
                    }}
                  >
                    <button
                      onClick={(e) => {
                        chosen(l, e.ctrlKey || e.shiftKey, true);
                        if (frame < l.keys[0].frame) jump(l.keys[0].frame);
                      }}
                    >
                      <Icon color={l.color} />
                      <span>{l.name}</span>
                    </button>
                    <button
                      title={l.hidden ? "Show" : "Hide"}
                      onClick={() => replace({ ...l, hidden: !l.hidden })}
                    >
                      {l.hidden ? <EyeOff /> : <Eye />}
                    </button>
                  </div>
                )}
              </Fragment>
            );
          })}
        {library === "Layers" && active?.math && (
          <StepList layer={active} frame={frame} jump={jump} />
        )}
      </div>
      <div
        ref={surface}
        className={"stage" + (grid ? " dotted" : "") + (hand ? " hand" : "")}
        onPointerDownCapture={(e) => {
          if (
            (!hand && e.button !== 1) ||
            (e.target as Element).closest(".stagebar")
          )
            return;
          e.stopPropagation();
          e.preventDefault();
          const el = e.currentTarget;
          el.setPointerCapture(e.pointerId);
          const x = e.clientX - pan.x,
            y = e.clientY - pan.y;
          el.onpointermove = (v) =>
            scroll({ x: v.clientX - x, y: v.clientY - y });
          el.onlostpointercapture = () => {
            el.onpointermove = null;
          };
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const kind = e.dataTransfer.getData(
            "application/x-kinet-kind",
          ) as Layer["kind"];
          if (kinds.includes(kind)) {
            const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
              svg.current!.getScreenCTM()!.inverse(),
            );
            create(
              kind,
              clamp(Math.round(p.x), 0, 1280),
              clamp(Math.round(p.y), 0, 720),
            );
            return;
          }
          const code = e.dataTransfer.getData(
            "application/x-kinet-constructor",
          );
          if (code) {
            try {
              const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                svg.current!.getScreenCTM()!.inverse(),
              );
              const l = literal(code);
              l.keys[0].x = clamp(Math.round(point.x), 0, 1280);
              l.keys[0].y = clamp(Math.round(point.y), 0, 720);
              add(l);
            } catch (e) {
              notice((e as Error).message);
            }
          } else dropMath(e.dataTransfer, playing ? clock.current : frame);
        }}
      >
        {compare && (
          <dialog
            className="comparison"
            ref={(el) => {
              if (el && !el.open) el.showModal();
            }}
            onClose={() => setCompare(false)}
          >
            <button onClick={() => setCompare(false)}>Close</button>
            <strong> Adjacent frames</strong>
            <div>
              {[Math.max(0, frame - 1), Math.min(end, frame + 1)].map((f) => (
                <figure key={f}>
                  <svg
                    viewBox={[(1280 - artWidth) / 2, 0, artWidth, 720].join(
                      " ",
                    )}
                    style={{ background: board.bg }}
                  >
                    {plugin && (
                      <Connections plugin={plugin} layers={layers} frame={f} />
                    )}
                    {layers
                      .filter((l) => !l.hidden)
                      .map((l) => {
                        const p = sample(l.keys, f);
                        return (
                          <g
                            key={l.id}
                            transform={transform(p)}
                            fill={l.color}
                            opacity={visibility(l, p)}
                            fillOpacity={l.fillAlpha}
                            stroke={
                              l.fillAlpha !== undefined ? l.color : undefined
                            }
                            strokeWidth={(l.strokeWidth ?? 2.4) / p.size}
                            style={
                              {
                                "--draw-offset": 100 - (p.draw ?? 100),
                              } as React.CSSProperties
                            }
                          >
                            {plugin?.shapes.some((s) => s.id === l.id) ? (
                              <PluginObject
                                shape={plugin.shapes.find(
                                  (s) => s.id === l.id,
                                )!}
                                image={plugin.images.get(l.id)}
                              />
                            ) : (
                              <Artwork l={l} p={p} />
                            )}
                          </g>
                        );
                      })}
                  </svg>
                  <figcaption>Frame {f}</figcaption>
                </figure>
              ))}
            </div>
          </dialog>
        )}
        <div className="stagebar">
          {plugin && plugin.shapes.length > 0 && (
            <button disabled={playing || loading} onClick={plugin.load}>
              {plugin.label}
            </button>
          )}
          <button disabled={playing} onClick={() => setCompare(true)}>
            Compare frames
          </button>
          {loading ? (
            <small>Rendering…</small>
          ) : film ? (
            <>
              <button onClick={clearFilm} title="Use draft canvas">
                Rendered ✓
              </button>
              <button onClick={downloadFilm}>MP4</button>
              <button
                disabled={playing || !showFilm}
                onClick={async () => {
                  try {
                    const v = media.current!;
                    if (v.seeking || v.readyState < 2)
                      throw Error("Wait for the frame to load.");
                    const c = document.createElement("canvas");
                    c.width = v.videoWidth;
                    c.height = v.videoHeight;
                    c.getContext("2d")!.drawImage(v, 0, 0);
                    const name = "Frame " + frame;

                    if (isTauri()) {
                      const blob = await new Promise<Blob | null>((resolve) =>
                        c.toBlob(resolve),
                      );
                      if (!blob) throw Error("PNG encoding failed.");
                      await invoke("save_as", {
                        name,
                        bytes: Array.from(
                          new Uint8Array(await blob.arrayBuffer()),
                        ),
                      });
                    } else {
                      const a = document.createElement("a");
                      a.href = c.toDataURL();
                      a.download = name + ".png";
                      a.click();
                    }
                  } catch (e) {
                    notice(String(e));
                  }
                }}
              >
                PNG
              </button>
            </>
          ) : (
            <button disabled={!visible} onClick={nativePlay}>
              Render canvas
            </button>
          )}
          <div className="push" />
          <Action
            name="Zoom canvas out"
            compact
            icon={<ZoomOut />}
            onClick={() => scale(Math.max(0.25, zoom / 1.25))}
          />
          <Action
            name={Math.round(zoom * 100) + "%"}
            title="Fit canvas"
            onClick={fit}
          />
          <Action
            name="Zoom canvas in"
            compact
            icon={<ZoomIn />}
            onClick={() => scale(Math.min(6, zoom * 1.25))}
          />
          <Action
            name="Fit artboard"
            compact
            icon={<Maximize2 />}
            onClick={fit}
          />
        </div>
        {film && (
          <video
            key={film}
            crossOrigin="anonymous"
            src={film}
            className="canvasMovie"
            ref={media}
            loop={loop}
            playsInline
            style={{
              ...artStyle,
              visibility: showFilm ? "visible" : "hidden",
              transform:
                "translate(" +
                pan.x +
                "px," +
                pan.y +
                "px) scale(" +
                zoom +
                ")",
            }}
            onLoadedMetadata={(e) => {
              plugin?.duration(e.currentTarget.duration);
              e.currentTarget.currentTime = Math.min(
                frame / fps,
                Math.max(0, e.currentTarget.duration - 1 / fps),
              );
              if (autoPlay && visible) {
                played();
                mode(true);
                if (frame >= end) {
                  seek(0);
                  e.currentTarget.currentTime = 0;
                }
                play(true);
              }
            }}
            onEnded={() => jump(end)}
            onError={clearFilm}
          />
        )}
        <svg
          className={showFilm ? "rendered" : ""}
          ref={svg}
          aria-label="Artboard"
          viewBox={[(1280 - artWidth) / 2, 0, artWidth, 720].join(" ")}
          style={{
            ...artStyle,
            background: showFilm ? "transparent" : board.bg,
            transform:
              "translate(" + pan.x + "px," + pan.y + "px) scale(" + zoom + ")",
          }}
          onPointerDown={(e) => {
            if (e.button === 0) select(undefined);
          }}
        >
          {animate &&
            active &&
            !active.hidden &&
            frame >= active.keys[0].frame &&
            !playing &&
            active.keys.length > 1 && (
              <g pointerEvents="none">
                <polyline
                  points={active.keys
                    .map((k) => [k.x, k.y].join(","))
                    .join(" ")}
                  stroke={active.color}
                  strokeOpacity=".65"
                  fill="none"
                  strokeDasharray="6 7"
                  strokeWidth="2"
                />
                {active.keys.map((k) => (
                  <circle
                    key={k.frame}
                    cx={k.x}
                    cy={k.y}
                    r="5"
                    fill={active.color}
                  />
                ))}
              </g>
            )}
          {plugin && !showFilm && (
            <Connections plugin={plugin} layers={layers} frame={frame} />
          )}
          {layers
            .filter((l) => !l.hidden)
            .map((l) => {
              const p = sample(l.keys, frame);
              return (
                <g
                  key={l.id}
                  data-layer={l.id}
                  className={
                    partMode && !playing && l.id === id
                      ? "partEditing"
                      : undefined
                  }
                  data-selection={l.id === id ? picked.join(" ") : undefined}
                  style={
                    l.kind === "Graph"
                      ? ({
                          "--draw-offset": 100 - (p.draw ?? 100),
                        } as React.CSSProperties)
                      : undefined
                  }
                  transform={transform(p)}
                  pointerEvents={
                    playing ||
                    frame < l.keys[0].frame ||
                    frame >= (l.outFrame ?? Infinity)
                      ? "none"
                      : "auto"
                  }
                  fill={l.color}
                  fillOpacity={l.fillAlpha}
                  stroke={l.fillAlpha !== undefined ? l.color : undefined}
                  strokeWidth={
                    l.fillAlpha !== undefined
                      ? (l.strokeWidth ?? 2.4) / p.size
                      : undefined
                  }
                  opacity={
                    program
                      ? visibility(l, p)
                      : frame < l.keys[0].frame ||
                          frame >= (l.outFrame ?? Infinity)
                        ? 0
                        : p.opacity / 100
                  }
                  onPointerDown={(e) => drag(e, l)}
                >
                  {plugin?.shapes.some((s) => s.id === l.id) ? (
                    <PluginObject
                      shape={plugin.shapes.find((s) => s.id === l.id)!}
                      image={plugin.images.get(l.id)}
                    />
                  ) : (
                    <Artwork l={l} p={p} />
                  )}
                </g>
              );
            })}
          {active &&
            !active.hidden &&
            frame >= active.keys[0].frame &&
            pose &&
            frame < (active.outFrame ?? Infinity) &&
            !playing && (
              <g
                transform={`translate(${pose.x} ${pose.y}) rotate(${pose.angle})${boxOffset}`}
                stroke="#16a34a"
                strokeWidth="3"
                fill="#fff"
                pointerEvents="none"
              >
                <rect
                  fill="none"
                  x={-boxSize / 2}
                  y={(-boxSize * ratio) / 2}
                  width={boxSize}
                  height={boxSize * ratio}
                />
                <path d={`M0 ${(-boxSize * ratio) / 2}v-44`} />
                <circle
                  pointerEvents="all"
                  cy={(-boxSize * ratio) / 2 - 44}
                  r="12"
                  onPointerDown={(e) => drag(e, active, "rotate")}
                />
                <rect
                  pointerEvents="all"
                  x={boxSize / 2 - 11}
                  y={(boxSize * ratio) / 2 - 11}
                  width="22"
                  height="22"
                  onPointerDown={(e) => drag(e, active, "size")}
                />
                {active.math && (
                  <MathHandles
                    active={active}
                    pose={pose}
                    animate={animate}
                    show={show}
                    replace={replace}
                  />
                )}
              </g>
            )}
          {preview && snapping && (
            <g
              stroke="#16a34a"
              strokeDasharray="6 5"
              strokeWidth="2"
              pointerEvents="none"
            >
              {board.layers
                .filter(
                  (l) =>
                    l.id !== preview.id &&
                    !l.hidden &&
                    frame >= l.keys[0].frame &&
                    frame < (l.outFrame ?? Infinity),
                )
                .map((l) => {
                  const p = sample(l.keys, frame),
                    v = sample(preview.keys, frame);
                  return (
                    <g key={l.id}>
                      {v.x === p.x && <path d={"M" + p.x + " 0V720"} />}
                      {v.y === p.y && <path d={"M0 " + p.y + "H1280"} />}
                    </g>
                  );
                })}
              {sample(preview.keys, frame).x === 640 && <path d="M640 0V720" />}
              {sample(preview.keys, frame).y === 360 && (
                <path d="M0 360H1280" />
              )}
            </g>
          )}
        </svg>
      </div>
      <div
        className="inspector"
        key={"props:" + id}
        onPointerDownCapture={() => {
          if (playing) jump(clock.current);
        }}
      >
        <div className="editMode">
          <button
            aria-pressed={animate}
            title={
              animate
                ? "Hide paths and timeline, edit all poses"
                : "Show paths and timeline, record at playhead"
            }
            onClick={() => mode(!animate)}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <circle cx="4" cy="15" r="2" />
              <path d="M4 13C4 2 16 18 16 7" />
              <circle cx="16" cy="5" r="2" />
            </svg>
            Motion paths
          </button>
        </div>
        {plugin && <PluginInspector plugin={plugin} active={active} />}
        {parameters && parameters.length > 0 && (
          <>
            <strong>Python parameters</strong>
            <section className="transformFields">
              {parameters.map((p, i) => (
                <Field
                  key={p.name + i}
                  label={p.name}
                  value={p.value}
                  type={typeof p.value === "number" ? "number" : "text"}
                  set={(v) => changeParameter(p, v)}
                />
              ))}
            </section>
          </>
        )}
        {active && pose && (
          <>
            <div className="objectTitle">
              <strong>
                {members.length > 1
                  ? group || members.length + " objects"
                  : active.redraw
                    ? "Redraw"
                    : plugin
                      ? active.name
                      : active.kind}
              </strong>
              <div className="push" />
              <Action
                compact
                name="Raise layer"
                disabled={!!program || order === layers.length - 1}
                icon={<ChevronUp />}
                onClick={() => move(order + 1)}
              />
              <Action
                compact
                name="Lower layer"
                disabled={!!program || !order}
                icon={<ChevronDown />}
                onClick={() => move(order - 1)}
              />
              <Action
                compact
                name="Duplicate layer"
                disabled={!!program}
                icon={<Copy />}
                onClick={() => duplicate(active)}
              />
              <Action
                compact
                name="Delete layer"
                disabled={!!program}
                icon={<Trash2 />}
                onClick={remove}
              />
            </div>
            <section className="alignTools">
              <Action
                name="Center X"
                icon={<AlignCenterHorizontal />}
                onClick={() => replace(change(active, { x: 640 }))}
              />
              <Action
                name="Center Y"
                icon={<AlignCenterVertical />}
                onClick={() => replace(change(active, { y: 360 }))}
              />
            </section>
            {!plugin?.shapes.some((s) => s.id === active.id) &&
              (!program || active.kind === "Text") && (
                <Field
                  label={active.kind === "Text" ? "Text" : "Name"}
                  type="text"
                  value={active.name}
                  set={(name) => replace({ ...active, name })}
                />
              )}
            {active.math && (
              <>
                {partMode && (
                  <PartsPanel
                    key={currentTex}
                    layer={active}
                    frame={frame}
                    animate={animate}
                    selected={picked}
                    pick={pick}
                    save={replace}
                  />
                )}
                <strong>
                  {poseMode ? "Maths at frame " + frame : "Maths · all keys"}
                </strong>
                {active.kind === "Graph" && (
                  <>
                    <label>
                      Area fill
                      <input
                        type="color"
                        value={active.fill ?? active.color}
                        onChange={(e) =>
                          replace({ ...active, fill: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Show fill
                      <input
                        type="checkbox"
                        checked={!!active.fill}
                        onChange={(e) =>
                          replace({
                            ...active,
                            fill: e.target.checked ? active.color : undefined,
                          })
                        }
                      />
                    </label>
                  </>
                )}
                <MathFields
                  key={active.id + ":" + frame}
                  layer={{ ...active, math: tween(active, frame).m }}
                  save={(next) => {
                    try {
                      const current = tween(active, frame).m;
                      const labelsChanged =
                        current.xlabel !== next.math!.xlabel ||
                        current.ylabel !== next.math!.ylabel;
                      replace(
                        changeMath(
                          active,
                          frame,
                          next.math!,
                          poseMode && !labelsChanged,
                        ),
                      );
                    } catch (e) {
                      notice((e as Error).message);
                    }
                  }}
                />
                {active.kind === "Equation" && (
                  <button
                    onClick={() => {
                      try {
                        const steps = solve(tween(active, frame).m.formula!);
                        const start = active.intro
                          ? Math.max(frame, active.keys[1]?.frame ?? frame)
                          : frame;
                        const last = start + fps * steps.length;
                        if (
                          last + fps > 36000 ||
                          active.keys.some(
                            (k) => k.frame > start && k.frame <= last,
                          ) ||
                          tween(active, start).m.formula !==
                            tween(active, frame).m.formula
                        )
                          throw Error(
                            "Leave enough empty frames after this equation.",
                          );
                        let next = mathKey(
                          active,
                          start,
                          tween(active, start).m,
                        );
                        steps.forEach((formula, i) => {
                          next = mathKey(next, start + (i + 1) * fps, {
                            formula,
                          });
                        });
                        if (
                          commit({
                            ...board,
                            end: Math.max(end, last + fps),
                            layers: layers.map((l) =>
                              l === active ? next : l,
                            ),
                          })
                        )
                          mode(true);
                      } catch (e) {
                        notice(String(e));
                      }
                    }}
                  >
                    <Sigma /> Solve
                  </button>
                )}
                {(simpler ? [simpler, undefined] : [undefined]).map(
                  (formula) => (
                    <button
                      key={formula ?? "copy"}
                      title={
                        formula
                          ? "Simplify to " + formula
                          : "Copy this maths state one second forward"
                      }
                      onClick={() => {
                        const next = frame + fps;
                        if (
                          next >= 36000 ||
                          active.keys.some((k) => k.frame === next)
                        ) {
                          notice("Choose an empty frame one second ahead.");
                          return;
                        }
                        try {
                          const current = tween(active, frame).m;
                          const l = mathKey(
                            mathKey(active, frame, current),
                            next,
                            formula ? { formula, parts: {} } : current,
                          );
                          if (
                            !commit({
                              ...board,
                              end: Math.max(end, Math.min(36000, next + fps)),
                              layers: layers.map((a) =>
                                a.id === active.id ? l : a,
                              ),
                            })
                          )
                            return;
                          mode(true);
                          seek(next);
                        } catch (e) {
                          notice((e as Error).message);
                        }
                      }}
                    >
                      {formula ? (
                        <>
                          <Sigma /> Simplify · 1s
                        </>
                      ) : (
                        <>
                          <Plus /> Next step · 1s
                        </>
                      )}
                    </button>
                  ),
                )}
              </>
            )}
            {!plugin?.shapes.some((s) => s.id === active.id) && (
              <>
                {" "}
                <label>
                  {active.kind === "Graph" || active.closed === false
                    ? "Line colour"
                    : "Fill"}
                  <input
                    type="color"
                    value={active.color}
                    onChange={(e) =>
                      replace({
                        ...active,
                        color: e.target.value,
                        contourColors: undefined,
                      })
                    }
                  />
                </label>
                {active.fillAlpha !== undefined && active.closed !== false && (
                  <label>
                    Fill opacity
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={5}
                      value={Math.round(active.fillAlpha * 100)}
                      onChange={(e) =>
                        replace({
                          ...active,
                          fillAlpha:
                            clamp(Number(e.target.value), 0, 100) / 100,
                        })
                      }
                    />
                  </label>
                )}
                {(active.strokeWidth !== undefined ||
                  active.fillAlpha !== undefined) &&
                  !program && (
                    <label>
                      Stroke width
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        step={0.5}
                        value={+((active.strokeWidth ?? 2.4) / 0.6).toFixed(2)}
                        onChange={(e) =>
                          replace({
                            ...active,
                            strokeWidth:
                              clamp(Number(e.target.value), 0, 1000) * 0.6,
                          })
                        }
                      />
                    </label>
                  )}
                <label>
                  Entrance
                  <select
                    disabled={!!program}
                    value={active.intro || ""}
                    onChange={(e) => {
                      const intro = e.target.value as Layer["intro"];
                      const keys = [...active.keys];
                      if (intro && keys.length === 1 && keys[0].frame < end)
                        keys.push({
                          ...keys[0],
                          frame: Math.min(end, keys[0].frame + 60),
                        });
                      replace({ ...active, intro: intro || undefined, keys });
                    }}
                  >
                    <option value="">None</option>
                    {[
                      "Write",
                      "Create",
                      "FadeIn",
                      "GrowFromCenter",
                      "DrawBorderThenFill",
                    ].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <strong>
              {program
                ? "All poses · Python timing"
                : animate
                  ? "Pose at frame " + frame
                  : "All poses"}
            </strong>
            {active.kind === "Graph" && (
              <Field
                label="Draw %"
                value={+(pose.draw ?? 100).toFixed(2)}
                set={(v) => {
                  const draw = clamp(+v, 0, 100);
                  replace({
                    ...active,
                    keys: animate
                      ? insert(active.keys, { ...pose, draw })
                      : active.keys.map((k) => ({ ...k, draw })),
                  });
                }}
              />
            )}
            {active.kind === "Graph" && (
              <Field
                label="Thickness"
                value={active.strokeWidth ?? 4}
                set={(v) =>
                  replace({ ...active, strokeWidth: clamp(+v, 0.5, 24) })
                }
              />
            )}
            <details open className="poseSection">
              <summary>Transform</summary>
              <section className="transformFields">
                {(Object.keys(limits) as (keyof Pose)[]).map((p, i) => (
                  <Field
                    key={p}
                    label={["X", "Y", "Width", "Rotation °", "Opacity %"][i]}
                    value={+pose[p].toFixed(2)}
                    set={(v) =>
                      replace(
                        change(active, {
                          [p]: clamp(+v, limits[p][0], limits[p][1]),
                        }),
                      )
                    }
                  />
                ))}
              </section>
            </details>
            {active.outFrame !== undefined && (
              <Field
                label="Out frame"
                value={active.outFrame}
                set={(v) =>
                  replace({
                    ...active,
                    outFrame: clamp(
                      Math.round(+v),
                      active.keys[0].frame + 1,
                      end,
                    ),
                  })
                }
              />
            )}
            {poseMode && (
              <>
                {" "}
                <label>
                  Easing
                  <select
                    value={pose.ease}
                    onChange={(e) =>
                      replace({
                        ...active,
                        keys: !animate
                          ? active.keys.map((k) => ({
                              ...k,
                              ease: e.target.value as Key["ease"],
                            }))
                          : insert(active.keys, {
                              ...pose,
                              ease: e.target.value as Key["ease"],
                            }),
                      })
                    }
                  >
                    {curves.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <Action
                  name={keyed ? "Remove key" : "Add key"}
                  icon={<Diamond fill={keyed ? "currentColor" : "none"} />}
                  disabled={!!program || (keyed && active.keys.length === 1)}
                  onClick={toggleKey}
                />
              </>
            )}
          </>
        )}
        {!active && (
          <section className="compositionInfo">
            <dl>
              <dt>Canvas</dt>
              <dd>
                {artWidth === 405
                  ? "1080 x 1920"
                  : artWidth === 720
                    ? "1080 x 1080"
                    : "1920 x 1080"}
              </dd>
              <dt>Frame rate</dt>
              <dd>{fps} fps</dd>
              <dt>Duration</dt>
              <dd>{+(end / fps).toFixed(2)} s</dd>
              <dt>Layers</dt>
              <dd>{layers.length}</dd>
            </dl>
            {!layers.length && (
              <>
                <Action
                  name="Browse components"
                  icon={<Diamond />}
                  onClick={() => tab("Library")}
                />
              </>
            )}
          </section>
        )}
        <strong className="artboardTitle">
          Artboard{" "}
          <select
            aria-label="Artboard aspect ratio"
            value={board.aspect ?? "16:9"}
            onChange={(e) =>
              commit({ ...board, aspect: e.target.value as Board["aspect"] })
            }
          >
            <option value="16:9">16:9 Landscape</option>
            <option value="9:16">9:16 Portrait</option>
            <option value="1:1">1:1 Square</option>
          </select>
        </strong>
        <label>
          Background
          <input
            type="color"
            value={board.bg}
            onChange={(e) => commit({ ...board, bg: e.target.value })}
          />
        </label>
        {animate && (
          <>
            {" "}
            <Field
              label="Frames"
              value={end}
              set={(v) => commit(retime(board, +v))}
            />
          </>
        )}
      </div>
      <div
        className="timeline"
        onContextMenu={(e) =>
          context(e, {
            "Extend by 1 second": () => resizeEnd(end + fps),
            "Extend by 5 seconds": () => resizeEnd(end + 5 * fps),
            "Set end at playhead": () => resizeEnd(frame),
            "Go to start": () => jump(0),
            "Go to end": () => jump(end),
          })
        }
      >
        <div
          className="timeGrip"
          role="separator"
          aria-label="Timeline height"
          onDoubleClick={() => resizeTimeline(0)}
          onPointerDown={(e) => {
            const el = e.currentTarget;
            el.setPointerCapture(e.pointerId);
            const bottom = el.parentElement!.getBoundingClientRect().bottom;
            el.onpointermove = (v) =>
              resizeTimeline(
                clamp(bottom - v.clientY, 125, window.innerHeight * 0.62),
              );
            el.onlostpointercapture = () => {
              el.onpointermove = null;
            };
          }}
        >
          <GripHorizontal />
        </div>
        <div className="transport">
          <button aria-pressed={!graphView} onClick={() => setGraphView(false)}>
            Timeline
          </button>
          {active?.kind === "Graph" && (
            <button aria-pressed={graphView} onClick={() => setGraphView(true)}>
              Graph Editor
            </button>
          )}
          <div className="playGroup">
            <Action
              compact
              name="Start"
              icon={<SkipBack />}
              onClick={() => jump(0)}
            />
            <Action
              compact
              name="Previous frame"
              icon={<StepBack />}
              onClick={() => jump((playing ? clock.current : frame) - 1)}
            />
            <Action
              compact
              primary
              name={playing ? "Pause" : "Play animation"}
              icon={playing ? <Pause /> : <Play fill="currentColor" />}
              onClick={toggle}
            />
            <Action
              compact
              name="Next frame"
              icon={<StepForward />}
              onClick={() => jump((playing ? clock.current : frame) + 1)}
            />
            <Action
              compact
              name="End"
              icon={<SkipForward />}
              onClick={() => jump(end)}
            />
            <Action
              compact
              active={loop}
              name="Loop"
              icon={<Repeat />}
              onClick={() => {
                if (playing) seek(clock.current);
                repeat(!loop);
              }}
            />
          </div>
          <div className="timeReadout">
            <Field label="End" value={end} set={(v) => resizeEnd(+v)} />{" "}
            <Field
              label="Frame"
              value={frame}
              set={(v) => jump(Math.round(+v))}
            />
            <output key={playing ? "play" : frame}>
              {(frame / fps).toFixed(2)} / {(end / fps).toFixed(2)} s · {fps}{" "}
              fps
            </output>
          </div>
          {active && (
            <div className="keyJump">
              <Action
                compact
                name="Previous key"
                icon={<SkipBack />}
                onClick={() =>
                  jump(active.keys.findLast((k) => k.frame < frame)?.frame ?? 0)
                }
              />
              <Action
                compact
                name="Toggle key"
                disabled={!!program || (keyed && active.keys.length === 1)}
                icon={<Diamond fill={keyed ? "currentColor" : "none"} />}
                onClick={toggleKey}
              />
              <Action
                compact
                name="Next key"
                icon={<SkipForward />}
                onClick={() =>
                  jump(active.keys.find((k) => k.frame > frame)?.frame ?? end)
                }
              />
            </div>
          )}
        </div>
        {graphView && active?.kind === "Graph" && (
          <CurveView
            key={active.id}
            layer={active}
            frame={frame}
            jump={jump}
            save={replace}
            locked={!!program}
          />
        )}
        <Keys
          deleteLayer={(key) => {
            if (key === id) remove();
            else {
              commit({
                ...board,
                layers: board.layers.filter((l) => l.id !== key),
              });
              choose([]);
              focusGroup("");
              select(undefined);
            }
          }}
          resizeEnd={resizeEnd}
          layers={layers}
          dropMath={dropMath}
          active={id}
          end={end}
          frame={frame}
          jump={jump}
          select={(value) => {
            choose([]);
            focusGroup("");
            select(value);
          }}
          playing={playing}
          apply={(layers) => commit({ ...board, layers })}
        />
      </div>
    </div>
  );
}
