import CodeMirror, { type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { extensions } from "./pythonEditor";
import { useRef, useState, useEffect } from "react";
import { Braces, Clipboard, X } from "lucide-react";
import { notice } from "./dialog";
import { changeMath, tween } from "./mathTimeline";
import { checkMath } from "./maths";
import { layer, type Layer } from "./motion";
export const constructors = [
  'MathTex(r"x^2")',
  "Vector([3, 2, 0])",
  "Axes(x_range=[-5,5,1], y_range=[-3,3,1])",
  'Text("Label")',
  "Circle()",
  "Square()",
  "Triangle()",
];
export function literal(s: string) {
  const input = s.trim();
  const f = input.match(/^MathTex\(r"([^"]+)"\)$/);
  const v = input.match(
    /^Vector\(\[\s*([+-]?[\d.]+)\s*,\s*([+-]?[\d.]+)\s*,\s*0\s*\]\)$/,
  );
  const a = input
    .replace(/\s+/g, "")
    .match(/^Axes\(x_range=\[-([\d.]+),\1,1\],y_range=\[-([\d.]+),\2,1\]\)$/);
  const t = input.match(/^Text\(("(?:[^"\\]|\\.)*")\)$/);
  const shape = input.match(/^(Circle|Square|Triangle)\(\)$/)?.[1];
  if (!f && !v && !a && !t && !shape)
    throw Error("Use a constructor shown in the palette.");
  const kind: Layer["kind"] = f
    ? "Equation"
    : v
      ? "Vector"
      : a
        ? "Axes"
        : t
          ? "Text"
          : shape === "Square"
            ? "Box"
            : shape === "Triangle"
              ? "Triangle"
              : "Circle";
  const l = layer(
    kind,
    f || t ? "#fffaff" : "#6ce2db",
    640,
    360,
    a ? 680 : v || f ? 360 : 180,
  );
  if (f) l.math = { formula: f[1] };
  if (v || a) {
    const pair = (v || a)!;
    l.math = { horizontal: Number(pair[1]), vertical: Number(pair[2]) };
  }
  if (t) {
    l.name = JSON.parse(t[1]);
    if (!l.name.trim() || l.name.length > 80)
      throw Error("Use 1–80 characters.");
  }
  checkMath(kind, l.math);
  return l;
}
function statement(l: Layer, frame: number) {
  const m = l.math && tween(l, frame).m;
  switch (l.kind) {
    case "Equation":
      return 'MathTex(r"' + m!.formula + '")';
    case "Text":
      return "Text(" + JSON.stringify(l.name) + ")";
    case "Vector":
      return "Vector([" + m!.horizontal + ", " + m!.vertical + ", 0])";
    case "Axes":
      return (
        "Axes(x_range=[-" +
        m!.horizontal +
        "," +
        m!.horizontal +
        ",1], y_range=[-" +
        m!.vertical +
        "," +
        m!.vertical +
        ",1])"
      );
    case "Circle":
    case "Triangle":
      return l.kind + "()";
    case "Box":
      return "Square()";
    default:
      return "";
  }
}
import { boundaries } from "./boundaries";
export function CodeDock({
  board,
  bindings,
  seek,
  close,
  source,
  sync,
  editSource,
  active,
  frame,
  animate,
  save,
  add,
}: {
  board: import("./motion").Board;
  bindings?: import("./translation").SceneMap["plan"]["bindings"];
  seek: (id: string, frame: number) => void;
  close: () => void;
  source: string;
  sync: string;
  editSource: (source: string) => void;
  active?: Layer;
  frame: number;
  animate: boolean;
  save: (l: Layer) => void;
  add: (l: Layer) => void;
}) {
  const [draft, set] = useState<string>();
  useEffect(() => set(undefined), [active?.id]);
  const editor = useRef<ReactCodeMirrorRef>(null);
  const code = active ? statement(active, frame) : "";
  const value = draft ?? code;
  function apply() {
    try {
      const parsed = literal(value);
      if (active?.kind === parsed.kind) {
        if (parsed.math) save(changeMath(active, frame, parsed.math, animate));
        else if (parsed.kind === "Text") save({ ...active, name: parsed.name });
      } else add(parsed);
      set(undefined);
    } catch (e) {
      notice((e as Error).message);
    }
  }
  return (
    <aside className="sourcePane">
      <section>
        <strong>
          <Braces size={15} /> Python
          <button
            style={{ marginLeft: "auto" }}
            title="Close code"
            onClick={close}
          >
            <X />
          </button>
        </strong>

        <div className="dockApply">
          Constructor
          <button disabled={!draft} onClick={apply}>
            Apply
          </button>
        </div>
        <textarea
          spellCheck={false}
          placeholder="Manim constructor for the selected object"
          aria-label="Manim constructor"
          value={value}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              apply();
            }
            if (e.key === "Escape") set(undefined);
          }}
        />
      </section>
      <div className="codeTitle">
        <button
          title="Jump to the selected Python line’s animation"
          onClick={() => {
            const view = editor.current?.view;
            if (!view) return;
            const line =
              view.state.doc.lineAt(view.state.selection.main.head).number - 1;
            const targets = boundaries(board, source, bindings);
            const target = targets.sort(
              (a, b) => Math.abs(a.line - line) - Math.abs(b.line - line),
            )[0];
            if (target) {
              const pos = view.state.doc.line(target.line + 1);
              view.dispatch({
                selection: { anchor: pos.from, head: pos.to },
                scrollIntoView: true,
              });
            }
            if (target) seek(target.id, target.frame);
            else
              notice(
                "Select a keyframe, constructor or mapped animation line.",
              );
          }}
        >
          Jump to key
        </button>
        <strong title={sync}>{sync}</strong>
        <button
          title="Copy full source"
          onClick={async () => {
            await navigator.clipboard.writeText(source);
            notice("Python copied");
          }}
        >
          <Clipboard />
        </button>
      </div>
      <CodeMirror
        ref={editor}
        className="sceneSource"
        aria-label="Scene Python"
        extensions={extensions}
        value={source}
        onChange={editSource}
        height="100%"
      />
    </aside>
  );
}
