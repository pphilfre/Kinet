import { prepareRedraw } from "./redraw";
import { desktop } from "./desktop";
import { invoke } from "@tauri-apps/api/core";
import { decode, validBoard } from "./motion";
import { customRenderer, refreshRenderer, type SceneMap } from "./translation";
import type { Work } from "./model";

export async function inspectScene(
  source: string,
  selected: string,
  work?: Work,
) {
  const modules = Object.fromEntries(
    (work?.files ?? [])
      .filter(
        (f) =>
          f.path.endsWith(".py") &&
          source.includes("from " + f.path.slice(0, -3) + " import "),
      )
      .map((f) => [f.path.slice(0, -3), f.source]),
  );
  const args = { source, selected, modules };
  const result: SceneMap & { error?: string } = desktop
    ? await invoke("inspect_scene", args)
    : await (
        await fetch("/api/render/inspect", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Kinet": "reviewed",
          },
          body: JSON.stringify(args),
        })
      ).json();
  if (result.error) throw Error(result.error);
  const { board, warnings } = result;
  if (customRenderer({ ...result, source })) warnings.push("Custom renderer");
  // Redraw programs are compiler output only, never read from a DATA literal.
  for (const l of board.layers) {
    if (l.redraw) {
      if (!result.plan.bindings[l.id]?.callback)
        throw Error("Redraw layers require a Python callback.");
      prepareRedraw(l);
    }
  }
  if (result.plan.data || result.plan.legacy) {
    if (!validBoard(board))
      throw Error("Check DATA for invalid layers, values or keyframe order.");
  } else {
    board.layers = board.layers.filter((l) => {
      if (l.kind === "Text") l.nativeText = true;
      if (validBoard({ ...board, layers: [l] })) return true;
      warnings.push(l.name);
      return false;
    });
    if (!board.layers.length && warnings.length) result.plan.controls ??= [];
  }
  return result;
}

// Rebuild derived paths and equation layouts even if the user runs directly
// from Code without first opening Studio. The saved source stays untouched.
export async function prepareScene(work: Work, path: string, scene: string) {
  const file = work.files.find((f) => f.path === path)!;
  if (!file.source.includes("# Kinet renderer") || decode(file.source))
    return work;
  // A different class in this file may use unsupported Python freely.
  const selected = file.source
    .split(/^class\s+/m)
    .find((c) => c.match(/^\w+/)?.[0] === scene);
  if (!selected?.includes("# Kinet renderer")) return work;
  const map = await inspectScene(file.source, scene);
  const source = refreshRenderer({ ...map, source: file.source });
  return {
    ...work,
    files: work.files.map((f) => (f === file ? { ...f, source } : f)),
  };
}
