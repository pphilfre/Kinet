export function selectEngine(engine: "gx" | "ce" | "take") {
  if (localStorage.renderer === "take" && engine === "ce")
    localStorage.lastGX = "take";
  if (engine !== "ce") localStorage.lastGX = engine;
  localStorage.renderer = engine;
  window.dispatchEvent(new CustomEvent("preferences", { detail: "renderer" }));
}
