import { useRef, useState } from "react";
import { plotTex, equation } from "./maths";
export function Formula({ value }: { value: string }) {
  try {
    return (
      <span
        className="formula"
        dangerouslySetInnerHTML={{ __html: equation(plotTex(value)) }}
      />
    );
  } catch {
    return <span>{value}</span>;
  }
}
export function FunctionField({
  value,
  change,
  commit,
}: {
  value: string;
  change: (v: string) => void;
  commit: () => void;
}) {
  const [editing, set] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  function insert(key: string) {
    const input = ref.current!;
    const start = input.selectionStart ?? value.length,
      end = input.selectionEnd ?? start;
    const left = key === "⌫" && start === end ? Math.max(0, start - 1) : start;
    const selection = value.slice(start, end);
    const text =
      key === "⌫"
        ? ""
        : key === "x²"
          ? "^2"
          : key === "π"
            ? "pi"
            : key === "√"
              ? "sqrt(" + selection + ")"
              : key.length > 1
                ? key + "(" + selection + ")"
                : key;
    const pos =
      left +
      text.length -
      Number(text.endsWith(")") && text.length > 1 && !selection);
    const next = value.slice(0, left) + text + value.slice(end);
    if (next.length <= 160) {
      change(next);
      requestAnimationFrame(() => input.setSelectionRange(pos, pos));
    }
  }
  return (
    <div className="functionField">
      <button
        type="button"
        title="Edit function"
        onClick={() => {
          set(true);
          requestAnimationFrame(() => ref.current?.focus());
        }}
      >
        f(x) = <Formula value={value} />
      </button>
      {editing && (
        <>
          <input
            ref={ref}
            aria-label="Function"
            value={value}
            maxLength={160}
            spellCheck={false}
            onChange={(e) => change(e.target.value)}
            onBlur={() => {
              commit();
              set(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") set(false);
            }}
          />
          <div
            className="mathPad"
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
          >
            {[
              "sin",
              "cos",
              "tan",
              "√",
              "x²",
              "^",
              "7",
              "8",
              "9",
              "(",
              ")",
              "/",
              "4",
              "5",
              "6",
              "x",
              "π",
              "*",
              "1",
              "2",
              "3",
              "+",
              "-",
              "⌫",
              "0",
              ".",
              "log",
              "exp",
              "abs",
              "Done",
            ].map((k) => (
              <button
                type="button"
                key={k}
                onClick={() => (k === "Done" ? ref.current?.blur() : insert(k))}
              >
                {k === "*" ? "×" : k === "/" ? "÷" : k}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
