import { useEffect, useState, useRef } from "react";
import {
  Monitor,
  Cpu,
  SlidersHorizontal,
  FolderOpen,
  Settings2,
  X,
  Clapperboard,
  ShieldCheck,
  Check,
} from "lucide-react";
import { desktop, root, showFolder } from "./desktop";
import { invoke } from "@tauri-apps/api/core";
import { rates } from "./model";
import { notice } from "./dialog";
export function zoomUI(value: number) {
  const z = Math.min(1.45, Math.max(0.7, Math.round(value * 20) / 20));
  localStorage.uiZoom = String(z);
  document.documentElement.style.zoom = String(z);
  document.documentElement.style.setProperty("--viewHeight", 100 / z + "dvh");
  window.dispatchEvent(new Event("zoom-change"));
}
zoomUI(Number(localStorage.uiZoom) || 1);
window.addEventListener(
  "wheel",
  (e) => {
    if (
      (e.ctrlKey || e.metaKey) &&
      !(e.target as Element).closest(".keyWindow,.stage")
    ) {
      e.preventDefault();
      zoomUI(+localStorage.uiZoom - Math.sign(e.deltaY) * 0.05);
    }
  },
  { passive: false },
);
window.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && ["0", "+", "=", "-"].includes(e.key)) {
    e.preventDefault();
    zoomUI(
      e.key === "0" ? 1 : +localStorage.uiZoom + (e.key === "-" ? -0.05 : 0.05),
    );
  }
});
const tabs = {
  Appearance: Monitor,
  Studio: SlidersHorizontal,
  Rendering: Clapperboard,
  Python: ShieldCheck,
  Updates: Cpu,
};
export function Settings() {
  const ref = useRef<HTMLDialogElement>(null);
  const [tab, set] = useState<keyof typeof tabs>("Appearance");
  const [, refresh] = useState(0);
  useEffect(() => {
    const fn = () => refresh((x) => x + 1);
    window.addEventListener("zoom-change", fn);
    return () => window.removeEventListener("zoom-change", fn);
  }, []);
  function update(k: string, v: string) {
    localStorage[k] = v;
    if (k === "theme") {
      document.documentElement.dataset.theme = v;
      window.dispatchEvent(new Event("theme-change"));
    }
    if (k === "codeSize")
      document.documentElement.style.setProperty("--codeSize", v + "px");
    if (k === "uiZoom") zoomUI(+v);
    refresh((x) => x + 1);
    window.dispatchEvent(new CustomEvent("preferences", { detail: k }));
  }
  function toggle(label: string, key = label, yes = "on", no = "off") {
    const on =
      key === "confirmPython"
        ? localStorage[key] === "on"
        : localStorage[key] !== no;
    return (
      <label>
        {label}
        <input
          type="checkbox"
          role="switch"
          checked={on}
          onChange={() => update(key, on ? no : yes)}
        />
      </label>
    );
  }
  function choice(
    label: string,
    key: string,
    defaultValue: string,
    items: Record<string, string>,
  ) {
    return (
      <label>
        {label}
        <select
          value={localStorage[key] || defaultValue}
          onChange={(e) => update(key, e.target.value)}
        >
          {Object.entries(items).map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const quality = { l: "480p", m: "720p", h: "1080p", k: "4K" };
  const fps = Object.fromEntries(rates.map((n) => [n, n + " fps"]));
  return (
    <>
      <button title="Settings" onClick={() => ref.current?.showModal()}>
        <Settings2 />
      </button>
      <dialog
        className="preferences"
        ref={ref}
        aria-label="Settings"
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
      >
        <div className="prefGrid">
          <aside>
            <h2>Settings</h2>
            {Object.entries(tabs).map(([name, Icon]) => (
              <button
                key={name}
                aria-pressed={name === tab}
                onClick={() => set(name as keyof typeof tabs)}
              >
                <Icon />
                {name}
              </button>
            ))}
            <div className="push" />
            <small>Kinet 2.3.5</small>
          </aside>
          <section>
            <h2>
              {tab}
              <button
                title="Close settings"
                onClick={() => ref.current?.close()}
              >
                <X />
              </button>
            </h2>
            {tab === "Appearance" && (
              <>
                <button
                  onClick={() => {
                    ref.current?.close();
                    window.dispatchEvent(new Event("kinet-tour"));
                  }}
                >
                  Replay tutorial
                </button>
                <div className="themes">
                  {["dark", "light"].map((t) => (
                    <button
                      key={t}
                      className={t}
                      aria-pressed={(localStorage.theme || "light") === t}
                      onClick={() => update("theme", t)}
                    >
                      <div>
                        <i />
                        <i />
                        <i />
                      </div>
                      <span>
                        {t === "dark" ? "Dark" : "Light"}
                        {(localStorage.theme || "light") === t && <Check />}
                      </span>
                    </button>
                  ))}
                </div>
                {choice(
                  "Interface zoom",
                  "uiZoom",
                  "1",
                  Object.fromEntries(
                    Array.from({ length: 16 }, (_, i) => [
                      (70 + i * 5) / 100,
                      70 + i * 5 + "%",
                    ]),
                  ),
                )}
                {choice(
                  "Code size",
                  "codeSize",
                  "14",
                  Object.fromEntries(
                    [12, 13, 14, 15, 16, 18, 20].map((n) => [n, n + " px"]),
                  ),
                )}
                {toggle("Open Projects on startup", "startHome", "yes", "no")}
              </>
            )}
            {tab === "Studio" && (
              <>
                {toggle("Canvas grid")}
                {toggle("Snap to centre")}
                {toggle("Loop playback")}
                {desktop && (
                  <>
                    <h3>Workspace</h3>
                    <button title={root} onClick={showFolder}>
                      <FolderOpen />
                      Open folder
                    </button>
                  </>
                )}
              </>
            )}
            {tab === "Rendering" && (
              <>
                {choice("Renderer", "renderer", "gx", {
                  gx: "ManimGX · Rust GPU",
                  take: "ManimGX · Pre-record",
                  ce: "Manim Community",
                })}
                <p>
                  Rust GPU renders as Python prepares frames. Pre-record
                  compiles the whole scene before playback. Use Manim Community
                  for LaTeX symbol parts or CE-specific imports.
                </p>
                {localStorage.renderer === "take" &&
                  choice("Video encoder", "encoder", "libx264", {
                    libx264: "CPU · x264",
                    h264_nvenc: "NVIDIA NVENC",
                    h264_amf: "AMD AMF",
                    h264_videotoolbox: "Apple VideoToolbox",
                  })}
                <h3>Preview</h3>
                {choice("Resolution", "defaultQuality", "l", quality)}
                {choice("Frame rate", "defaultRate", "30", fps)}
                <h3>Trim and sequence</h3>
                {choice("Resolution", "outputQuality", "h", quality)}
                {choice("Frame rate", "outputRate", "60", fps)}
              </>
            )}
            {tab === "Python" && (
              <>
                {toggle(
                  "Secure mode · confirm Python execution",
                  "confirmPython",
                )}
                <p>
                  Python can access your files and network. Only run projects
                  you trust.
                </p>
              </>
            )}
            {tab === "Updates" && (
              <>
                <h3>Installed components</h3>
                {Object.entries({
                  Kinet: "2.3.5",
                  Python: "3.13.12 / 3.12.10",
                  ManimGX: "0.1.1",
                  Manim: "0.22.1",
                  FFmpeg: "9.0.2",
                  TinyTeX: "TeX Live 2026",
                  dvisvgm: "3.6",
                }).map(([k, v]) => (
                  <label key={k}>
                    {k}
                    <small>{v}</small>
                  </label>
                ))}
                {desktop && (
                  <button
                    className="blue"
                    onClick={() =>
                      invoke("choose_update").catch((e) => notice(String(e)))
                    }
                  >
                    Install bundle update…
                  </button>
                )}
              </>
            )}
          </section>
        </div>
      </dialog>
    </>
  );
}
