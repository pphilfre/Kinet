import { extract, type Sprite } from "./capture";
import { tracebackLine } from "./boundaries";
import { prepareScene } from "./importScene";
import { invoke } from "@tauri-apps/api/core";
import {
  media as url,
  requestRender,
  progress,
  saveVideo,
  desktop,
} from "./desktop";
import { rates } from "./model";
import { context } from "./context";
import { Action } from "./Controls";
import { Trim } from "./Trim";
import { Scissors } from "lucide-react";
import { ask, notice } from "./dialog";
import {
  Undo2,
  Redo2,
  Copy,
  Trash2,
  Pencil,
  Square,
  ChevronRight,
} from "lucide-react";
import { useRef, useState, useEffect } from "react";
import {
  Play,
  Pause,
  Repeat,
  Maximize,
  SkipBack,
  SkipForward,
  Download,
  Clapperboard,
  Terminal,
  ChevronDown,
  Settings2,
  MonitorPlay,
  CheckCircle2,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import type { Source, Work } from "./model";
import { starter, scenes } from "./workspace";
const qualities = {
  l: ["480p", 60],
  m: ["720p", 60],
  h: ["1080p", 60],
  k: ["4K", 60],
} as const;
type Quality = keyof typeof qualities;
const time = (v: number) =>
  String(Math.floor(v / 60)).padStart(2, "0") +
  ":" +
  String(Math.floor(v % 60)).padStart(2, "0");
export type Movie = {
  fps?: number;
  url: string;
  source: string;
  scene: string;
  q: Quality;
};
const demo: Movie = {
  url: "/example.mp4",
  source: JSON.stringify(starter.files),
  scene: "Trapezoids",
  q: "m",
};
function Video({
  movie,
  auto,
  next,
}: {
  movie: Movie;
  auto: boolean;
  next: () => void;
}) {
  const el = useRef<HTMLVideoElement>(null);
  const [at, set] = useState(0),
    [length, duration] = useState(0),
    [playing, play] = useState(false),
    [loop, repeat] = useState(false);
  const rate = movie.fps || qualities[movie.q][1];
  function seek(v: number) {
    el.current!.pause();
    el.current!.currentTime = Math.min(length, Math.max(0, v));
    set(el.current!.currentTime);
  }
  return (
    <>
      <video
        ref={el}
        src={movie.url}
        autoPlay={auto}
        playsInline
        loop={loop}
        onLoadedMetadata={(e) => {
          duration(e.currentTarget.duration);
          if (!auto && movie.url === demo.url)
            e.currentTarget.currentTime = 6.4;
        }}
        onTimeUpdate={(e) => set(e.currentTarget.currentTime)}
        onPlay={() => play(true)}
        onPause={() => play(false)}
        onClick={() =>
          playing ? el.current?.pause() : void el.current?.play()
        }
        onEnded={next}
        onError={() => {
          duration(0);
          notice("This render is missing. Use Save clip to render a new copy.");
        }}
      />
      <input
        aria-label="Seek"
        className="seek"
        type="range"
        value={at}
        max={length || 1}
        step={1 / rate}
        onChange={(e) => seek(+e.target.value)}
        style={{
          background:
            "linear-gradient(to right,var(--accent) " +
            (100 * at) / (length || 1) +
            "%,#393b45 0)",
        }}
      />
      <div className="controls">
        <span>
          {time(at)}:{String(Math.floor(at * rate) % rate).padStart(2, "0")}{" "}
          <em>/ {time(length)}</em>
        </span>
        <div>
          <Action
            compact
            name="Previous frame"
            icon={<SkipBack />}
            onClick={() => seek(el.current!.currentTime - 1 / rate)}
          />
          <Action
            compact
            name={playing ? "Pause" : "Play"}
            className="play"
            icon={playing ? <Pause /> : <Play />}
            onClick={() =>
              playing ? el.current?.pause() : void el.current?.play()
            }
          />
          <Action
            compact
            name="Next frame"
            icon={<SkipForward />}
            onClick={() => seek(el.current!.currentTime + 1 / rate)}
          />
        </div>
        <div>
          <select
            aria-label="Playback speed"
            defaultValue="1"
            onChange={(e) => {
              el.current!.playbackRate = +e.target.value;
            }}
          >
            {[0.25, 0.5, 1, 1.5, 2].map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
          <Action
            compact
            name="Loop"
            active={loop}
            icon={<Repeat />}
            onClick={() => repeat(!loop)}
          />
          <Action
            compact
            name="Fullscreen"
            icon={<Maximize />}
            onClick={() => {
              el.current!.controls = true;
              void el.current!.requestFullscreen();
              document.addEventListener("fullscreenchange", function cleanup() {
                if (!document.fullscreenElement) {
                  if (el.current) el.current.controls = false;
                  document.removeEventListener("fullscreenchange", cleanup);
                }
              });
            }}
          />
        </div>
      </div>
    </>
  );
}

import {
  Plus,
  X,
  GripVertical,
  Layers,
  Film,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
type Clip = {
  id: string;
  scene: string;
  q: Quality;
  stamp: string;
  path?: string;
  label?: string;
  fps?: number;
};

export function engineFor(source: string) {
  return localStorage.renderer === "ce" ||
    source.includes("def tagged_formula(")
    ? "ce"
    : localStorage.renderer === "take"
      ? "take"
      : "gx";
}
export function stamp(text: string) {
  text =
    (localStorage.renderer || "gx") +
    (localStorage.cePython || "") +
    (localStorage.pluginRevision || "") +
    (localStorage.encoder || "") +
    text;
  let hash = 0;
  for (let i = 0; i < text.length; i++)
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return text.length + "-" + hash;
}
const sourceIsStarter = (w: Work) =>
  w.files.length === starter.files.length &&
  w.files.every(
    (f, i) =>
      f.path === starter.files[i].path && f.source === starter.files[i].source,
  );
const initial: Clip = {
  id: "demo",
  scene: demo.scene,
  q: "m",
  stamp: stamp(demo.source),
  path: "area.py",
  fps: 30,
};
export function Preview({
  armed,
  arm,
  snapshot,
  studioScene,
  chooseScene,
  exporting,
  request,
  report,
  acknowledge,
  background,
  status,
  project,
  work,
  file,
  children,
  blocked,
}: {
  armed: string;
  arm: (s: string) => void;
  snapshot?: {
    text: string;
    ids: string[];
    key: string;
    done: (key: string, map: Map<string, Sprite>) => void;
  };
  studioScene: string;
  chooseScene: (file: string, scene: string) => void;
  exporting: boolean;
  project: string;
  work: Work;
  file: Source;
  children: (library: React.ReactNode) => React.ReactNode;
  blocked: boolean;
  background: boolean;
  acknowledge: () => void;
  request: number;
  report: (r: {
    stamp?: string;
    path?: string;
    scene?: string;
    url?: string;
    clipId?: string;
    error?: string;
  }) => void;
  status: (running: boolean) => void;
}) {
  const key = "studio-clips:" + project;
  const [data, set] = useState<{ clips: Clip[]; order: string[] }>(() => {
    if (localStorage[key]) return JSON.parse(localStorage[key]);
    const prior = localStorage["render:" + project];
    const clips = sourceIsStarter(work) ? [initial] : [];
    if (prior) {
      const m: Movie = JSON.parse(prior);
      clips.unshift({
        id: m.url.split("/")[3],
        scene: m.scene,
        q: m.q,
        stamp: stamp(m.source),
      });
    }
    return {
      clips,
      order: project === "demo" && sourceIsStarter(work) ? ["demo"] : [],
    };
  });
  const { clips, order } = data;
  const [, refresh] = useState(0);
  const undo = useRef<(typeof data)[]>([]),
    redo = useRef<(typeof data)[]>([]);
  const [durations, measure] = useState<Record<string, number>>({});
  const [collapsed, collapse] = useState(!order.length);
  useEffect(() => collapse(!order.length), [!!order.length]);
  const [outputName, renameOutput] = useState(work.name);
  const filename = outputName.trim() || work.name;
  const duration = order.reduce((t, id) => t + (durations[id] || 0), 0);
  const [crf, setCrf] = useState(Number(localStorage.exportCrf || 17));
  const outputRate = Number(localStorage.outputRate || 60);
  const outputQuality = (localStorage.outputQuality || "h") as Quality;
  function step(back: boolean) {
    const from = back ? undo : redo,
      to = back ? redo : undo;
    const next = from.current.pop();
    if (next) {
      to.current.push(data);
      persist(next, false);
    }
  }
  function persist(next: typeof data, history = true) {
    if (next.order.length > 60) {
      notice("A sequence can contain up to 60 clips.");
      return;
    }
    if (history) {
      undo.current = [...undo.current.slice(-49), latest.current];
      redo.current = [];
    }
    if (desktop)
      for (const clip of next.clips)
        if (clip.id !== "demo" && !data.clips.some((c) => c.id === clip.id))
          void invoke("keep_clip", { id: clip.id }).catch((e) =>
            notice(String(e)),
          );
    localStorage[key] = JSON.stringify(next);
    latest.current = next;
    set(next);
  }
  const all = work.files.flatMap((f) =>
    scenes(f.source).map((name) => ({ name, file: f })),
  );
  const [q, quality] = useState<Quality>(localStorage.defaultQuality || "l"),
    [rate, setRate] = useState(Number(localStorage.defaultRate) || 30);
  const selectedScene =
    all.find((c) => c.file === file && c.name === studioScene) ||
    all.find((c) => c.file === file) ||
    all[0];
  const choice = background
    ? all.find((c) => c.file === file && c.name === studioScene)!
    : selectedScene;
  const [selectedMovie, show] = useState<Clip | undefined>(clips[0]),
    [auto, play] = useState(false),
    [tick, replay] = useState(0);
  const [busy, run] = useState(""),
    [log, print] = useState(""),
    [error, fail] = useState(false),
    [disconnected, disconnect] = useState(false),
    [expanded, expand] = useState(false);
  const [live, toggle] = useState(false);
  const jobRef = useRef(busy);
  jobRef.current = busy;
  useEffect(() => {
    status(Boolean(busy));
  }, [busy, status]);
  useEffect(() => {
    if (background) {
      document.querySelector<HTMLVideoElement>(".watch video")?.pause();
      play(false);
    }
  }, [background]);
  const source = JSON.stringify(
      work.files.map(({ id, path, source }) => ({ id, path, source })),
    ),
    signature = stamp(source);
  const current = clips.find(
    (c) =>
      c.stamp === signature &&
      c.q === q &&
      c.fps === rate &&
      c.scene === choice?.name &&
      c.path === choice?.file.path,
  );
  const movie = selectedMovie;
  const latest = useRef(data);
  latest.current = data;
  const authorized = useRef("");
  function approve(mode: string) {
    const token = JSON.stringify([
      mode,
      signature,
      choice?.name,
      choice?.file.id,
      q,
      rate,
    ]);
    if (
      localStorage.confirmPython === "on" &&
      (armed !== mode || authorized.current !== token)
    ) {
      authorized.current = token;
      arm(mode);
      return false;
    }
    arm("");
    authorized.current = "";
    return true;
  }
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => arm(""), 4500);
    return () => clearTimeout(t);
  }, [armed]);
  useEffect(() => {
    const onPref = (event: Event) => {
      const k = (event as CustomEvent).detail;
      if (k === "renderer" || k === "plugins") {
        if (!jobRef.current) {
          fail(false);
          disconnect(false);
          print("");
        }
        toggle(false);
        queued.current = false;
        authorized.current = "";
        arm("");
      }
      if (k === "defaultQuality") quality(localStorage.defaultQuality);
      if (k === "defaultRate") setRate(+localStorage.defaultRate);
      refresh((n) => n + 1);
    };
    window.addEventListener("preferences", onPref);
    return () => window.removeEventListener("preferences", onPref);
  }, []);
  const playlist = useRef<Clip[]>([]);
  function watch(c: Clip, sequence: Clip[] = []) {
    playlist.current = sequence;
    show(c);
    play(true);
    replay((t) => t + 1);
  }
  useEffect(() => {
    toggle(false);
    queued.current = false;
    authorized.current = "";
    arm("");
  }, [file.id, work.files.map((f) => f.path).join("|"), blocked, exporting]);
  const [trim, cut] = useState<Clip>();
  const capture = useRef<{ ids: string[]; key: string } | undefined>(undefined);
  async function render(
    mode:
      | "capture"
      | "export"
      | "motion"
      | "play"
      | "live"
      | "save"
      | "join"
      | "trim",
    range?: [number, number],
    captureText?: string,
  ) {
    if (busy || (blocked && mode !== "motion" && mode !== "capture")) return;
    const join = mode === "join" || mode === "trim";
    if (!join && !choice) return;
    if (
      mode === "play" &&
      movie?.stamp === signature &&
      movie.q === q &&
      movie.fps === rate &&
      movie.scene === choice.name &&
      movie.path === choice.file.path
    ) {
      watch(movie);
      return;
    }
    if (
      mode === "save" &&
      movie?.stamp === signature &&
      movie.scene === choice.name &&
      movie.path === choice.file.path &&
      movie.q === q &&
      movie.fps === rate &&
      !clips.some((c) => c.id === movie.id)
    ) {
      persist({ ...data, clips: [movie, ...clips] });
      notice("Saved the current preview");
      return;
    }
    if (mode === "play" && current) {
      watch(current);
      return;
    }
    if (
      !join &&
      mode !== "live" &&
      !(mode === "motion" && request === 2) &&
      !approve(mode)
    )
      return;
    const output = join || mode === "export";
    const preset: Quality =
      mode === "capture" ? "m" : output ? localStorage.outputQuality || "h" : q;
    const renderRate =
      mode === "capture"
        ? 15
        : mode === "motion"
          ? 60
          : output
            ? Number(localStorage.outputRate || 60)
            : rate;
    if (movie && !clips.some((c) => c.id === movie.id))
      document.querySelector<HTMLVideoElement>(".watch video")?.pause();
    run(join ? "Combining clips…" : "Rendering " + choice.name + "…");
    disconnect(false);
    fail(false);
    print("Starting…");
    try {
      const key = crypto.randomUUID();
      const c: Clip = {
        id: key,
        scene:
          range && trim
            ? (trim.label || trim.scene) + " cut"
            : join
              ? "Sequence"
              : choice.name,
        q: preset,
        stamp: join ? "" : signature,
        path: choice?.file.path,
        fps: renderRate,
      };
      const job = { clip: c, mode };
      const prepared = captureText
        ? {
            ...work,
            files: work.files.map((f) =>
              f.id === choice.file.id ? { ...f, source: captureText } : f,
            ),
          }
        : join
          ? work
          : await prepareScene(work, choice.file.path, choice.name);
      const { key: accepted, error } = await requestRender(
        join
          ? {
              requestId: key,
              q: preset,
              fps: renderRate,
              crf,
              clips: range && trim ? [trim.id] : order,
              trim: range,
            }
          : {
              requestId: key,
              work: prepared,
              engine: engineFor(
                prepared.files.find((f) => f.id === choice.file.id)!.source,
              ),
              crf: mode === "export" ? crf : 17,
              encoder: localStorage.encoder || "libx264",
              temporary: mode !== "save" && mode !== "export",
              path: choice.file.path,
              scene: choice.name,
              q: preset,
              fps: renderRate,
            },
      );
      if (!accepted) {
        localStorage.removeItem(jobKey);
        throw Error(error || "Local render service unavailable");
      }
      localStorage[jobKey] = JSON.stringify(job);
      await monitor(job, true);
    } catch (e) {
      localStorage.removeItem(jobKey);
      if (mode === "motion" || mode === "capture") report({ error: String(e) });
      run("");
      fail(true);
      expand(true);
      print(String(e));
    }
  }
  const served = useRef(0);
  useEffect(() => {
    if (!request) {
      served.current = 0;
      return;
    }
    if (request > served.current) {
      served.current = request;
      acknowledge();
      if (background && request === 3 && snapshot) {
        capture.current = { ids: snapshot.ids, key: snapshot.key };
        void render("capture", undefined, snapshot.text);
      } else if (background) void render("motion");
    }
  }, [request]);
  const jobKey = "kinet.job." + project;
  const active = useRef(true);
  const monitorVersion = useRef(0);
  const [seconds, elapsed] = useState(0);
  const liveJob = useRef("");
  const [jobId, track] = useState("");
  useEffect(() => {
    active.current = true;
    const pending = localStorage[jobKey];
    if (pending) {
      run("Recovering render…");
      void monitor(JSON.parse(pending), false);
    }
    return () => {
      active.current = false;
      monitorVersion.current++;
    };
  }, []);
  async function monitor(
    { clip, mode }: { clip: Clip; mode: string },
    download: boolean,
  ) {
    const version = ++monitorVersion.current;
    const currentJob = () =>
      active.current && version === monitorVersion.current;
    let retries = 0;
    const start = Date.now();
    if (mode === "live") liveJob.current = clip.id;
    disconnect(false);
    fail(false);
    track(clip.id);
    elapsed(0);
    try {
      while (active.current) {
        await new Promise((r) =>
          setTimeout(r, Date.now() - start < 3000 ? 160 : 400),
        );
        if (!currentJob()) return;
        let j;
        try {
          j = await progress(clip.id);
          if (!j?.state) throw Error(j?.error || "Render status unavailable");
          retries = 0;
        } catch (e) {
          if (!currentJob()) return;
          if (++retries <= 4) {
            print("Reconnecting to render…");
            await new Promise((resolve) => setTimeout(resolve, 500));
            continue;
          }
          disconnect(true);
          expand(true);
          print(
            "Could not check render progress. Reopen this project to reconnect.",
          );
          if (mode === "motion" || mode === "capture")
            report({ error: "Render status unavailable." });
          return;
        }
        if (!currentJob()) return;
        elapsed(Math.floor((Date.now() - start) / 1000));
        print(j.log || j.error || "Preparing scene…");
        if (j.state === "running") continue;
        localStorage.removeItem(jobKey);
        if (j.error || j.state !== "ready") {
          if (j.log === "Render cancelled.") {
            notice(j.log);
            return;
          }
          throw Error(j.error || j.log);
        }
        if (
          ["save", "join", "trim", "export"].includes(mode) &&
          !latest.current.clips.some((c) => c.id === clip.id)
        )
          persist({
            ...latest.current,
            clips: [clip, ...latest.current.clips],
          });
        if (mode === "capture") {
          const pending = capture.current;
          if (pending && snapshot)
            snapshot.done(
              pending.key,
              await extract(url(clip.id), pending.ids),
            );
        } else if (mode === "motion") {
          show(clip);
          report({
            url: url(clip.id),
            clipId: clip.id,
            stamp: clip.stamp,
            path: clip.path,
            scene: clip.scene,
          });
        } else watch(clip);
        if ((mode === "join" || mode === "export") && download) {
          saveVideo(clip.id, filename);
        }
        return;
      }
    } catch (e) {
      if (mode === "motion" || mode === "capture") report({ error: String(e) });
      print(String(e));
      fail(true);
      expand(true);
    } finally {
      if (currentJob()) {
        liveJob.current = "";
        track("");
        run("");
      }
    }
  }
  async function cancel() {
    queued.current = false;
    toggle(false);
    await requestRender({ cancel: jobId });
  }
  const previous = useRef(source);
  const queued = useRef(false);
  useEffect(() => {
    if (source !== previous.current) {
      previous.current = source;
      queued.current = live;
      if (liveJob.current) {
        const cancel = liveJob.current;
        liveJob.current = "";
        void requestRender({ cancel }).catch((e) => notice(String(e)));
      }
    }
    if (!live || busy || blocked || !queued.current) return;
    const timer = setTimeout(() => {
      queued.current = false;
      void render("live");
    }, 800);
    return () => clearTimeout(timer);
  }, [source, busy, blocked, live]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !document.querySelector("dialog[open]") &&
        !background &&
        (e.ctrlKey || e.metaKey) &&
        e.key === "Enter"
      ) {
        e.preventDefault();
        void render("play");
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function place(id: string, index: number, from = -1) {
    const next = [...order];
    if (from >= 0) next.splice(from, 1);
    next.splice(index, 0, id);
    persist({ ...data, order: next });
  }
  function drop(e: React.DragEvent, index: number) {
    e.preventDefault();
    e.stopPropagation();
    const id = e.dataTransfer.getData("clip");
    if (clips.some((c) => c.id === id))
      place(id, index, Number(e.dataTransfer.getData("from") || "-1"));
  }
  const [filter, search] = useState("");
  const library = (
    <details
      key={clips.length ? "clips" : "empty"}
      className="library"
      open={clips.length > 0}
    >
      <summary>Clip library · {clips.length}</summary>
      {clips.length === 0 && <p>No clips yet</p>}
      {clips.length > 3 && (
        <input
          className="filter"
          placeholder="Find clips"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
      )}
      {clips
        .filter((c) =>
          (c.label || c.scene).toLowerCase().includes(filter.toLowerCase()),
        )
        .map((c) => (
          <div
            className="asset"
            onContextMenu={(e) =>
              context(e, {
                "Play clip": () => watch(c),
                "Add to sequence": () => place(c.id, order.length),
                "Trim clip": () => cut(c),
              })
            }
            draggable
            key={c.id}
            onDragStart={(e) => e.dataTransfer.setData("clip", c.id)}
          >
            <button onClick={() => watch(c)} title={"Watch " + c.scene}>
              <video
                muted
                preload="metadata"
                onLoadedMetadata={(e) => {
                  const n = e.currentTarget.duration;
                  measure((prev) => ({ ...prev, [c.id]: n }));
                }}
                src={url(c.id) + "#t=" + (c.id === "demo" ? 6 : 1)}
              />
              <span>
                {c.label || c.scene}
                <small>
                  {time(durations[c.id] || 0)} · {qualities[c.q][0]}
                </small>
              </span>
            </button>
            <div className="manage">
              <button
                title="Rename clip"
                onClick={async () => {
                  const label = await ask("Rename clip", c.label || c.scene);
                  if (label)
                    persist({
                      ...data,
                      clips: clips.map((v) => (v === c ? { ...v, label } : v)),
                    });
                }}
              >
                <Pencil />
              </button>
              <button
                title="Remove from library"
                onClick={async () => {
                  if (
                    await ask(
                      "Remove clip?",
                      undefined,
                      "This also removes its sequence entries. You can undo this action.",
                      "Remove",
                    )
                  ) {
                    persist({
                      clips: clips.filter((v) => v !== c),
                      order: order.filter((id) => id !== c.id),
                    });
                  }
                }}
              >
                <Trash2 />
              </button>
            </div>
            <button
              title="Add to sequence"
              onClick={() => place(c.id, order.length)}
            >
              <Plus />
            </button>
          </div>
        ))}
    </details>
  );
  return (
    <>
      {exporting ? (
        <aside className="exportShelf">
          <h2>Export</h2>

          <section className="outputFormat">
            <label>
              File name
              <input
                value={outputName}
                maxLength={80}
                onChange={(e) => renameOutput(e.target.value)}
              />
            </label>
            <h4>Resolution & frame rate</h4>
            <div>
              <select
                aria-label="Output resolution"
                value={localStorage.outputQuality || "h"}
                onChange={(e) => {
                  localStorage.outputQuality = e.target.value;
                  refresh((n) => n + 1);
                }}
              >
                {Object.entries(qualities).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v[0]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Output frame rate"
                value={localStorage.outputRate || 60}
                onChange={(e) => {
                  localStorage.outputRate = e.target.value;
                  refresh((n) => n + 1);
                }}
              >
                {rates.map((n) => (
                  <option key={n} value={n}>
                    {n} fps
                  </option>
                ))}
              </select>
            </div>
            <small>
              MP4 · H.264 ·{" "}
              {
                {
                  l: "854 × 480",
                  m: "1280 × 720",
                  h: "1920 × 1080",
                  k: "3840 × 2160",
                }[outputQuality]
              }{" "}
              · {outputRate} fps
            </small>
            <label>
              H.264 quality
              <select
                aria-label="H.264 quality"
                value={crf}
                onChange={(e) => {
                  localStorage.exportCrf = e.target.value;
                  setCrf(+e.target.value);
                }}
              >
                <option value={14}>Master · larger file</option>
                <option value={17}>High</option>
                <option value={23}>Compact</option>
              </select>
            </label>
            <small>
              Applies to GX and sequence exports. CE uses its own encoder
              settings.
            </small>
            <h4>Current scene</h4>
            <p>
              {choice
                ? choice.name + " · " + choice.file.path
                : "Select a Python Scene in Code"}
            </p>
            <button
              className="exportNow"
              disabled={!choice || blocked || !!busy}
              onClick={() => render("export")}
            >
              <Download />
              {armed === "export" ? "Run Python?" : "Export scene"}
            </button>
          </section>
          {library}
        </aside>
      ) : (
        children(library)
      )}
      {trim && (
        <Trim
          url={url(trim.id)}
          name={trim.label || trim.scene}
          close={() => cut(undefined)}
          save={(range) => {
            cut(undefined);
            void render("trim", range);
          }}
        />
      )}
      <aside
        className="right"
        onContextMenu={(e) =>
          context(e, {
            "Play scene": choice && !busy ? () => render("play") : false,
            "Save clip": choice && !busy ? () => render("save") : false,
            "Draft · 480p 15 fps": () => {
              quality("l");
              setRate(15);
            },
            "Full HD · 60 fps": () => {
              quality("h");
              setRate(60);
            },
          })
        }
      >
        <div
          className="resizer"
          title="Drag to resize preview"
          onDoubleClick={() => {
            localStorage.removeItem("pane");
            document.documentElement.style.removeProperty("--pane");
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              localStorage.pane =
                Math.min(
                  55,
                  Math.max(29, 100 - (e.clientX / innerWidth) * 100),
                ) + "vw";
              document.documentElement.style.setProperty(
                "--pane",
                localStorage.pane,
              );
            }
          }}
        />
        <div className="panelHead">
          <MonitorPlay />
          Preview
          {movie?.stamp && movie.stamp !== signature && (
            <small className="stalePreview">Previous render</small>
          )}
          <div className="push" />
          <button
            disabled={blocked}
            aria-pressed={live}
            className={"live " + (live ? "on" : "")}
            onClick={async () => {
              if (!live) {
                if (!approve("live")) return;
                queued.current = true;
              }
              toggle(!live);
            }}
          >
            <i />
            {armed === "live" ? "Auto-run Python?" : "Live"}
          </button>
          {movie && (
            <button
              title="Trim preview"
              disabled={!!busy}
              onClick={() => cut(movie)}
            >
              <Scissors />
              Trim
            </button>
          )}
          {movie && (
            <a
              onClick={(e) => {
                if (desktop) {
                  e.preventDefault();
                  saveVideo(movie.id, movie.scene);
                }
              }}
              download={movie.scene + ".mp4"}
              href={url(movie.id)}
              title="Download MP4"
            >
              <Download />
              MP4
            </a>
          )}
        </div>
        <div className="watch">
          {movie ? (
            <Video
              key={tick}
              movie={{
                url: url(movie.id),
                scene: movie.scene,
                source: "",
                q: movie.q,
                fps: movie.fps,
              }}
              auto={auto && !background}
              next={() => {
                const [first, ...rest] = playlist.current;
                if (first) watch(first, rest);
              }}
            />
          ) : (
            <div className="placeholder">
              <button
                title="Render preview"
                disabled={!choice || !!busy || blocked}
                onClick={() => render("play")}
              >
                <Play />
              </button>
              {armed === "play"
                ? "Run Python?"
                : choice?.name || "No scene selected"}
              <small>
                {qualities[q][0]} · {rate} fps
              </small>
            </div>
          )}
        </div>
        <div className="settings">
          <div className="settingLabel">
            {choice?.file.source.includes("def tagged_formula(")
              ? "Manim CE (tagged formula)"
              : engineFor(choice?.file.source || "") === "ce"
                ? "Manim Community"
                : engineFor(choice?.file.source || "") === "take"
                  ? "ManimGX / Pre-record"
                  : "ManimGX / Rust GPU"}{" "}
            <kbd>Ctrl + Enter</kbd>
          </div>
          <div className="line">
            <select
              aria-label="Scene"
              value={choice ? choice.file.id + ":" + choice.name : ""}
              onChange={(e) => {
                toggle(false);
                const [id, name] = e.target.value.split(":");
                chooseScene(id, name);
              }}
            >
              {all.map((c) => (
                <option
                  key={c.file.id + c.name}
                  value={c.file.id + ":" + c.name}
                >
                  {c.name} · {c.file.path}
                </option>
              ))}
              {!choice && <option>No Scene class found</option>}
            </select>
            <Button
              className="primary"
              label={armed === "play" ? "Run Python?" : "Play scene"}
              isDisabled={!!busy || !choice || blocked}
              clickAction={() => render("play")}
            >
              <span>
                <Play />
                {armed === "play" ? "Run Python?" : "Play scene"}
              </span>
            </Button>
          </div>
          <div className="settingLabel">
            {exporting
              ? "Preview resolution & frame rate"
              : "Resolution & frame rate"}{" "}
            <select
              aria-label="Frame rate"
              value={rate}
              onChange={(e) => setRate(+e.target.value)}
            >
              {rates.map((n) => (
                <option value={n} key={n}>
                  {n} fps
                </option>
              ))}
            </select>
          </div>
          <div className="line">
            <div className="seg">
              {(Object.keys(qualities) as Quality[]).map((k) => (
                <button
                  key={k}
                  onClick={() => quality(k)}
                  className={k === q ? "chosen" : ""}
                >
                  {qualities[k][0]}
                </button>
              ))}
            </div>
            <button
              className="saveclip"
              disabled={!!busy || !choice || blocked}
              onClick={() => render("save")}
            >
              <Plus />
              {armed === "save" ? "Run Python?" : "Save clip"}
            </button>
          </div>
        </div>
        {busy && (
          <div className="running">
            <progress />
            <span>{seconds}s</span>
            <button disabled={!jobId} onClick={cancel}>
              <Square />
              Cancel
            </button>
          </div>
        )}
        <div className="output">
          <button onClick={() => expand(!expanded)}>
            <Terminal />
            <span className={error && !busy ? "warning" : ""}>
              {busy ||
                (disconnected
                  ? "Render status unavailable"
                  : error
                    ? "Render failed · see log"
                    : movie
                      ? movie.scene +
                        " · " +
                        qualities[movie.q][0] +
                        " · " +
                        (movie.fps || 60) +
                        " fps" +
                        (movie.stamp && movie.stamp !== signature
                          ? " / Preview out of date"
                          : "")
                      : "Ready")}
            </span>
            <div className="push" />
            <ChevronDown />
          </button>
          {expanded && (
            <pre>
              {error &&
                !busy &&
                !exporting &&
                tracebackLine(log, file.path) && (
                  <button
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("kinet-source-error", {
                          detail: tracebackLine(log, file.path),
                        }),
                      )
                    }
                  >
                    Show {file.path} line {tracebackLine(log, file.path)}
                  </button>
                )}
              {log ||
                "Ctrl + Enter runs the current scene. Live uses the resolution and frame rate above."}
            </pre>
          )}
        </div>
      </aside>
      <footer
        onContextMenu={(e) =>
          context(e, {
            [collapsed ? "Expand sequence" : "Collapse sequence"]: () =>
              collapse(!collapsed),
            "Undo sequence edit": undo.current.length
              ? () => step(true)
              : false,
            "Redo sequence edit": redo.current.length
              ? () => step(false)
              : false,
            "Export sequence":
              order.length && !busy && !blocked ? () => render("join") : false,
          })
        }
        className={collapsed ? "compact" : ""}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => drop(e, order.length)}
      >
        <div className="line">
          <button title="Toggle sequence" onClick={() => collapse(!collapsed)}>
            {collapsed ? <ChevronRight /> : <ChevronDown />}
          </button>
          Sequence{" "}
          <small>
            {order.length} {order.length === 1 ? "clip" : "clips"} ·{" "}
            {time(order.reduce((sum, id) => sum + (durations[id] || 0), 0))}
          </small>
          <button
            title="Undo sequence"
            disabled={!undo.current.length}
            onClick={() => step(true)}
          >
            <Undo2 />
          </button>
          <button
            title="Redo sequence"
            disabled={!redo.current.length}
            onClick={() => step(false)}
          >
            <Redo2 />
          </button>
          <div className="push" />
          <button
            disabled={!order.length || !!busy}
            onClick={() => {
              const [first, ...rest] = order.map((id) =>
                clips.find((c) => c.id === id)!,
              );
              watch(first, rest);
            }}
          >
            <Play />
            Play sequence
          </button>
          <button
            disabled={!!busy || !order.length || blocked}
            onClick={() => render("join")}
          >
            <Download />
            Export sequence
          </button>
        </div>
        <div className="strip">
          {order.map((id, n) => (
            <div
              key={n}
              draggable
              className="shot"
              onDragStart={(e) => {
                e.dataTransfer.setData("clip", id);
                e.dataTransfer.setData("from", String(n));
              }}
              onDrop={(e) => drop(e, n)}
            >
              <small className="duration">{time(durations[id] || 0)}</small>
              <video
                muted
                src={url(id) + "#t=" + (id === "demo" ? 6 : 1)}
                onClick={() => watch(clips.find((c) => c.id === id)!)}
              />
              <div>
                <GripVertical />
                <span>
                  {n + 1}.{" "}
                  {clips.find((c) => c.id === id)?.label ||
                    clips.find((c) => c.id === id)?.scene}
                </span>
                <button title="Duplicate clip" onClick={() => place(id, n + 1)}>
                  <Copy />
                </button>
                <button
                  title="Move left"
                  disabled={!n}
                  onClick={() => place(id, n - 1, n)}
                >
                  <ArrowLeft />
                </button>
                <button
                  title="Move right"
                  disabled={n === order.length - 1}
                  onClick={() => place(id, n + 1, n)}
                >
                  <ArrowRight />
                </button>
                <button
                  title="Remove clip"
                  onClick={() =>
                    persist({
                      ...data,
                      order: order.filter((_, j) => j !== n),
                    })
                  }
                >
                  <X />
                </button>
              </div>
            </div>
          ))}
          <button
            className="drop"
            disabled={!movie || !!busy}
            onClick={() => {
              if (movie)
                persist({
                  clips: clips.some((c) => c.id === movie.id)
                    ? clips
                    : [movie, ...clips],
                  order: [...order, movie.id],
                });
            }}
          >
            <Plus />
            {order.length ? "Add preview" : "Drop clips here or add preview"}
          </button>
        </div>
      </footer>
    </>
  );
}
