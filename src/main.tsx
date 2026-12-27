import { Tutorial } from "./Tutorial";
import { boundaries } from "./boundaries";
import { quadratic } from "./quadratic";
import { Settings } from "./Settings";
import { inspectScene } from "./importScene";
import { translate, changeControl, type Link } from "./translation";
import { context } from "./context";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { desktop, saveVideo } from "./desktop";
import { Projects } from "./Projects";
import { useSaving, init, retry } from "./workspace";
import { Action } from "./Controls";
import {
  House,
  Layers,
  Code2,
  Upload,
  Play,
  X,
  Minus,
  Square,
  Keyboard,
  LoaderCircle,
} from "lucide-react";
import { Motion } from "./MotionEditor";
import { compile, decode, type Board } from "./motion";
import { ask, notice } from "./dialog";
import {
  Activity,
  lazy,
  Suspense,
  useState,
  useEffect,
  useRef,
  useMemo,
} from "react";
import { createRoot } from "react-dom/client";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { unzipSync, strFromU8, zipSync, strToU8 } from "fflate";
import {
  ChevronDown,
  HardDrive,
  Copy,
  Download,
  Plus,
  Pencil,
  Check,
  Folder,
} from "lucide-react";
const Editor = lazy(async () => ({
  default: (await import("./Editor")).Editor,
}));
import { pluginScene, type PluginStudio } from "./pluginStudio";
import { captureSource, type Sprite } from "./capture";
import { rebaseLayout, type PluginLayout } from "./pluginLayout";
import { RendererSwitch } from "./PythonDesign";
import { Preview, stamp, engineFor } from "./Preview";

import {
  local,
  saveLocal,
  scenes,
  useWorkspace,
  blank,
  motionProject,
} from "./workspace";
import { check, type Work } from "./model";
import "./styles.css";
if (localStorage.pane)
  document.documentElement.style.setProperty("--pane", localStorage.pane);

function App() {
  const [id, set] = useState(() =>
    local()[localStorage["kinet.active"]] &&
    !local()[localStorage["kinet.active"]].archived
      ? localStorage["kinet.active"]
      : local().demo
        ? "demo"
        : Object.keys(local())[0],
  );
  const [home, setHome] = useState(
    localStorage.startHome !== "no" || !!local()[id].archived,
  );
  function open(key: string) {
    localStorage["kinet.active"] = key;
    set(key);
    setHome(false);
  }
  return <Studio key={id} id={id} home={home} open={open} setHome={setHome} />;
}
function Studio({
  id,
  home,
  open,
  setHome,
}: {
  id: string;
  home: boolean;
  open: (id: string) => void;
  setHome: (v: boolean) => void;
}) {
  const { work, update } = useWorkspace(id);
  const { busy, error } = useSaving();

  const [exporting, assembly] = useState(false);
  const [selected, select] = useState(
      () =>
        work.files.find((f) => f.id === localStorage["scene:" + id])?.id ||
        work.files[0].id,
    ),
    [tree, toggle] = useState(true),
    [menu, show] = useState(false);
  const file = work.files.find((f) => f.id === selected) || work.files[0];
  const [armed, arm] = useState("");
  const [choices, choose] = useState<Record<string, string>>({});
  const names = scenes(file.source);
  const scene = names.includes(choices[file.id])
    ? choices[file.id]
    : names[0] || "";
  function chooseScene(id: string, scene: string) {
    choose((old) => ({ ...old, [id]: scene }));
    select(id);
  }
  const [, refreshSettings] = useState(0);
  useEffect(() => {
    const update = () => refreshSettings((n) => n + 1);
    window.addEventListener("preferences", update);
    return () => window.removeEventListener("preferences", update);
  }, []);
  const generated = useMemo(() => decode(file.source), [file.source]);
  const [visual, setVisual] = useState(
    !!generated && !localStorage["kinet.job." + id],
  );
  // Each map is tied to an exact file and scene. Patches are relative to the
  // last Python revision, so dragging repeatedly never accumulates transforms.
  const [mapped, map] = useState<{
    id: string;
    scene: string;
    source: string;
    board?: Board;
    link?: Link;
    problem?: string;
  }>();
  const current =
    mapped?.id === file.id &&
    mapped.source === file.source &&
    mapped.scene === scene
      ? mapped
      : undefined;
  const linked = current?.link;
  const ready = generated ?? current?.board;
  const reading = !generated && !!scene && !current;
  const problem =
    current?.problem ||
    (!scene ? "Define a Scene class with construct(self)." : "");
  const sync =
    problem ||
    (reading
      ? "Reading Python…"
      : linked?.plan.layout
        ? "Python / " + scene
        : linked?.warnings.length
          ? "Partial · " + linked.warnings.join(", ")
          : "Synced · " + scene);
  const [dockRevision, setDockRevision] = useState(0);
  const [editingDock, editing] = useState(false);
  const [last, remember] = useState<{ id: string; board: Board }>();
  const board =
    ready ??
    (visual && editingDock && last?.id === file.id ? last.board : undefined);
  useEffect(() => {
    editing(false);
  }, [visual, file.id]);
  useEffect(() => {
    if (ready) remember({ id: file.id, board: ready });
  }, [file.id, ready]);
  useEffect(() => {
    arm("");
    if (home || !reading) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const base = { id: file.id, source: file.source, scene };
      try {
        const result = await inspectScene(file.source, scene, work);
        if (!stale)
          map({
            ...base,
            board: result.board,
            link: { ...result, source: file.source },
          });
      } catch (e) {
        if (!stale) map({ ...base, problem: String(e) });
      }
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [file.id, file.source, scene, reading, home]);
  useEffect(() => {
    if (visual && problem && !board) {
      setVisual(false);
      notice(problem);
    }
  }, [visual, problem, board]);
  const [targetKey, setTargetKey] = useState<{ id: string; frame: number }>();
  const [positions] = useState(() => new Map<string, number>());
  const controls = linked?.plan.controls;
  const layout = linked?.plan.layout;
  const spriteScope = JSON.stringify([
    id,
    file.id,
    scene,
    engineFor(file.source),
    stamp(file.path),
  ]);
  const [sprites, setSprites] = useState<{
    key: string;
    scope: string;
    map: Map<string, Sprite>;
  }>();
  function saveDesign(
    source: string,
    nextControls: NonNullable<typeof controls>,
    nextLayout?: PluginLayout,
  ) {
    if (
      !linked ||
      !update({
        ...work,
        files: work.files.map((f) => (f === file ? { ...f, source } : f)),
      })
    )
      return false;
    map({
      id: file.id,
      scene,
      source,
      board: linked.board,
      link: {
        ...linked,
        source,
        plan: { ...linked.plan, controls: nextControls, layout: nextLayout },
      },
    });
    return true;
  }

  const motion = visual && !!board && !exporting;
  const renderSource = scene
    ? file.source
    : work.files.find((f) => scenes(f.source).length)?.source || "";
  const [animate, mode] = useState(true);
  const [canvas, setCanvas] = useState<{
    url: string;
    stamp: string;
    path: string;
    scene: string;
    clipId: string;
  }>();
  const [refresh, setRefresh] = useState<string>();
  const [autoPlay, startPlay] = useState(false);
  const signature = stamp(
    JSON.stringify(
      work.files.map(({ id, path, source }) => ({ id, path, source })),
    ),
  );
  const film =
    canvas?.path === file.path &&
    canvas.stamp === signature &&
    canvas.scene === scene
      ? canvas
      : undefined;
  const [request, runMotion] = useState(0);
  const [result, report] = useState<{
    url?: string;
    clipId?: string;
    error?: string;
  } | null>(null);

  useEffect(() => {
    localStorage["scene:" + id] = file.id;
  }, [file.id]);
  const spriteKey = controls
    ? JSON.stringify([
        spriteScope,
        stamp(
          JSON.stringify(
            work.files
              .filter((f) => f.id !== file.id)
              .map((f) => [f.path, f.source]),
          ),
        ),
        file.source
          .replace(
            /\r?\n[ \t]*# Kinet overlay [^\n]*\n[\s\S]*?\n[ \t]*# End overlay drawing/g,
            "",
          )
          .split("\n")
          .filter((line) => !/# Kinet (position|edges|motion)\s*$/.test(line))
          .join("\n"),
      ])
    : "";
  const [measured, setMeasured] = useState<{ key: string; frames: number }>();
  const linkedPlugin =
    board && layout && controls
      ? pluginScene(
          file.source,
          layout,
          controls,
          sprites?.scope === spriteScope ? sprites.map : new Map(),
          board,
        )
      : undefined;
  const [snapshot, prepareSnapshot] = useState<{
    key: string;
    text: string;
    ids: string[];
    done: (key: string, map: Map<string, Sprite>) => void;
  }>();
  const plugin: PluginStudio | undefined =
    linkedPlugin && layout && controls
      ? {
          ...linkedPlugin,
          board: {
            ...linkedPlugin.board,
            end: Math.max(
              ...linkedPlugin.board.layers.map((l) => l.keys.at(-1)!.frame),
              measured?.key === spriteKey
                ? Math.max(measured.frames, linkedPlugin.board.end)
                : linkedPlugin.board.end,
            ),
          },
          duration: (seconds) => {
            if (seconds > 0 && Number.isFinite(seconds))
              setMeasured({
                key: spriteKey,
                frames: Math.min(36000, Math.max(1, Math.round(seconds * 60))),
              });
          },
          label:
            armed === "capture"
              ? "Run Python?"
              : linkedPlugin.images.size
                ? "Refresh objects"
                : "Render objects",
          load: () => {
            try {
              const ids = linkedPlugin.shapes.map((s) => s.id);
              prepareSnapshot({
                key: spriteKey,
                text: captureSource(file.source, layout, ids),
                ids,
                done: (key, map) => {
                  setSprites({ key, map, scope: spriteScope });
                  setCanvas(undefined);
                },
              });
              openPython(true);
              runMotion(3);
            } catch (e) {
              notice(String(e));
            }
          },
          change: (param, value) => {
            const { source, nextControls } = changeControl(
              file.source,
              linkedPlugin.controls,
              param,
              value,
            );
            saveDesign(
              source,
              nextControls,
              rebaseLayout(
                layout,
                param.span[0],
                source.length - file.source.length,
              ),
            );
          },
        }
      : undefined;
  async function addScene() {
    const name = await ask(
      "Add visual scene",
      "scene_" + (work.files.length + 1),
      "Use a Python file name without spaces.",
      "Add scene",
    );
    if (!name) return;
    const scene = {
      ...motionProject(true).files[0],
      id: crypto.randomUUID(),
      path: name.replace(/\.py$/, "") + ".py",
    };
    if (update({ ...work, files: [...work.files, scene] })) {
      select(scene.id);
      assembly(false);
      setVisual(true);
    }
  }
  function workspace() {
    if (problem) return notice(problem);
    if (linked?.warnings.length && !controls) notice(sync);
    assembly(false);
    setVisual(true);
  }
  const [pythonOpened, openPython] = useState(!motion);
  const [rendering, renderStatus] = useState(false);
  const attempted = useRef("");
  useEffect(() => {
    if (!motion || home) {
      attempted.current = "";
      return;
    }
    if (
      !plugin?.shapes.length ||
      !ready ||
      error ||
      rendering ||
      request ||
      localStorage.confirmPython === "on" ||
      attempted.current === spriteKey ||
      sprites?.key === spriteKey
    )
      return;
    const timer = setTimeout(() => {
      attempted.current = spriteKey;
      plugin.load();
    }, 250);
    return () => clearTimeout(timer);
  }, [
    motion,
    home,
    !!ready,
    error,
    rendering,
    request,
    spriteKey,
    sprites?.key,
    plugin?.shapes.length,
  ]);
  useEffect(() => {
    if (
      !motion ||
      home ||
      !refresh ||
      rendering ||
      refresh !== signature ||
      error ||
      !ready ||
      !canvas
    )
      return;
    const timer = setTimeout(() => {
      startPlay(false);
      setRefresh(undefined);
      openPython(true);
      runMotion(2);
    }, 280);
    return () => clearTimeout(timer);
  }, [refresh, signature, rendering, motion, home, error, ready, canvas]);
  useEffect(() => {
    if (!motion || home) {
      setRefresh(undefined);
      startPlay(false);
      setCanvas(undefined);
    }
  }, [motion, home]);
  function editSource(source: string) {
    editing(true);
    setDockRevision((n) => n + 1);
    setCanvas(undefined);
    setRefresh(undefined);
    update({
      ...work,
      files: work.files.map((f) => (f === file ? { ...f, source } : f)),
    });
  }
  function updateCanvas(next: Work) {
    const ok = update(next);
    if (ok && canvas && (canvas.path === file.path || refresh))
      setRefresh(
        stamp(
          JSON.stringify(
            next.files.map(({ id, path, source }) => ({ id, path, source })),
          ),
        ),
      );
    return ok;
  }
  useEffect(() => {
    if (!motion) openPython(true);
  }, [motion]);

  async function create(visual: boolean, demo = false) {
    if (demo) {
      show(false);
      saveCopy({
        name: "Quadratic Demo",
        files: [
          { id: "motion", path: "quadratic.py", source: compile(quadratic()) },
        ],
      });
      return;
    }
    show(false);
    const name = await ask(
      visual ? "New motion project" : "New Python project",
      "Untitled",
      visual
        ? "Start with an empty 16∶9 scene at 60 fps."
        : "Start with an editable Manim scene.",
      "Create project",
    );
    if (name)
      saveCopy(
        visual
          ? { ...motionProject(true), name }
          : { name, files: [{ path: "main.py", id: "main", source: blank }] },
      );
  }
  async function restore(file: File) {
    try {
      if (file.size > 2000000)
        throw Error("Choose a Kinet source archive under 2 MB.");
      let total = 0,
        count = 0;
      const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
        filter(entry) {
          if (!entry.name.endsWith(".py")) return false;
          total += entry.originalSize;
          if (total > 450000 || ++count > 80)
            throw Error("Source exceeds the project limits.");
          return true;
        },
      });
      const files = Object.entries(entries).map(([path, bytes]) => ({
        path,
        source: strFromU8(bytes),
        id: crypto.randomUUID(),
      }));
      saveCopy(
        check({
          name: file.name.replace(/\.zip$/i, "").slice(0, 75) + " (restored)",
          files,
        }),
      );
    } catch (e) {
      notice("Unable to open ZIP. " + String(e));
    }
  }
  function saveCopy(w: Work) {
    if (!w.name.trim() || w.name.length > 90) {
      notice("Use a name up to 90 characters.");
      return;
    }
    const key = crypto.randomUUID();
    try {
      saveLocal(key, w);
      open(key);
    } catch (e) {
      notice(String(e));
    }
  }
  function download() {
    const files = Object.fromEntries(
      work.files.map((f) => [f.path, strToU8(f.source)]),
    );

    if (desktop) {
      void invoke("save_as", {
        name: work.name,
        bytes: Array.from(zipSync(files)),
      }).catch((e) => notice(String(e)));
      return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([new Uint8Array(zipSync(files))], { type: "application/zip" }),
    );
    link.download = work.name + ".zip";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <main
      className={home ? "atHome" : ""}
      onContextMenu={(e) =>
        context(e, {
          Projects: !busy && !error && (() => setHome(true)),
          "Download project": download,
          Settings: () =>
            document
              .querySelector<HTMLDialogElement>(".preferences")
              ?.showModal(),
        })
      }
      onPointerDown={(e) => {
        if (!(e.target as HTMLElement).closest(".project")) show(false);
      }}
    >
      <header data-tauri-drag-region="">
        <button className="logo" title="Projects" onClick={() => setHome(true)}>
          <svg viewBox="0 0 32 32">
            <path d="M2 3H10V29H2ZM12 15L22 3H31L20 16L31 29H22L12 18Z" />
            <path d="M12 18L20 16L31 29H22Z" />
          </svg>
          Kinet
        </button>
        <input
          hidden
          type="file"
          id="archive"
          accept=".zip"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void restore(f);
            e.target.value = "";
          }}
        />
        {!home && (
          <>
            <div className="project">
              <button disabled={busy || !!error} onClick={() => show(!menu)}>
                <span>{work.name}</span>
                <ChevronDown />
              </button>
              {menu && (
                <div className="menu" onClick={() => show(false)}>
                  <button onClick={() => setHome(true)}>
                    <House />
                    All projects
                  </button>
                  <button onClick={() => create(true)}>
                    <Plus />
                    New motion project
                  </button>
                  <button onClick={() => create(true, true)}>
                    Quadratic Demo
                  </button>
                  <button onClick={() => create(false)}>
                    <Plus />
                    New Python project
                  </button>
                  <button
                    onClick={() => document.getElementById("archive")?.click()}
                  >
                    <Folder />
                    Open source ZIP
                  </button>
                  <button
                    onClick={async () => {
                      const name = await ask("Project name", work.name);
                      if (name) update({ ...work, name });
                    }}
                  >
                    <Pencil />
                    Rename project
                  </button>
                  <button
                    onClick={() =>
                      saveCopy({ ...work, name: work.name + " copy" })
                    }
                  >
                    <Copy />
                    Duplicate project
                  </button>

                  <button onClick={download}>
                    <Download />
                    Save source ZIP
                  </button>
                </div>
              )}
            </div>
            <nav
              aria-label="Workspace"
              data-index={motion ? 0 : exporting ? 2 : 1}
            >
              <button
                aria-pressed={motion}
                title="Edit scene in Design"
                onClick={workspace}
              >
                <Layers />
                Design
              </button>
              <button
                aria-pressed={!motion && !exporting}
                onClick={() => {
                  assembly(false);
                  setVisual(false);
                }}
              >
                <Code2 />
                Code
              </button>
              <button
                aria-pressed={exporting}
                onClick={() => {
                  assembly(true);
                  setVisual(false);
                }}
              >
                <Upload />
                Export
              </button>
            </nav>
          </>
        )}
        <div className="push" data-tauri-drag-region="" />
        {home ? (
          <span className="localStatus">
            <HardDrive />
            Saved
          </span>
        ) : (
          <>
            <button
              className="shortcuts"
              title="Keyboard shortcuts"
              onClick={() =>
                ask(
                  "Keyboard shortcuts",
                  undefined,
                  motion
                    ? "Space    Play or pause\n← / →    Step one frame\nK    Toggle pose key\nDelete    Delete layer\nCtrl + Z / Ctrl + Shift + Z    Undo / redo\nDrag across tracks to select keys. Shift-click extends a selection. Ctrl+C / V copies and pastes keys. Delete removes selected keys. Drag a diamond to retime the group. Object edits all poses. Motion records a pose at the playhead."
                    : "Ctrl + Enter    Play scene\nCtrl + Space    Complete Python\nCtrl + F    Find and replace\nCtrl + Z    Undo typing\nCtrl + Shift + Z    Redo typing\nEsc    Close a dialog",
                  "Done",
                )
              }
            >
              <Keyboard />
            </button>

            <RendererSwitch
              engine={engineFor(renderSource)}
              forced={renderSource.includes("def tagged_formula(")}
              busy={rendering}
            />
            <span className="save">
              <Check />
              {error ? "Unsaved" : busy ? "Saving…" : "Saved locally"}
            </span>
            {!exporting && (
              <button
                className={
                  armed === "play" || armed === "motion" ? "blue armed" : "blue"
                }
                disabled={
                  !!error ||
                  (motion && !ready) ||
                  rendering ||
                  (!motion && !work.files.some((f) => scenes(f.source).length))
                }
                onClick={() => {
                  if (motion) {
                    if (film) {
                      document
                        .querySelector<HTMLButtonElement>(
                          ".playGroup button:nth-child(3)",
                        )
                        ?.click();
                      return;
                    }
                    setRefresh(undefined);
                    startPlay(true);
                    openPython(true);
                    runMotion(1);
                  } else
                    document
                      .querySelector<HTMLButtonElement>(
                        ".settings button.primary",
                      )
                      ?.click();
                }}
              >
                {rendering ? <LoaderCircle /> : <Play />}
                {rendering
                  ? "Rendering…"
                  : armed === "play" || armed === "motion"
                    ? armed === "motion"
                      ? "Run Python on edits?"
                      : "Run Python?"
                    : motion
                      ? film
                        ? "Play"
                        : "Render"
                      : "Run preview"}
              </button>
            )}
          </>
        )}
        <Settings />
        {desktop && (
          <div className="window">
            <button
              title="Minimize"
              onClick={() => getCurrentWindow().minimize()}
            >
              <Minus />
            </button>
            <button
              title="Maximize or restore"
              onClick={() => getCurrentWindow().toggleMaximize()}
            >
              <Square />
            </button>
            <button
              title="Close"
              onClick={async () => {
                if (busy) return notice("Finishing project save…");
                if (
                  (error || rendering) &&
                  !(await ask(
                    "Close Kinet?",
                    undefined,
                    error
                      ? "Your last changes could not be saved."
                      : "Closing will stop the active render.",
                    "Close",
                  ))
                )
                  return;
                void getCurrentWindow().close();
              }}
            >
              <X />
            </button>
          </div>
        )}
      </header>
      {home && (
        <Projects
          current={id}
          open={open}
          create={create}
          restore={() => document.getElementById("archive")?.click()}
        />
      )}
      {result && (
        <div
          className="renderOverlay"
          role="dialog"
          aria-label="Manim output"
          onKeyDown={(e) => {
            if (e.key === "Escape") report(null);
          }}
        >
          <section>
            <div>
              <strong>Manim output</strong>
              <div className="push" />
              {result.url && (
                <a
                  download="Kinet.mp4"
                  onClick={(e) => {
                    if (desktop) {
                      e.preventDefault();
                      saveVideo(result.clipId!, "Kinet");
                    }
                  }}
                  href={result.url}
                >
                  <Download />
                  Download MP4
                </a>
              )}
              <Action
                compact
                name="Close render"
                icon={<X />}
                onClick={() => report(null)}
              />
            </div>
            {result.url ? (
              <video src={result.url} controls autoPlay playsInline />
            ) : (
              <pre>{result.error}</pre>
            )}
          </section>
        </div>
      )}
      {error && (
        <div className="conflict">
          {error}
          <button onClick={download}>Save ZIP</button>
          <button onClick={retry}>Retry save</button>
        </div>
      )}
      {board && (
        <Activity mode={motion && !home ? "visible" : "hidden"}>
          <Motion
            targetKey={targetKey}
            clearTarget={() => setTargetKey(undefined)}
            film={film?.url}
            loading={rendering || !!refresh}
            autoPlay={autoPlay}
            played={() => startPlay(false)}
            clearFilm={() => {
              setCanvas(undefined);
              setRefresh(undefined);
            }}
            downloadFilm={() => film && saveVideo(film.clipId, "Kinet")}
            nativePlay={() =>
              document.querySelector<HTMLButtonElement>("header .blue")?.click()
            }
            sync={sync}
            revision={dockRevision}
            editSource={editSource}
            bindings={linked?.plan.bindings}
            parameters={linked?.plan.parameters}
            changeParameter={(p, v) => {
              if (!linked || !ready) return;
              try {
                editSource(translate(linked, ready, [p, v]));
              } catch (err) {
                notice(String(err));
              }
            }}
            sceneList={
              <div className="scenes">
                <strong>
                  Scenes
                  <button title="Add visual scene" onClick={addScene}>
                    <Plus />
                  </button>
                </strong>
                <small title={sync}>{sync}</small>
                {work.files.map((f) => (
                  <button
                    key={f.id}
                    aria-pressed={file === f}
                    onClick={() => {
                      select(f.id);
                      setVisual(!!scenes(f.source).length);
                    }}
                  >
                    {decode(f.source) ? <Layers /> : <Code2 />}
                    <span>{f.path.replace(/\.py$/, "")}</span>
                    {decode(f.source) && (
                      <small>{decode(f.source)!.end / 60}s</small>
                    )}
                  </button>
                ))}
              </div>
            }
            key={file.id + ":" + scene + ":" + !!plugin}
            animate={animate}
            mode={mode}
            visible={motion && !result && !home}
            plugin={plugin}
            board={plugin?.board ?? board}
            source={file.source}
            positions={positions}
            session={JSON.stringify([id, file.id, scene])}
            save={(b) => {
              if (!ready) {
                notice(sync);
                return false;
              }
              try {
                if (plugin) {
                  const next = plugin.save(b);
                  return saveDesign(next.source, next.controls, next.layout);
                }
                const source = linked ? translate(linked, b) : compile(b);
                const ok = updateCanvas({
                  ...work,
                  files: work.files.map((f) =>
                    f === file ? { ...f, source } : f,
                  ),
                });
                if (ok && linked) {
                  map({ id: file.id, scene, source, board: b, link: linked });
                  if (
                    !file.source.includes("def _kinet_original_construct") &&
                    source.includes("def _kinet_original_construct")
                  )
                    notice(
                      "Timeline added. Original method kept as _kinet_original_construct.",
                    );
                }
                return ok;
              } catch (e) {
                notice(String(e));
                return false;
              }
            }}
          />
        </Activity>
      )}
      {(pythonOpened || !motion) && (
        <div
          style={motion || home ? { display: "none" } : undefined}
          className={
            exporting
              ? "layout assembly"
              : "layout coding " + (tree ? "" : "collapsed")
          }
        >
          <Preview
            armed={armed}
            arm={arm}
            snapshot={snapshot}
            studioScene={scene}
            chooseScene={chooseScene}
            exporting={exporting}

            project={id}
            work={work}
            file={file}
            request={request}
            acknowledge={() => runMotion(0)}
            report={(r) => {
              if (r.url && r.stamp && r.clipId && r.path && r.scene) {
                setCanvas({
                  url: r.url,
                  stamp: r.stamp,
                  path: r.path,
                  scene: r.scene,
                  clipId: r.clipId,
                });
              } else {
                startPlay(false);
                report(r);
              }
            }}
            blocked={!!error || motion || home}
            background={motion || home}
            status={renderStatus}
          >
            {(library) => (
              <Suspense
                fallback={<div className="loading">Loading Python editor…</div>}
              >
                <Editor
                  locate={(line) => {
                    const target =
                      ready &&
                      boundaries(
                        ready,
                        file.source,
                        linked?.plan.bindings,
                      ).find((k) => k.line === line);
                    if (!target)
                      return notice(
                        "Select an editable key, constructor or mapped animation line.",
                      );
                    setTargetKey(target);
                    workspace();
                  }}
                  sync={sync}
                  scene={scene}
                  chooseScene={chooseScene}
                  toggleTree={() => toggle(!tree)}
                  library={library}

                  tree={tree}
                  file={file}
                  select={select}
                  work={work}
                  update={update}
                />
              </Suspense>
            )}
          </Preview>
        </div>
      )}
    </main>
  );
}

function Shell() {
  const [light, set] = useState(localStorage.theme !== "dark");
  useEffect(() => {
    const listener = () => set(localStorage.theme === "light");
    window.addEventListener("theme-change", listener);
    return () => window.removeEventListener("theme-change", listener);
  }, []);
  return (
    <Theme mode={light ? "light" : "dark"} theme={neutralTheme}>
      <App />
      <Tutorial />
    </Theme>
  );
}
document.documentElement.dataset.theme = localStorage.theme || "light";
document.documentElement.style.setProperty(
  "--codeSize",
  (localStorage.codeSize || 14) + "px",
);
const root = createRoot(document.getElementById("root")!);
init()
  .then(() => root.render(<Shell />))
  .catch((e) =>
    root.render(
      <div className="loading">
        Could not open the local library. {String(e)}
        <button onClick={() => location.reload()}>Retry</button>
      </div>,
    ),
  );
import "./studio.css";
import "./workspace.css";
import "./desktop.css";
import "./polish.css";
import "./design.css";
import "./plugins.css";
import "./rendering.css";
import "./refine.css";
