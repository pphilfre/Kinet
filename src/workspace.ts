import { invoke } from "@tauri-apps/api/core";
import { desktop, loadLibrary } from "./desktop";
import { useState, useSyncExternalStore } from "react";
import { lessons } from "./lessons";
import { compile, starterBoard } from "./motion";
import { notice } from "./dialog";
import { check, type Work } from "./model";
import area from "../examples/area.py?raw";
import graphs from "../examples/graphs.py?raw";
import orbit from "../examples/orbit.py?raw";
export const starter: Work = {
  name: "The trapezoidal rule",
  files: [
    { id: "area", path: "area.py", source: area },
    { id: "graphs", path: "graphs.py", source: graphs },
    { id: "orbit", path: "orbit.py", source: orbit },
  ],
};
export const blank = `from manimgx import *


class Main(Scene):
    def construct(self):
        circle = Circle(color=BLUE)
        self.play(Create(circle))
        self.wait()
`;
export function motionProject(empty = false): Work {
  const board = starterBoard();
  if (empty) {
    board.layers = [];
    board.bg = "#000000";
  }
  return {
    name: empty ? "Untitled motion" : "Orbit study",
    files: [{ id: "motion", path: "motion.py", source: compile(board) }],
  };
}
export const scenes = (s: string) =>
  Array.from(
    s.matchAll(
      /^class\s+([a-zA-Z_]\w*)\s*\(\s*(?:\w+\.)?(?:\w*Scene|Slide|ThreeDSlide)\b.*\)\s*:/gm,
    ),
    (m) => m[1],
  );

export type Entry = {
  work: Work;
  modified: number;
  favorite?: boolean;
  archived?: boolean;
  art?: string;
};
let entries: Record<string, Entry> = {};
let pending = 0,
  error = "";
const listeners = new Set<() => void>();
function notify() {
  for (const cb of listeners) cb();
}
export function useSaving() {
  const status = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => error || (pending ? "saving" : ""),
  );
  return {
    busy: status === "saving",
    error: status === "saving" ? "" : status,
  };
}
const unsaved = new Set<string>();
let queue = Promise.resolve();
function persist(id: string) {
  const data = JSON.stringify(entries[id]);
  if (!desktop) {
    localStorage.setItem("kinet.desktop", JSON.stringify(entries));
    return;
  }
  pending++;
  notify();
  queue = queue.then(async () => {
    try {
      await invoke("store_project", { id, data });
      unsaved.delete(id);
      if (!unsaved.size) error = "";
    } catch (e) {
      unsaved.add(id);
      error = "Save failed. " + String(e);
    } finally {
      pending--;
      notify();
    }
  });
}
export function retry() {
  for (const id of unsaved) persist(id);
}
export async function init() {
  entries = await loadLibrary();
  if (!Object.keys(entries).length) {
    const modified = Date.now();
    for (const [id, work] of Object.entries({
      demo: starter,
      orbit: motionProject(),
      ...lessons,
    })) {
      entries[id] = { work, art: id, modified };
      persist(id);
    }
    await queue;
  }
}
export const local = () => entries;
export function saveLocal(id: string, work: Work) {
  check(work);
  entries[id] = { ...entries[id], art: undefined, work, modified: Date.now() };
  persist(id);
}
export function patch(id: string, props: Partial<Entry>) {
  entries[id] = { ...entries[id], ...props };
  persist(id);
}
export function useWorkspace(id: string) {
  const [work, write] = useState(entries[id].work);
  function update(next: Work) {
    try {
      saveLocal(id, next);
      write(next);
      return true;
    } catch (e) {
      notice(String(e));
      return false;
    }
  }
  return { work, update };
}
