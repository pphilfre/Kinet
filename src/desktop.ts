import { invoke, isTauri, convertFileSrc } from "@tauri-apps/api/core";
import { notice } from "./dialog";
export const desktop = isTauri();
export let root = "";
export async function loadLibrary() {
  if (!desktop)
    return JSON.parse(localStorage.getItem("kinet.desktop") || "{}");
  const data = await invoke<{ root: string; projects: Record<string, any> }>(
    "library",
  );
  root = data.root;
  return data.projects;
}
export function media(id: string) {
  return id === "demo"
    ? "/example.mp4"
    : desktop
      ? convertFileSrc(root + "\\Renders\\" + id + "\\video.mp4")
      : "/api/render/" + id + "/video";
}
export async function requestRender(payload: object) {
  if (desktop)
    return invoke<any>("render", {
      request: { ...payload, cePython: localStorage.cePython || null },
    });
  return (
    await fetch("/api/render", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Kinet": "reviewed" },
      body: JSON.stringify(payload),
    })
  ).json();
}
export async function progress(id: string) {
  if (desktop) return invoke<any>("progress", { id });
  return (await fetch("/api/render/" + id)).json();
}
export function saveVideo(id: string, name: string) {
  if (desktop)
    return invoke("save_as", { name, id }).catch((e) => notice(String(e)));
  const a = document.createElement("a");
  a.href = media(id);
  a.download = name + ".mp4";
  a.click();
}
export function showFolder() {
  void invoke("show_workspace").catch((e) => notice(String(e)));
}
