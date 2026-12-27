import { Cpu } from "lucide-react";

import type { PythonControl } from "./translation";

import { selectEngine } from "./renderer";
export function RendererSwitch({
  engine,
  forced,
  busy,
}: {
  engine: string;
  forced: boolean;
  busy: boolean;
}) {
  const ce = engine === "ce";
  return (
    <div className="rendererSwitch" role="group" aria-label="Render engine">
      <button
        type="button"
        disabled={busy || forced}
        aria-pressed={!ce}
        title={
          forced
            ? "Tagged formulas require Manim CE"
            : "Render with ManimGX on the Rust GPU"
        }
        onClick={() =>
          selectEngine(
            ce && localStorage.lastGX === "take"
              ? "take"
              : engine === "take"
                ? "take"
                : "gx",
          )
        }
      >
        <Cpu />
        ManimGX <small>{engine === "take" ? "Take" : "Rust"}</small>
      </button>
      <button
        type="button"
        disabled={busy}
        aria-pressed={ce}
        title={
          forced
            ? "Tagged formulas require Manim CE"
            : localStorage.cePython || "Render with bundled Manim Community"
        }
        onClick={() => selectEngine("ce")}
      >
        Manim CE
      </button>
    </div>
  );
}

type Control = PythonControl;
export function PluginFields({
  controls,
  change,
}: {
  controls: Control[];
  change: (control: Control, value: string) => void;
}) {
  const groups = new Map<string, Control[]>();
  for (const input of controls) {
    const entries = groups.get(input.group) ?? [];
    entries.push(input);
    groups.set(input.group, entries);
  }
  return (
    <div className="designControls pluginFields">
      {[...groups].map(([name, items]) => (
        <details open key={name}>
          <summary>
            {name
              .replace(/([a-z])([A-Z]|[0-9]D)/g, "$1 $2")
              .replace(/(\dD)([A-Z])/g, "$1 $2")}
          </summary>
          {items.map((p, i) => (
            <label key={p.name + i}>
              <span>{p.name}</span>
              <input
                key={String(p.value)}
                type={typeof p.value === "string" ? "color" : "number"}
                step="any"
                min={p.name === "Run time (s)" ? 0.001 : undefined}
                placeholder={p.insertDuration ? "Auto" : undefined}

                defaultValue={p.insertDuration ? "" : p.value}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                  if (e.key === "Escape") {
                    e.currentTarget.value = p.insertDuration
                      ? ""
                      : String(p.value);
                    e.currentTarget.blur();
                  }
                }}
                onBlur={(e) => {
                  const input = e.currentTarget;
                  if (
                    input.value === "" ||
                    !input.validity.valid ||
                    (typeof p.value === "number" &&
                      Math.abs(+input.value) > 1e7)
                  ) {
                    input.value = p.insertDuration ? "" : String(p.value);
                    return;
                  }
                  if (input.value !== String(p.value)) change(p, input.value);
                }}
              />
            </label>
          ))}
        </details>
      ))}
    </div>
  );
}
