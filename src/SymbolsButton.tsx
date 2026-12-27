import { lazy, Suspense, useState } from "react";
import { createPortal } from "react-dom";
const Composer = lazy(() => import("./Composer"));
export function SymbolsButton({
  initial = "",
  save,
}: {
  initial?: string;
  save: (formula: string) => void;
}) {
  const [open, set] = useState(false);
  return (
    <>
      <button title="Equation editor" onClick={() => set(true)}>
        ∑ Symbols
      </button>
      {open &&
        createPortal(
          <Suspense fallback={<div className="shade">Loading symbols…</div>}>
            <Composer
              initial={initial}
              finish={(v) => {
                set(false);
                if (v) save(v);
              }}
            />
          </Suspense>,
          document.body,
        )}
    </>
  );
}
