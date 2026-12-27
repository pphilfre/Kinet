import { scenes } from "./workspace";
import { Clapperboard } from "lucide-react";
import { PanelLeft } from "lucide-react";

import { context } from "./context";
import { ask, notice } from "./dialog";
import { gotoLine, openSearchPanel } from "@codemirror/search";
import { undo, redo } from "@codemirror/commands";
import { Search, Undo2, Redo2 } from "lucide-react";
import CodeMirror, { type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { extensions } from "./pythonEditor";
import { useEffect, useRef, useState } from "react";
import {
  FilePlus2,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Pencil,
  Trash2,
  FileCode2,
  Upload,
  X,
  Plus,
  Copy,
} from "lucide-react";
import { Plugins } from "./Plugins";
import { Puzzle } from "lucide-react";
import { blank } from "./workspace";
import type { Work, Source } from "./model";
export function Editor({
  locate,
  toggleTree,
  sync,
  scene,
  chooseScene,
  work,
  update,
  file,
  select,
  tree,
  library,
}: {
  locate: (line: number) => void;
  work: Work;
  update: (w: Work) => void;
  file: Source;
  select: (id: string) => void;
  tree: boolean;
  toggleTree: () => void;
  sync: string;
  scene: string;
  chooseScene: (file: string, scene: string) => void;
  library: React.ReactNode;
}) {
  const cm = useRef<ReactCodeMirrorRef>(null),
    input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function reveal(e: Event) {
      const v = cm.current?.view;
      const line = (e as CustomEvent<number>).detail;
      if (v && line > 0 && line <= v.state.doc.lines) {
        const { from, to } = v.state.doc.line(line);
        v.dispatch({
          selection: { anchor: from, head: to },
          scrollIntoView: true,
        });
        v.focus();
      }
    }
    window.addEventListener("kinet-source-error", reveal);
    return () => window.removeEventListener("kinet-source-error", reveal);
  }, []);
  const [plugins, setPlugins] = useState(false);
  const [closed, fold] = useState<string[]>([]),
    [cursor, move] = useState("1, Col 1"),
    [tabs, setTabs] = useState([file.id]);
  const visible = [...new Set([...tabs, file.id])]
    .map((id) => work.files.find((f) => f.id === id))
    .filter((f): f is Source => !!f);
  useEffect(() => {
    document
      .querySelector(".tabScroll .selected")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [file.id]);
  function open(id: string) {
    select(id);
    setTabs([...new Set([...tabs, id])]);
  }
  function alter(files: Source[]) {
    update({ ...work, files });
  }
  function add(path: string | null, source = blank) {
    if (!path) return;
    const id = crypto.randomUUID();
    alter([...work.files, { path, source, id }]);
    open(id);
  }
  function toggle(path: string) {
    fold(
      closed.includes(path)
        ? closed.filter((k) => k !== path)
        : [...closed, path],
    );
  }
  function folder(path: string, depth = 0): React.ReactNode {
    const children = work.files.filter((f) => f.path.startsWith(path));
    const folders = [
      ...new Set(
        children
          .map((f) => f.path.slice(path.length).split("/"))
          .filter((s) => s.length > 1)
          .map((s) => s[0]),
      ),
    ];
    return (
      <>
        {folders.map((d) => (
          <div key={d}>
            <button
              className="folder"
              style={{ paddingLeft: depth * 12 + 14 }}
              onClick={() => toggle(path + d + "/")}
            >
              {closed.includes(path + d + "/") ? (
                <>
                  <ChevronRight />
                  <Folder />
                </>
              ) : (
                <>
                  <ChevronDown />
                  <FolderOpen />
                </>
              )}
              {d}
            </button>
            {!closed.includes(path + d + "/") &&
              folder(path + d + "/", depth + 1)}
          </div>
        ))}
        {children
          .filter((f) => !f.path.slice(path.length).includes("/"))
          .map((f) => (
            <div
              key={f.id}
              style={{ paddingLeft: depth * 12 + 20 }}
              onContextMenu={(e) => {
                const row = e.currentTarget;
                context(e, {
                  "Open file": () => open(f.id),
                  "Rename file": () =>
                    row
                      .querySelector<HTMLButtonElement>("[title='Rename file']")
                      ?.click(),
                  "Duplicate file": async () =>
                    add(
                      await ask(
                        "Duplicate file",
                        f.path.replace(/\.py$/, "_copy.py"),
                      ),
                      f.source,
                    ),
                });
              }}
              className={"file " + (file === f ? "selected" : "")}
            >
              <button onClick={() => open(f.id)} title={f.path}>
                <FileCode2 />
                <span>{f.path.split("/").pop()}</span>
              </button>
              <div className="actions">
                <button
                  title="Rename file"
                  onClick={async () => {
                    const path = await ask("File path", f.path);
                    if (path)
                      alter(
                        work.files.map((v) => (v === f ? { ...v, path } : v)),
                      );
                  }}
                >
                  <Pencil />
                </button>
                <button
                  title="Delete file"
                  aria-label={"Delete " + f.path}
                  onClick={async () => {
                    if (
                      await ask(
                        "Delete " + f.path + "?",
                        undefined,
                        work.files.length === 1
                          ? "The project will start with a new, empty main.py."
                          : "This removes the module from the project.",
                        "Delete",
                      )
                    ) {
                      const files = work.files.filter((v) => v.id !== f.id);
                      if (!files.length)
                        files.push({
                          id: crypto.randomUUID(),
                          path: "main.py",
                          source: "",
                        });
                      setTabs(tabs.filter((id) => id !== f.id));
                      alter(files);
                      if (file.id === f.id) select(files[0].id);
                    }
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
          ))}
      </>
    );
  }
  return (
    <>
      {plugins && <Plugins close={() => setPlugins(false)} />}
      {tree && (
        <aside
          className="left"
          onContextMenu={(e) =>
            context(e, {
              "New file": async () =>
                add(await ask("New Python file", "scene.py")),
              "Import Python": () => input.current?.click(),
            })
          }
        >
          <div className="panelHead">
            Project
            <div className="push" />
            <button
              title="Plugins"
              aria-label="Plugins"
              onClick={() => setPlugins(true)}
            >
              <Puzzle />
            </button>
            <button
              title="Import Python"
              onClick={() => input.current?.click()}
            >
              <Upload />
            </button>
            <input
              type="file"
              accept=".py"
              hidden
              ref={input}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) add(f.name, await f.text());
                input.current!.value = "";
              }}
            />
            <button
              title="New file"
              onClick={async () =>
                add(
                  await ask(
                    "New Python file",
                    "scene.py",
                    "Use a path like scenes/plot.py to create a folder.",
                    "Create",
                  ),
                )
              }
            >
              <FilePlus2 />
            </button>
          </div>
          <details
            className="sceneFiles"
            open={work.files.some((f) => scenes(f.source).length > 0)}
          >
            <summary>Scenes</summary>
            {work.files.flatMap((f) =>
              scenes(f.source).map((name) => (
                <button
                  key={f.id + name}
                  title={f.path}
                  aria-pressed={f.id === file.id && name === scene}
                  onClick={() => {
                    open(f.id);
                    chooseScene(f.id, name);
                    requestAnimationFrame(() => {
                      const view = cm.current?.view;
                      const anchor = f.source.indexOf("class " + name);
                      if (
                        view &&
                        anchor >= 0 &&
                        anchor <= view.state.doc.length
                      )
                        view.dispatch({
                          selection: { anchor },
                          scrollIntoView: true,
                        });
                    });
                  }}
                >
                  <Clapperboard />
                  <span>{name === "Motion" ? f.path.slice(0, -3) : name}</span>
                </button>
              )),
            )}
          </details>
          <div className={closed.includes("") ? "files folded" : "files"}>
            <button className="folder" onClick={() => toggle("")}>
              {closed.includes("") ? (
                <>
                  <ChevronRight />
                  <Folder />
                </>
              ) : (
                <>
                  <ChevronDown />
                  <FolderOpen />
                </>
              )}
              Source
            </button>
            {!closed.includes("") && folder("")}
          </div>
          {library}
        </aside>
      )}
      <section className="editor">
        <div className="tabs">
          <button title="Toggle project files" onClick={toggleTree}>
            <PanelLeft />
          </button>
          <div className="tabScroll">
            {visible.map((f) => (
              <div key={f.id} className={file === f ? "tab selected" : "tab"}>
                <button onClick={() => open(f.id)}>
                  <FileCode2 />
                  <span>{f.path.split("/").pop()}</span>
                </button>
                {visible.length > 1 && (
                  <button
                    title="Close tab"
                    onClick={() => {
                      const rest = visible.filter((v) => v !== f);
                      setTabs(rest.map((v) => v.id));
                      if (file === f) select(rest[0].id);
                    }}
                  >
                    <X />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="push" />
          <button
            title="Find and replace"
            onClick={() => {
              if (cm.current?.view) openSearchPanel(cm.current.view);
            }}
          >
            <Search />
          </button>
          <button
            title="Undo typing"
            onClick={() => {
              if (cm.current?.view) undo(cm.current.view);
            }}
          >
            <Undo2 />
          </button>
          <button
            title="Redo typing"
            onClick={() => {
              if (cm.current?.view) redo(cm.current.view);
            }}
          >
            <Redo2 />
          </button>
          <button
            title="Copy Python"
            onClick={async () => {
              await navigator.clipboard.writeText(file.source);
              notice("Python copied");
            }}
          >
            <Copy />
          </button>
        </div>
        <CodeMirror
          key={file.id}
          className="code"
          ref={cm}
          height="100%"
          theme="none"
          extensions={extensions}
          value={file.source}
          basicSetup={{
            highlightActiveLine: true,
            foldGutter: true,
            autocompletion: true,
            tabSize: 4,
          }}
          onChange={(source) =>
            alter(work.files.map((f) => (f === file ? { ...f, source } : f)))
          }
          onUpdate={(u) => {
            const pos = u.state.selection.main.head,
              l = u.state.doc.lineAt(pos);
            move(l.number + ", Col " + (pos - l.from + 1));
          }}
        />
        <div className="statusbar">
          <FileCode2 />
          <span
            title={sync}
            style={{
              overflow: "hidden",
              whiteSpace: "nowrap",
              textOverflow: "ellipsis",
            }}
          >
            {sync}
          </span>
          <div className="push" />
          <button
            onClick={() => {
              const v = cm.current?.view;
              if (v)
                locate(
                  v.state.doc.lineAt(v.state.selection.main.head).number - 1,
                );
            }}
          >
            Jump to timeline
          </button>
          <button
            title="Go to line"
            onClick={() => {
              if (cm.current?.view) gotoLine(cm.current.view);
            }}
          >
            Ln {cursor}
          </button>
          <span>UTF-8</span>
        </div>
      </section>
    </>
  );
}
