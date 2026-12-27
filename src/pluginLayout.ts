import { matchTrack, trackLines, type TrackPoint } from "./pluginTrack";
import type { PythonControl } from "./translation";

type LayerSpec = { group: string; kind: string };
export type PluginObject = LayerSpec & {
  var: string;
  at: number;
  pad: string;
  x: number;
  y: number;
  scale: number;
  layers: LayerSpec[];
  vertical?: boolean;
};
export type PluginLayout = { objects: PluginObject[]; height: number };
export type Placement = {
  track?: TrackPoint[];
  x: number;
  y: number;
  scale: number;
};
export const origin: Placement = { x: 0, y: 0, scale: 1 };

export function rebaseLayout(
  layout: PluginLayout | undefined,
  after: number,
  delta: number,
) {
  if (!layout || !delta) return layout;
  return {
    ...layout,
    objects: layout.objects.map((o) =>
      o.at > after ? { ...o, at: o.at + delta } : o,
    ),
  };
}

export function targetName(o: PluginObject, i: number) {
  return i < 0 ? o.var : o.var + ".input_layers[" + i + "]";
}
function follow(o: PluginObject, i: number) {
  const edge = o.var + ".connective_layers[" + i + "]";
  return (
    edge +
    ".edges.add_updater(lambda lines, link=" +
    edge +
    ": lines.become(link.construct_edges()))  # Kinet edges"
  );
}
function reconnect(o: PluginObject, i: number) {
  const edge = o.var + ".connective_layers[" + i + "]";
  return edge + ".edges.become(" + edge + ".construct_edges())  # Kinet edges";
}

// Only recognize complete statements emitted by this editor at the AST anchor.
// Never replace arbitrary code between markers.
export function positions(source: string, o: PluginObject) {
  const values: Record<string, Placement> = Object.create(null);
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  let end = o.at;
  const start = eol + o.pad;
  const allowed = new Set([o.var, ...o.layers.map((_, i) => targetName(o, i))]);
  const edges = new Set(
    o.layers.flatMap((_, i) => [reconnect(o, i), follow(o, i)]),
  );
  while (source.startsWith(start, end)) {
    const p = end + start.length;
    const track = matchTrack(source, p, start, allowed);
    if (track) {
      values[track.id] = { ...(values[track.id] ?? origin), track: track.keys };
      end = track.end;
      continue;
    }
    const next = source.indexOf(eol, p);
    const line = source.slice(p, next < 0 ? source.length : next);
    const match =
      /^([\w.\[\]]+)(?:\.scale\(([\d.]+)\))?\.shift\(\[(-?[\d.]+), (-?[\d.]+), 0\]\)  # Kinet position$/.exec(
        line,
      );
    if (match && allowed.has(match[1])) {
      values[match[1]] = {
        x: +match[3],
        y: +match[4],
        scale: Number(match[2] ?? 1),
      };
    } else if (!edges.has(line)) break;
    end = p + line.length;
  }
  return { values, end, start };
}

export function placePlugin(
  source: string,
  layout: PluginLayout,
  controls: PythonControl[],
  id: string,
  placement: Placement,
) {
  const obj = layout.objects.find(
    (o) => o.var === id || o.layers.some((_, i) => targetName(o, i) === id),
  );
  if (
    !obj ||
    ![placement.x, placement.y, placement.scale].every(Number.isFinite) ||
    placement.scale <= 0
  )
    throw Error("Invalid placement");
  const { values, end, start } = positions(source, obj);
  values[id] = placement;
  const lines: string[] = [];
  const moved = new Set<number>();
  for (let i = -1; i < obj.layers.length; i++) {
    const target = targetName(obj, i);
    const v = values[target];
    if (!v || (!v.x && !v.y && v.scale === 1 && !v.track)) continue;
    const scale = v.scale === 1 ? "" : ".scale(" + v.scale + ")";
    lines.push(
      target +
        scale +
        ".shift([" +
        v.x +
        ", " +
        v.y +
        ", 0])  # Kinet position",
    );
    if (v.track) lines.push(...trackLines(target, v.track, start));
    moved.add(i);
  }
  for (let i = 0; i + 1 < obj.layers.length; i++) {
    if (
      (moved.has(i) || moved.has(i + 1)) &&
      obj.layers[i].kind === "FeedForwardLayer" &&
      obj.layers[i + 1].kind === "FeedForwardLayer"
    ) {
      lines.push(reconnect(obj, i));
      if (
        values[targetName(obj, i)]?.track ||
        values[targetName(obj, i + 1)]?.track
      )
        lines.push(follow(obj, i));
    }
  }
  const block = lines.map((l) => start + l).join("");
  const delta = block.length - (end - obj.at);
  return {
    source: source.slice(0, obj.at) + block + source.slice(end),
    layout: rebaseLayout(layout, obj.at, delta)!,
    controls: controls.map((c): PythonControl =>
      c.span[0] >= end
        ? { ...c, span: [c.span[0] + delta, c.span[1] + delta] }
        : c,
    ),
  };
}

export type Shape = LayerSpec & {
  id: string;
  owner: string;
  index: number;
  pose: Placement;
  x: number;
  y: number;
  w: number;
  h: number;
  count: number;
  color: string;
  label: string;
};

export function shapesFor(
  layout: PluginLayout,
  controls: PythonControl[],
  source: string,
  draft?: { id: string; pose: Placement },
) {
  const shapes: Shape[] = [];
  for (const obj of layout.objects) {
    const { values } = positions(source, obj);
    const get = (id: string) =>
      draft?.id === id ? draft.pose : (values[id] ?? origin);
    const net = get(obj.var);
    const factor = obj.scale * net.scale;
    const spacing = Number(
      controls.find((c) => c.group === obj.group && c.name === "Layer spacing")
        ?.value ?? 0.2,
    );
    const list = (obj.layers.length ? obj.layers : [obj]).map((layer, i) => {
      const opts = controls.filter((c) => c.group === layer.group);
      const val = (name: string, d: number) =>
        Number(opts.find((c) => c.name === name)?.value ?? d);
      const count = Math.max(
        1,
        Math.min(
          24,
          Math.round(val("Feature maps", val("Nodes", val("Argument 1", 3)))),
        ),
      );
      let w = 1,
        h = 1;
      if (layer.kind === "Convolutional2DLayer") {
        h = val("Map size", 5) * val("Cell width", 0.2);
        w = 0.274 * h + 0.966 * (count - 1) * val("Filter spacing", 0.1);
      } else if (layer.kind === "FeedForwardLayer") {
        w = 2 * (val("Node radius", 0.08) + val("Layer buffer", 0.05));
        h = w + (count - 1) * val("Node spacing", 0.3);
      } else if (layer.kind === "MArray") {
        w = 3;
        h = 0.72;
      } else if (["Planet", "Star", "Circle"].includes(layer.kind))
        w = h = 2 * val("Radius", 0.5);
      const id = targetName(obj, obj.layers.length ? i : -1);
      return {
        ...layer,
        w: Math.max(0.1, w),
        h: Math.max(0.1, h),
        id,
        count,
        pose: get(id),
        color: String(opts.find((c) => c.name === "Color")?.value ?? "#61daf6"),
      };
    });
    let cursor =
      -(
        list.reduce((n, l) => n + (obj.vertical ? l.h : l.w), 0) +
        (list.length - 1) * spacing
      ) / 2;
    list.forEach((layer, index) => {
      const size = obj.vertical ? layer.h : layer.w;
      const along = cursor + size / 2;
      cursor += size + spacing;
      const scale =
        obj.scale * layer.pose.scale * (obj.layers.length ? net.scale : 1);
      shapes.push({
        ...layer,
        index,
        owner: obj.var,
        x:
          obj.x +
          (obj.layers.length ? net.x : 0) +
          layer.pose.x +
          (obj.vertical ? 0 : along * factor),
        y:
          obj.y +
          (obj.layers.length ? net.y : 0) +
          layer.pose.y -
          (obj.vertical ? along * factor : 0),
        w: layer.w * scale,
        h: layer.h * scale,
        label: obj.layers.length
          ? index + 1 + " · " + layer.kind.replace(/Layer$/, "")
          : obj.var + " · " + obj.kind,
      });
    });
  }
  return shapes;
}
