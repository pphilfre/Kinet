import { selectEngine } from "./renderer";
import { lazy, Suspense, useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import { desktop } from "./desktop";
import defaults from "./catalogue.json";
import {
  X,
  RefreshCw,
  Download,
  Power,
  Trash2,
  Check,
  Settings2,
  Search,
  ChevronRight,
} from "lucide-react";

const Readme = lazy(() => import("./PluginReadme"));
type Package = {
  name: string;
  version: string;
  author?: string | null;
  summary?: string;
  managed?: boolean;
  disabled?: boolean;
  legacy?: boolean;
  requires?: string[];
};
type Inventory = { python: string; packages: Record<string, Package> };
export const canonical = (name: string) =>
  name.toLowerCase().replace(/[-_.]+/g, "-");
async function read(action: string, python: string) {
  const data = desktop
    ? JSON.parse(
        await invoke<string>("manage_plugins", { python, action, name: "" }),
      )
    : await (
        await fetch("/api/render/" + action, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Kinet": "reviewed",
          },
          body: "{}",
        })
      ).json();
  if (data.error) throw Error(data.error);
  return data;
}
function merge(rows: Package[]) {
  const items = new Map<string, Package>(
    defaults.map((p) => [canonical(p.name), p]),
  );
  for (const p of rows) {
    const key = canonical(p.name);
    const current = items.get(key);
    if (
      !current ||
      p.version.localeCompare(current.version, undefined, { numeric: true }) >=
        0
    )
      items.set(key, { ...current, ...p });
  }
  return Array.from(items.values());
}
function cached(): Package[] {
  try {
    return merge(JSON.parse(localStorage.pluginCatalogue) || []);
  } catch {
    return defaults;
  }
}
export function Plugins({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [python, setPython] = useState(
    desktop
      ? localStorage.renderer === "ce"
        ? localStorage.cePython || ""
        : "gx"
      : "",
  );
  const [selected, select] = useState("");
  const [settings, configure] = useState(false);
  const [query, search] = useState("");
  const [installed, filter] = useState(false);
  const [catalogue, setCatalogue] = useState<Package[]>(cached);
  const [env, setEnv] = useState<Inventory>();
  const [log, report] = useState("");
  const [busy, setBusy] = useState(true);
  const [pending, review] = useState<{ action: string; name: string }>();
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    let valid = true;
    setBusy(true);
    setEnv(undefined);
    read("inventory", python)
      .then((data) => {
        if (valid) setEnv(data);
      })
      .catch((e) => {
        if (valid) report(String(e));
      })
      .finally(() => {
        if (valid) setBusy(false);
      });
    return () => {
      valid = false;
    };
  }, [python]);
  const packages = env?.packages ?? {};
  const activeRuntime =
    localStorage.renderer === "ce" ? localStorage.cePython || "" : "gx";
  const gx = python === "gx";
  const custom = !!python && !gx;
  const writable = !!(
    desktop &&
    packages.pip &&
    (gx ? packages.manimgx : packages.manim)
  );
  const extras = Object.values(packages).filter(
    (p) =>
      (custom || !desktop || p.managed) &&
      !["manim", "manimpango", "pip", "manimgx"].includes(canonical(p.name)),
  );
  async function run(action: string, name = "") {
    setBusy(true);
    report("");
    review(undefined);
    try {
      if (action === "choose") {
        const path = await invoke<string | null>("choose_python");
        if (path) {
          review(undefined);
          setPython(path);
        }
      } else if (action === "catalogue") {
        const data = await read(action, "");
        if (!Array.isArray(data) || !data.length)
          throw Error("Directory unavailable. Showing the saved catalogue.");
        localStorage.pluginCatalogue = JSON.stringify(data);
        setCatalogue(merge(data));
        report("Community directory refreshed.");
      } else {
        const result = await invoke<string>("manage_plugins", {
          python,
          action,
          name,
        });
        if (
          ["install", "download", "remove", "enable", "disable"].includes(
            action,
          ) &&
          result !== "Cancelled"
        ) {
          localStorage.pluginRevision = crypto.randomUUID();
          window.dispatchEvent(
            new CustomEvent("preferences", { detail: "plugins" }),
          );
        }
        report(result);
        setEnv(await read("inventory", python));
      }
    } catch (e) {
      report(String(e));
    } finally {
      setBusy(false);
    }
  }
  const rows = (installed ? extras : catalogue).filter((p) =>
    [p.name, p.author, p.summary]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const item = rows.find((p) => canonical(p.name) === selected) || rows[0];
  const key = item ? canonical(item.name) : "";
  const current = packages[key];
  const locked = busy || !writable || !!pending;
  const hint: Record<string, string> = {
    chanim: "Chanim needs CE TeX templates. Select CE to install.",
    "manim-slides":
      "Slides needs CE’s renderer and file writer. Select CE to install.",
    "manim-circuit":
      "Circuit requires Python below 3.13. Select CE to install.",
    "manim-chemistry":
      "GX supports 2D diagrams with plain labels. Use CE for 3D orbitals and styled text.",
    "manim-voiceover":
      "Voice services may need additional packages or credentials.",
    "manim-astronomy": "Import with from manim_Astronomy import Star, Planet.",
  };
  const incompatible: Record<string, string> = {
    "manim-physics": "Physics 0.4.0 requires Manim 0.18 and Python below 3.13.",
    "manim-data-structures":
      "This release needs Python below 3.11. Try manim-dsa for current Python.",
    "manim-svg-animations": "This release requires Manim 0.17.",
    "manim-editor": "This release requires Manim 0.13.",
    "manim-gearbox": "Gearbox 0.2.4 requires Python below 3.11.",
  };
  const knownRelease = defaults.some(
    (p) => canonical(p.name) === key && p.version === item?.version,
  );
  const blocked =
    knownRelease &&
    !custom &&
    desktop &&
    (incompatible[key] ||
      (gx &&
        ["manim-slides", "manim-circuit", "chanim"].includes(key) &&
        hint[key]));
  const note =
    blocked ||
    ((gx || key === "manim-voiceover" || key === "manim-astronomy") &&
      hint[key]);
  const switchTab = (installed: boolean) => {
    review(undefined);
    filter(installed);
    select("");
    search("");
    report("");
  };
  const choose = (target: string) => {
    review(undefined);
    report("");
    setPython(target);
  };
  return createPortal(
    <dialog className="pluginWindow" ref={ref} onClose={close}>
      <header>
        <h2>Plugins</h2>
        {desktop && (
          <div className="environment">
            <button
              disabled={busy}
              aria-pressed={gx}
              onClick={() => choose("gx")}
            >
              ManimGX
            </button>
            <button
              disabled={busy}
              aria-pressed={!python}
              onClick={() => choose("")}
            >
              Manim CE
            </button>
          </div>
        )}
        <small>
          {custom ? "Custom · " : gx ? "Rust · " : ""}
          {env ? "Python " + env.python : ""}
        </small>
        <span className="spacer" />
        {desktop &&
          (activeRuntime === python ? (
            <small className="runtimeActive">Active renderer</small>
          ) : (
            <button
              disabled={busy || !(gx ? packages.manimgx : packages.manim)}
              onClick={() => {
                if (custom) localStorage.cePython = python;
                else if (!gx) localStorage.removeItem("cePython");
                selectEngine(gx ? "gx" : "ce");
                report(
                  gx
                    ? "Using ManimGX for renders."
                    : "Using this environment for CE renders.",
                );
              }}
            >
              Use for renders
            </button>
          ))}
        {desktop && (
          <button
            title="Environment settings"
            aria-pressed={settings}
            onClick={() => configure(!settings)}
          >
            <Settings2 />
          </button>
        )}
        <button aria-label="Close plugins" onClick={close}>
          <X />
        </button>
      </header>
      {settings && desktop && (
        <section className="pluginSettings">
          <small>
            {custom ? python : gx ? "Bundled ManimGX" : "Bundled Manim CE"} ·{" "}
            {writable ? "Ready" : "Checking environment"}
          </small>
          <div>
            <button disabled={busy} onClick={() => run("choose")}>
              Choose Python…
            </button>
            {custom && (
              <>
                <button
                  disabled={busy}
                  onClick={() => {
                    review(undefined);
                    setPython("");
                    localStorage.removeItem("cePython");
                    report("Bundled CE restored.");
                  }}
                >
                  Reset
                </button>
                <button
                  disabled={busy || !writable}
                  onClick={() => run("check")}
                >
                  Check dependencies
                </button>
                <button
                  disabled={busy || !writable}
                  onClick={() => run("install")}
                >
                  Install wheel + dependencies…
                </button>
              </>
            )}
          </div>
        </section>
      )}
      <nav>
        <button aria-pressed={!installed} onClick={() => switchTab(false)}>
          Community
        </button>
        <button aria-pressed={installed} onClick={() => switchTab(true)}>
          Installed · {extras.length}
        </button>
        <label>
          <Search />
          <input
            aria-label="Search plugins"
            placeholder="Search plugins"
            value={query}
            onChange={(e) => {
              review(undefined);
              search(e.target.value);
            }}
          />
        </label>
        <button
          disabled={busy}
          title="Refresh community catalogue"
          onClick={() => run("catalogue")}
        >
          <RefreshCw />
        </button>
      </nav>
      <div className="pluginSplit">
        <div className="pluginList" aria-label="Packages">
          {rows.map((p) => {
            const id = canonical(p.name),
              local = packages[id];
            return (
              <button
                key={id}
                aria-pressed={id === key}
                onClick={() => {
                  review(undefined);
                  select(id);
                  report("");
                }}
              >
                <span>
                  <strong>{p.name}</strong>
                  <small>
                    {local
                      ? (local.disabled ? "Disabled" : "Installed") +
                        " · " +
                        local.version
                      : p.version}
                  </small>
                </span>
                {local ? (
                  local.disabled ? (
                    <Power />
                  ) : (
                    <Check className="enabled" />
                  )
                ) : (
                  <ChevronRight />
                )}
              </button>
            );
          })}
          {!rows.length && !busy && (
            <p>{query ? "No matches." : "No plugins installed."}</p>
          )}
        </div>
        {item ? (
          <div className="pluginDetail" key={key + item.version}>
            <div className="pluginTitle">
              <h3>{item.name}</h3>
              <small>
                {item.version}
                {item.author && " · " + item.author}
              </small>
              <div className="pluginActions">
                {current && current.managed && !current.legacy && (
                  <button
                    className="togglePlugin"
                    disabled={locked}
                    aria-pressed={!current.disabled}
                    onClick={() =>
                      run(current.disabled ? "enable" : "disable", current.name)
                    }
                  >
                    <Power />
                    {current.disabled ? "Enable" : "Disable"}
                  </button>
                )}
                {current?.legacy && (
                  <button
                    disabled={locked}
                    onClick={() =>
                      review({
                        action: "download",
                        name: current.name + "==" + current.version,
                      })
                    }
                  >
                    Repair
                  </button>
                )}
                {current ? (
                  <button
                    className="removePlugin"
                    disabled={locked || (!custom && !current.managed)}
                    onClick={() =>
                      review({ action: "remove", name: current.name })
                    }
                  >
                    <Trash2 />
                    Remove
                  </button>
                ) : (
                  <button
                    className="installPlugin"
                    disabled={locked || !!blocked}
                    onClick={() =>
                      review({
                        action: "download",
                        name: item.name + "==" + item.version,
                      })
                    }
                  >
                    <Download />
                    Install
                  </button>
                )}
                {!desktop && <small>Install in the Windows app</small>}
              </div>
              {note && <small className="pluginNote">{note}</small>}
            </div>
            <article className="readme">
              <Suspense fallback={<p>Loading description…</p>}>
                <Readme name={item.name} version={item.version} />
              </Suspense>
            </article>
          </div>
        ) : (
          <div className="pluginEmpty">
            {busy
              ? "Loading plugins…"
              : query
                ? "Try a different search."
                : "Browse Community to find plugins."}
          </div>
        )}
      </div>
      {pending && (
        <section>
          <strong>
            {pending.action === "remove" ? "Remove" : "Install from PyPI"}{" "}
            {pending.name}?
          </strong>
          <p>
            Changes apply to {gx ? "bundled ManimGX" : python || "bundled CE"}.
            Plugins can execute Python. Only install trusted packages.
            {pending.action !== "remove" &&
              "Required wheels will be installed from PyPI."}{" "}
            {gx && "Plugins using CE-only APIs may need the CE environment."}
          </p>
          <button onClick={() => review(undefined)}>Cancel</button>
          <button
            className={
              pending.action === "remove" ? "removePlugin" : "installPlugin"
            }
            disabled={busy}
            onClick={() => run(pending.action, pending.name)}
          >
            Confirm
          </button>
        </section>
      )}
      {(busy || log) && (
        <details className="downloadLog">
          <summary>{busy ? "Downloading..." : "Download log"}</summary>
          <pre role="status">{busy ? "Working…" : log}</pre>
        </details>
      )}
    </dialog>,
    document.body,
  );
}
