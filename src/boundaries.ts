import type { Board } from "./motion";
import type { SceneMap } from "./translation";
export function boundaries(
  board: Board,
  source: string,
  bindings?: SceneMap["plan"]["bindings"],
) {
  const lines = source.split("\n");
  const at = (offset: number) => source.slice(0, offset).split("\n").length - 1;
  const result: { line: number; frame: number; id: string }[] = [];
  for (const layer of board.layers) {
    const binding = bindings?.[layer.id];
    if (binding) {
      result.push({
        line: at(binding.expr[0]),
        frame: layer.keys[0].frame,
        id: layer.id,
      });
      for (const [f, [offset]] of Object.entries(binding.animations ?? {}))
        result.push({ line: at(offset), frame: +f, id: layer.id });
    }
    const row = lines.findIndex(
      (s) =>
        s.includes('"id":' + JSON.stringify(layer.id)) &&
        s.includes('"keys": ['),
    );
    if (row >= 0)
      layer.keys.forEach((k, i) => {
        if (lines[row + i + 1]?.includes('"frame":' + k.frame))
          result.push({ line: row + i + 1, frame: k.frame, id: layer.id });
      });
  }
  return result;
}
export function tracebackLine(log: string, path: string) {
  const lines = [...log.matchAll(/File "([^"]+)", line (\d+)/g)];
  const match = lines.reverse().find((m) => {
    const file = m[1].replaceAll("\\", "/");
    return file === path || file.endsWith("/" + path);
  });
  return match ? Number(match[2]) : undefined;
}
