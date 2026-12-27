import { python } from "@codemirror/lang-python";
import { EditorView } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { pythonLanguage } from "@codemirror/lang-python";
import { completeFromList, snippetCompletion } from "@codemirror/autocomplete";
import { indentUnit } from "@codemirror/language";
const manim = completeFromList([
  ..."Scene ThreeDScene MovingCameraScene MathTex Tex Text Dot Line Polygon Circle Square Rectangle Arrow VGroup Axes NumberPlane ValueTracker always_redraw Create Write FadeIn FadeOut Transform ReplacementTransform Rotate LaggedStart AnimationGroup UP DOWN RIGHT LEFT ORIGIN BLUE TEAL RED YELLOW GREEN WHITE"
    .split(" ")
    .map((label) => ({ label, type: "class", detail: "Manim" })),
  snippetCompletion("self.play(${animation}, run_time=${1})", {
    label: "play",
    detail: "Animate",
  }),
  snippetCompletion("self.wait(${1})", { label: "wait", detail: "Hold" }),
  snippetCompletion("self.add(${object})", {
    label: "add",
    detail: "Show object",
  }),
]);
export const extensions = [
  indentUnit.of("    "),
  pythonLanguage.data.of({ autocomplete: manim }),
  python(),
  EditorView.theme(
    {
      "&": { height: "100%", backgroundColor: "#121318", color: "#dbdeeb" },
      ".cm-scroller": {
        fontFamily: '"JetBrains Mono Variable", monospace',
        fontSize: "var(--codeSize,14px)",
        lineHeight: "1.85",
        overflow: "auto",
      },
      ".cm-gutters": {
        background: "#121318",
        border: "none",
        color: "#616573",
        paddingRight: "10px",
      },
      ".cm-lineNumbers .cm-gutterElement": { paddingLeft: "15px" },
      ".cm-content": {
        paddingTop: "15px",
        paddingBottom: "80px",
        caretColor: "#b9adff",
      },
      ".cm-activeLine,.cm-activeLineGutter": { background: "#1c1d26" },
      ".cm-activeLineGutter": { color: "#cdcadf" },
      "&.cm-focused": { outline: "none" },
      "&.cm-focused .cm-selectionBackground,.cm-selectionBackground": {
        background: "#423e67!important",
      },
      ".cm-cursor": { borderLeftColor: "#fff" },
      ".cm-tooltip": { background: "#272936", color: "#fff" },
    },
    { dark: true },
  ),
  syntaxHighlighting(
    HighlightStyle.define([
      { tag: t.keyword, color: "var(--syntax-keyword,#c49afa)" },
      {
        tag: [t.string, t.special(t.string)],
        color: "var(--syntax-string,#92d6b5)",
      },
      { tag: t.comment, color: "#81899a", fontStyle: "italic" },
      { tag: t.number, color: "var(--syntax-number,#ffb981)" },
      {
        tag: [t.definition(t.variableName), t.className, t.typeName],
        color: "var(--syntax-type,#7acafa)",
      },
      {
        tag: [t.propertyName, t.function(t.variableName)],
        color: "var(--syntax-type,#92baff)",
      },
      { tag: t.self, color: "var(--syntax-keyword,#f3a1aa)" },
      { tag: t.operator, color: "var(--syntax-keyword,#cebafb)" },
    ]),
  ),
];
