import { readOverlay, saveOverlay } from "./pluginOverlay";
import { layer, sample, curves, type Board, type Layer } from "./motion";
import { position, type Sprite } from "./capture";
import {
  shapesFor,
  placePlugin,
  type PluginLayout,
  type Shape,
} from "./pluginLayout";
import type { PythonControl } from "./translation";
import { DraftArtwork, nodes } from "./PluginCanvas";
import { PluginFields } from "./PythonDesign";

export function pluginScene(
  source: string,
  layout: PluginLayout,
  controls: PythonControl[],
  images: Map<string, Sprite>,
  board: Board,
) {
  const unit = 720 / layout.height;
  const shapes = shapesFor(layout, controls, source).map((s) => {
    const img = images.get(s.id);
    return img ? position(s, img, layout.height) : s;
  });
  const layers = shapes.map((s) => {
    const colors = ["#56caca", "#91a8fc", "#efb371", "#a594fa", "#55ce9a"];
    const l = layer(
      "Box",
      colors[s.index % colors.length],
      640 + s.x * unit,
      360 - s.y * unit,
      Math.max(2, s.w * unit),
    );
    l.id = s.id;
    l.aspect = s.h / s.w;
    l.name = s.kind.endsWith("Layer")
      ? s.label
          .replace("Convolutional2D", "Conv 2D")
          .replace("FeedForward", "Dense")
      : s.owner;
    if (s.pose.track)
      l.keys = s.pose.track.map(
        ([frame, x, y, scale, angle, opacity, ease]) => ({
          ...l.keys[0],
          frame,
          x: l.keys[0].x + x * unit,
          y: l.keys[0].y - y * unit,
          size: l.keys[0].size * scale,
          angle,
          opacity,
          ease: curves[ease],
        }),
      );
    return l;
  });
  const stored = readOverlay(source, layout);
  const overlay = stored?.board;
  if (stored)
    controls = controls.filter(
      (c) => c.span[0] < stored.from || c.span[0] >= stored.to,
    );
  const timing = controls.filter(
    (c) => /^(play|wait)( |$)/i.test(c.group) && /time|duration/i.test(c.name),
  );
  const end =
    timing.length && timing.every((c) => Number(c.value) > 0)
      ? Math.round(timing.reduce((n, c) => n + Number(c.value), 0) * 60)
      : board.end;
  return {
    shapes,
    images,
    unit,
    controls,
    board: {
      ...board,
      ...overlay,
      layers: [...layers, ...(overlay?.layers ?? [])],
      end: Math.min(36000, Math.max(end, 1)),
    },
    save(next: Board) {
      if (layers.some((l) => !next.layers.some((n) => n.id === l.id)))
        throw Error("Removing a Python constructor requires editing Source.");
      let state = { source, layout, controls };
      const round = (v: number) => Number(v.toFixed(5));
      for (const [index, s] of shapes.entries()) {
        const l = next.layers.find((l) => l.id === s.id)!;
        const a = layers[index].keys[0],
          b = l.keys[0];
        if (b.frame !== 0)
          throw Error("Keep the initial plugin pose at frame zero.");
        if (JSON.stringify(l.keys) === JSON.stringify(layers[index].keys))
          continue;
        const track =
          l.keys.length > 1 || b.angle || b.opacity !== 100
            ? l.keys.map(
                (k) =>
                  [
                    k.frame,
                    round((k.x - b.x) / unit),
                    round((b.y - k.y) / unit),
                    round(k.size / b.size),
                    k.angle,
                    k.opacity,
                    curves.indexOf(k.ease),
                  ] as import("./pluginTrack").TrackPoint,
              )
            : undefined;
        state = placePlugin(state.source, state.layout, state.controls, s.id, {
          track,
          x: round(s.pose.x + (b.x - a.x) / unit),
          y: round(s.pose.y - (b.y - a.y) / unit),
          scale: round((s.pose.scale * b.size) / a.size),
        });
      }
      const extras = next.layers.filter(
        (l) => !shapes.some((s) => s.id === l.id),
      );
      if (extras.length || overlay)
        state = saveOverlay(state, { ...next, layers: extras });
      if (state.source === source)
        throw Error("This plugin property is controlled by Python.");
      return state;
    },
  };
}
export type PluginStudio = ReturnType<typeof pluginScene> & {
  duration: (seconds: number) => void;
  load: () => void;
  label: string;
  change: (control: PythonControl, value: string) => void;
};
export function PluginObject({
  shape: s,
  image,
}: {
  shape: Shape;
  image?: Sprite;
}) {
  const ratio = s.h / s.w;
  return (
    <g data-object={s.id}>
      {image ? (
        <image
          href={image.href}
          x={-0.5}
          y={-ratio / 2}
          width={1}
          height={ratio}
        />
      ) : (
        <g transform={"scale(" + 1 / (s.w * 180) + ")"}>
          <DraftArtwork shape={s} unit={180} />
        </g>
      )}
      <rect
        className="objectHit"
        x={-0.5}
        y={-ratio / 2}
        width={1}
        height={ratio}
        fill="transparent"
      />
    </g>
  );
}
export function Connections({
  plugin,
  layers,
  frame,
}: {
  plugin: PluginStudio;
  layers: Layer[];
  frame: number;
}) {
  const shapes = plugin.shapes.map((s) => {
    const l = layers.find((l) => l.id === s.id);
    if (!l || l.hidden) return;
    const p = sample(l.keys, frame);
    return {
      ...s,
      x: p.x / plugin.unit,
      y: p.y / plugin.unit,
      h: (p.size * (l.aspect ?? 1)) / plugin.unit,
    };
  });
  return (
    <g stroke="#a0aebd" opacity=".75" pointerEvents="none">
      {shapes.map((s, i) => {
        const prev = shapes[i - 1];
        if (
          !s ||
          !prev ||
          prev.owner !== s.owner ||
          s.kind !== "FeedForwardLayer" ||
          prev.kind !== s.kind
        )
          return null;
        return nodes(prev).map((a, j) =>
          nodes(s).map((b, k) => (
            <line
              key={s.id + j + ":" + k}
              x1={prev.x * plugin.unit}
              y1={a * plugin.unit}
              x2={s.x * plugin.unit}
              y2={b * plugin.unit}
            />
          )),
        );
      })}
    </g>
  );
}
export function PluginInspector({
  plugin,
  active,
}: {
  plugin: PluginStudio;
  active?: Layer;
}) {
  const selected = plugin.shapes.find((s) => s.id === active?.id);
  const groups = new Set(plugin.shapes.map((s) => s.group));
  return (
    <PluginFields
      controls={plugin.controls.filter(
        (c) => !groups.has(c.group) || c.group === selected?.group,
      )}
      change={plugin.change}
    />
  );
}
