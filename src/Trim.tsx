import { useEffect, useRef, useState } from "react";
import { Play, X } from "lucide-react";
export function Trim({
  url,
  name,
  close,
  save,
}: {
  url: string;
  name: string;
  close: () => void;
  save: (range: [number, number]) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    vid = useRef<HTMLVideoElement>(null);
  const [duration, length] = useState(0),
    [start, from] = useState(0),
    [end, to] = useState(0);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  function move(t: number) {
    const v = vid.current!;
    v.pause();
    v.currentTime = t;
  }
  return (
    <dialog ref={ref} onCancel={close} className="prompt trim">
      <h2>
        Trim {name}
        <button title="Close" onClick={close}>
          <X />
        </button>
      </h2>
      <video
        src={url}
        ref={vid}
        onLoadedMetadata={(e) => {
          length(e.currentTarget.duration);
          to(e.currentTarget.duration);
        }}
        onTimeUpdate={(e) => {
          if (!e.currentTarget.paused && e.currentTarget.currentTime >= end)
            e.currentTarget.pause();
        }}
      />
      <label>
        In · {start.toFixed(2)} s
        <input
          aria-label="In"
          type="range"
          min="0"
          max={duration}
          step=".01"
          value={start}
          onChange={(e) => {
            const n = Math.max(0, Math.min(end - 0.1, +e.target.value));
            from(n);
            move(n);
          }}
        />
      </label>
      <label>
        Out · {end.toFixed(2)} s
        <input
          aria-label="Out"
          type="range"
          min="0"
          max={duration}
          step=".01"
          value={end}
          onChange={(e) => {
            const n = Math.min(
              duration,
              Math.max(start + 0.1, +e.target.value),
            );
            to(n);
            move(n);
          }}
        />
      </label>
      <div className="line">
        <button
          onClick={() => {
            move(start);
            void vid.current!.play();
          }}
        >
          <Play />
          {(end - start).toFixed(2)} s
        </button>
        <div className="push" />
        <button onClick={close}>Cancel</button>
        <button
          className="accept"
          disabled={end - start < 0.05}
          onClick={() => save([start, end])}
        >
          Save new clip
        </button>
      </div>
    </dialog>
  );
}
