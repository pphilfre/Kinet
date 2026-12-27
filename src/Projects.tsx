import { Artwork, transform } from "./MotionEditor";
import { sample } from "./motion";
import { media } from "./desktop";
import { Cover } from "./Cover";
import { patch, scenes, saveLocal } from "./workspace";
import { desktop, showFolder } from "./desktop";
import { decode } from "./motion";
import { notice } from "./dialog";
import {
  Star,
  Archive,
  ChevronDown,
  LayoutGrid,
  List,
  Ellipsis,
  Play,
  Clock3,
  Layers,
  FolderOpen,
  Clapperboard,
  ArrowUpDown,
} from "lucide-react";
import { useState } from "react";
import {
  House,
  Settings2,
  Search,
  Folder,
  Plus,
  FileCode2,
  Upload,
} from "lucide-react";
import { local } from "./workspace";
import { context } from "./context";

function when(stamp: number) {
  const mins = Math.floor((Date.now() - stamp) / 60000);
  return mins < 1
    ? "Just now"
    : mins < 60
      ? mins + " min ago"
      : mins < 1440
        ? Math.floor(mins / 60) + " hr ago"
        : new Date(stamp).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
          });
}
export function Projects({
  open,
  create,
  restore,
  current,
}: {
  open: (id: string) => void;
  create: (visual: boolean, demo?: boolean) => void;
  restore: () => void;
  current: string;
}) {
  const [page, go] = useState("Home"),
    [search, find] = useState(""),
    [filter, setFilter] = useState("All"),
    [sort, order] = useState("Last edited"),
    [list, view] = useState(localStorage.view === "list"),
    [, refresh] = useState(0);
  const entries = local();
  const ids = Object.keys(entries);
  const sampleOrder = [
    "demo",
    "orbit",
    "fourier",
    "fields",
    "euler",
    "arc",
    "complex",
  ];
  const recent = ids
    .filter((id) => !entries[id].archived)
    .sort(
      (a, b) =>
        entries[b].modified - entries[a].modified ||
        sampleOrder.indexOf(a) - sampleOrder.indexOf(b),
    );
  const featured = recent.includes(current) ? current : recent[0];
  const visible = page === "Home" && !search && filter === "All" && featured;
  const visual = (id: string) =>
    entries[id].work.files.some((f) => !!decode(f.source));
  const rows = (
    page === "Archive" ? ids.filter((k) => entries[k].archived) : recent
  ).filter(
    (id) =>
      id !== visible &&
      (page !== "Favorites" || entries[id].favorite) &&
      entries[id].work.name.toLowerCase().includes(search.toLowerCase()) &&
      (filter === "All" || visual(id) === (filter === "Motion")),
  );
  if (sort === "Name")
    rows.sort((a, b) =>
      entries[a].work.name.localeCompare(entries[b].work.name),
    );
  function change(p: string) {
    go(p);
    find("");
    setFilter("All");
  }
  function menu(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    const entry = entries[id];
    function edit(p: Partial<typeof entry>) {
      patch(id, p);
      refresh((x) => x + 1);
    }
    context(
      e,
      entry.archived
        ? { "Restore project": () => edit({ archived: false }) }
        : {
            "Open project": () => open(id),
            [entry.favorite ? "Remove from favorites" : "Add to favorites"]:
              () => edit({ favorite: !entry.favorite }),
            "Duplicate project": () => {
              try {
                const key = crypto.randomUUID();
                saveLocal(key, {
                  ...entry.work,
                  name: entry.work.name.slice(0, 84) + " copy",
                });
                patch(key, { art: entry.art });
                open(key);
              } catch (e) {
                notice(String(e));
              }
            },
            "Archive project": () => edit({ archived: true }),
          },
    );
  }
  const more = (id: string) => (
    <button
      title={"Options for " + entries[id].work.name}
      className="more"
      onClick={(e) => menu(e, id)}
    >
      <Ellipsis />
    </button>
  );
  function art(id: string) {
    const entry = entries[id];
    if (entry.art) return <Cover art={entry.art} />;
    const board = entry.work.files.map((f) => decode(f.source)).find(Boolean);
    if (board?.layers.length) {
      const frame = Math.max(
        ...board.layers.map((l) => l.keys[0].frame),
        Math.round(board.end * 0.35),
      );
      return (
        <svg
          className="cover"
          viewBox="0 0 1280 720"
          style={{ background: board.bg }}
        >
          {board.layers
            .filter((l) => !l.hidden)
            .map((l) => {
              const p = sample(l.keys, frame);
              return (
                <g
                  key={l.id}
                  fill={l.color}
                  transform={transform(p)}
                  opacity={p.opacity / 100}
                >
                  <Artwork l={l} p={p} />
                </g>
              );
            })}
        </svg>
      );
    }
    const clip = JSON.parse(localStorage["studio-clips:" + id] || "{}")
      .clips?.[0];
    if (clip)
      return (
        <video
          className="cover"
          muted
          preload="metadata"
          src={media(clip.id) + "#t=0.3"}
        />
      );
    return <Cover visual={!!board} />;
  }
  const hero = entries[featured];
  const count = hero
    ? hero.work.files.reduce((n, f) => n + scenes(f.source).length, 0)
    : 0;
  return (
    <div className="libraryPage">
      <aside>
        {Object.entries({
          Home: House,
          "All projects": Folder,
          Favorites: Star,
          Archive,
        }).map(([name, Icon]) => (
          <button
            key={name}
            aria-pressed={page === name}
            onClick={() => change(name)}
          >
            <Icon />
            {name}
          </button>
        ))}
        <hr />
        <h4>Recent projects</h4>
        {[featured, ...recent.filter((k) => k !== featured)]
          .filter(Boolean)
          .slice(0, 4)
          .map((id) => (
            <button key={id} className="recent" onClick={() => open(id)}>
              {art(id)}
              <span>
                {entries[id].work.name}
                <small>{when(entries[id].modified)}</small>
              </span>
            </button>
          ))}
        <div className="push" />
        {desktop && (
          <button onClick={showFolder}>
            <FolderOpen />
            Workspace folder
          </button>
        )}
        <button
          onClick={() =>
            document
              .querySelector<HTMLDialogElement>(".preferences")
              ?.showModal()
          }
        >
          <Settings2 />
          Preferences
        </button>
      </aside>
      <article>
        <div className="shelf">
          <h1>{page === "Home" ? "Projects" : page}</h1>
          <div className="bar">
            <div className="split">
              <button className="blue" onClick={() => create(true)}>
                <Plus />
                New project
              </button>
              <button
                className="blue"
                title="Project type"
                onClick={(e) =>
                  context(e, {
                    "Motion project": () => create(true),
                    "Quadratic Demo": () => create(true, true),
                    "Python project": () => create(false),
                  })
                }
              >
                <ChevronDown />
              </button>
            </div>
            <button className="import" onClick={restore}>
              <Upload />
              Import project
            </button>
            <label>
              <Search />
              <input
                type="search"
                placeholder="Search projects…"
                value={search}
                onChange={(e) => find(e.target.value)}
              />
            </label>
          </div>
          {visible && (
            <>
              <h2>Continue editing</h2>
              <section
                className="feature"
                onContextMenu={(e) => menu(e, featured)}
              >
                <button
                  className="artButton"
                  title={"Open " + hero.work.name}
                  onClick={() => open(featured)}
                >
                  {art(featured)}
                </button>
                <div>
                  <h3>{hero.work.name}</h3>
                  <p>
                    <Folder />
                    Projects / {hero.work.files[0].path}
                  </p>
                  <p>
                    <Clock3 />
                    {when(hero.modified)}
                    <i />
                    <Clapperboard />
                    {count} {count === 1 ? "scene" : "scenes"}
                  </p>
                </div>
                <button className="blue" onClick={() => open(featured)}>
                  <Play />
                  Continue
                </button>
                {more(featured)}
              </section>
            </>
          )}
          <div className="bar filters">
            <h2>
              {search
                ? "Search results"
                : page === "Home"
                  ? "All projects"
                  : rows.length + " projects"}
            </h2>
            <div className="switch">
              {["All", "Motion", "Python"].map((name, i) => {
                const Icon = [Folder, Layers, FileCode2][i];
                return (
                  <button
                    key={name}
                    aria-pressed={filter === name}
                    onClick={() => setFilter(name)}
                  >
                    <Icon />
                    {name}
                  </button>
                );
              })}
            </div>
            <label className="sort">
              <ArrowUpDown />
              <select
                aria-label="Sort projects"
                value={sort}
                onChange={(e) => order(e.target.value)}
              >
                <option>Last edited</option>
                <option>Name</option>
              </select>
            </label>
            <div className="switch">
              {[LayoutGrid, List].map((Icon, i) => (
                <button
                  key={i}
                  aria-pressed={list === !!i}
                  title={i ? "List view" : "Grid view"}
                  onClick={() => {
                    view(!!i);
                    localStorage.view = i ? "list" : "grid";
                  }}
                >
                  <Icon />
                </button>
              ))}
            </div>
          </div>
          <div className={list ? "cards listView" : "cards"}>
            {rows.map((id) => {
              const entry = entries[id],
                Icon = visual(id) ? Layers : FileCode2;
              return (
                <section key={id} onContextMenu={(e) => menu(e, id)}>
                  <button
                    className="card"
                    onClick={(e) => (entry.archived ? menu(e, id) : open(id))}
                  >
                    {art(id)}
                    <span>
                      <strong>
                        {entry.favorite && <Star fill="#ffbf51" />}
                        {entry.work.name}
                      </strong>
                      <small>
                        <Icon />
                        {visual(id) ? "Motion" : "Python"} project
                        <i />
                        {when(entry.modified)}
                      </small>
                    </span>
                  </button>
                  {more(id)}
                </section>
              );
            })}
          </div>
          {!rows.length && (
            <div className="empty">
              {search || filter !== "All"
                ? "No matching projects"
                : page === "Archive"
                  ? "Archived projects will appear here."
                  : page === "Favorites"
                    ? "Use the project menu to add a favorite."
                    : "Create a new project or import a source ZIP."}
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
