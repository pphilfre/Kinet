import { useEffect, useRef, useState } from "react";
import { MathfieldElement } from "mathlive";
import "mathlive/fonts.css";
import { checkMath } from "./maths";
MathfieldElement.fontsDirectory = null;
MathfieldElement.soundsDirectory = null;
const symbols = [
  ["a/b", "\\frac{#@}{#?}"],
  ["√", "\\sqrt{#@}"],
  ["x²", "^{2}"],
  ["xⁿ", "^{#?}"],
  ["xₙ", "_{#?}"],
  ["∫", "\\int_{#?}^{#?}"],
  ["∑", "\\sum_{#?}^{#?}"],
  ["π", "\\pi"],
  ["θ", "\\theta"],
  ["Δ", "\\Delta"],
  ["∞", "\\infty"],
  ["±", "\\pm"],
  ["≤", "\\le"],
  ["≥", "\\ge"],
  ["≠", "\\neq"],
  ["×", "\\times"],
];
export default function Composer({
  initial,
  finish,
}: {
  initial: string;
  finish: (tex?: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    field = useRef<MathfieldElement | null>(null);
  const [error, set] = useState("");
  useEffect(() => {
    const el = new MathfieldElement();
    field.current = el;
    el.mathVirtualKeyboardPolicy = "manual";
    el.value = initial;
    el.setAttribute("aria-label", "Equation");
    const dialog = host.current!.closest("dialog")!;
    host.current!.append(el);
    dialog.showModal();
    el.focus();
    return () => {
      el.remove();
      dialog.close();
    };
  }, []);
  function apply() {
    const formula = field.current!.value.trim();
    try {
      checkMath("Equation", { formula });
      finish(formula);
    } catch (e) {
      set((e as Error).message);
    }
  }
  return (
    <dialog
      className="composer"
      onCancel={() => finish()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") {
          e.preventDefault();
          apply();
        }
      }}
    >
      <h2>Equation editor</h2>
      <div className="symbolsPad">
        {symbols.map(([label, tex]) => (
          <button
            key={label}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              field.current?.insert(tex);
              field.current?.focus();
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div ref={host} />
      {error && <p className="warning">{error}</p>}
      <div className="dialogActions">
        <button onClick={() => finish()}>Cancel</button>
        <button className="accentBtn" onClick={apply}>
          Apply equation
        </button>
      </div>
    </dialog>
  );
}
