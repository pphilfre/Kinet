import { useState, useEffect, useRef } from "react";
import { Clapperboard, ChartSpline, CodeXml, Film } from "lucide-react";
const tour = [
  [
    Clapperboard,
    "Place an object",
    "Move the dot with the slider. In Design, drag an object on the artboard to change its position.",
  ],
  [
    ChartSpline,
    "Set a keyframe",
    "Scrub between the two diamonds. In Animation, move the playhead and edit a property to add a key.",
  ],
  [
    CodeXml,
    "See the Python",
    "Change the distance and watch the Python update. Open Code in a project to edit the scene directly.",
  ],
  [
    Film,
    "Preview and export",
    "Run preview renders the scene locally. Use Export to save a video or combine clips.",
  ],
] as const;
export function Tutorial() {
  const ref = useRef<HTMLDialogElement>(null);
  const [step, move] = useState(0);
  const [amount, adjust] = useState(60);
  const [secure, setSecure] = useState(localStorage.confirmPython === "on");
  const [Icon, title, body] = tour[step];
  function finish() {
    localStorage.confirmPython = secure ? "on" : "off";
    localStorage.kinetTour = "1";
    ref.current?.close();
  }
  useEffect(() => {
    function start() {
      setSecure(localStorage.confirmPython === "on");
      move(0);
      ref.current?.showModal();
    }
    if (!localStorage.kinetTour) start();
    window.addEventListener("kinet-tour", start);
    return () => window.removeEventListener("kinet-tour", start);
  }, []);
  return (
    <dialog
      ref={ref}
      className="tourWindow"
      onCancel={(e) => {
        e.preventDefault();
        finish();
      }}
    >
      <div>
        <Icon size={24} />
        <strong>
          Kinet · {step + 1} of {tour.length}
        </strong>
        <button onClick={finish}>Skip tour</button>
      </div>
      <h2>{title}</h2>
      <p>{body}</p>
      <section className="tourDemo">
        {step === 2 ? (
          <code>
            self.play(dot.animate.shift(RIGHT * {(amount / 20).toFixed(1)}))
          </code>
        ) : (
          <svg viewBox="0 0 440 110">
            <path d="M40 55H400" stroke="#6b8292" strokeDasharray="4 4" />
            {[40, 400].map((x) => (
              <path key={x} d={"M" + x + " 46l9 9-9 9-9-9z"} fill="#9eb2cb" />
            ))}
            <circle cx={40 + amount * 3.6} cy={55} r="16" fill="#4ade90" />
          </svg>
        )}
        <input
          aria-label="Practice timeline"
          type="range"
          min="0"
          max="100"
          value={amount}
          onChange={(e) => adjust(+e.target.value)}
        />
      </section>
      {step === tour.length - 1 && (
        <>
          <label>
            <input
              type="checkbox"
              checked={secure}
              onChange={(e) => setSecure(e.target.checked)}
            />{" "}
            Secure mode
          </label>
          <small>
            Ask for confirmation before running Python. With this off, Render
            runs immediately. Python has access to your files and network. Only
            run projects you trust.
          </small>
        </>
      )}
      <div>
        {step > 0 && <button onClick={() => move(step - 1)}>Back</button>}
        <button
          className="go"
          onClick={() => (step === tour.length - 1 ? finish() : move(step + 1))}
        >
          {step === tour.length - 1 ? "Get started" : "Next"}
        </button>
      </div>
    </dialog>
  );
}
