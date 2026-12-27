import { renderer, validBoard, type Board } from "./motion";
import { positions, type PluginLayout } from "./pluginLayout";
import type { PythonControl } from "./translation";

const marker = "# Kinet overlay ";
function anchor(source: string, layout: PluginLayout) {
  const last = layout.objects.reduce((a, b) => (a.at > b.at ? a : b));
  return positions(source, last);
}
function block(board: Board, start: string) {
  const json = JSON.stringify(board);
  const code = renderer(board, true)
    .replace("# Kinet renderer", "# Overlay drawing")
    .replace("# End Kinet renderer", "# End overlay drawing")
    .replace(
      /\n_kinet_render\(DATA\)/,
      () =>
        "\n_kinet_render(__import__('json').loads(" +
        JSON.stringify(json) +
        "))",
    );
  return start + marker + json + start + code.replaceAll("\n", start);
}
export function readOverlay(source: string, layout: PluginLayout) {
  if (!layout.objects.length) return;
  const { end, start } = anchor(source, layout);
  if (!source.startsWith(start + marker, end)) return;
  try {
    const board: Board = JSON.parse(
      source.slice(end + start.length + marker.length).split("\n", 1)[0],
    );
    if (validBoard(board)) {
      const close = start + "# End overlay drawing";
      const stop = source.indexOf(close, end + start.length);
      return { board, from: end, to: stop < 0 ? end : stop + close.length };
    }
  } catch {
    /* Leave manually edited source intact. */
  }
}
export function saveOverlay(
  state: { source: string; layout: PluginLayout; controls: PythonControl[] },
  board: Board,
) {
  const { source, layout, controls } = state;
  const { end, start } = anchor(source, layout);
  const old = readOverlay(source, layout);
  const before = old ? block(old.board, start) : "";
  if (
    source.startsWith(start + marker, end) &&
    (!old || !source.startsWith(before, end))
  )
    throw Error(
      "The generated overlay was edited. Restore it before changing layers.",
    );
  if (board.layers.length && !validBoard(board)) throw Error("Invalid overlay");
  const after = board.layers.length ? block(board, start) : "";
  const delta = after.length - before.length;
  return {
    layout,
    source: source.slice(0, end) + after + source.slice(end + before.length),
    controls: controls
      .filter((c) => c.span[0] < end || c.span[0] >= end + before.length)
      .map((c): PythonControl =>
        c.span[0] < end
          ? c
          : { ...c, span: [c.span[0] + delta, c.span[1] + delta] },
      ),
  };
}
