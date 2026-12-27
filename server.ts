import { createServer } from "vite";
import { createReadStream, existsSync, statSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { join, resolve } from "node:path";
import { rates, check, type Work } from "./src/model";
import { randomUUID } from "node:crypto";
const host = "127.0.0.1",
  port = Number(process.env.KINET_PORT || 5173),
  origin = "http://" + host + ":" + port;
const python = resolve(
  process.platform === "win32"
    ? ".venv/Scripts/python.exe"
    : ".venv/bin/python",
);
const gxPython = resolve(
  process.platform === "win32" ? "src-tauri/gx/python.exe" : ".gx/bin/python",
);
const root = resolve(".renders");
type Job = { state: "running" | "failed" | "ready"; log: string };
const stops = new Map<string, () => void>();
function supervise(key: string, child: ReturnType<typeof spawn>, job: Job) {
  function stop(reason: string) {
    if (!child.pid || job.state !== "running") return;
    job.log = reason;
    job.state = "failed";
    if (process.platform === "win32")
      spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
        windowsHide: true,
      });
    else child.kill();
  }
  const timer = setTimeout(
    () => stop("Render timed out after 30 minutes."),
    1800000,
  );
  stops.set(key, () => stop("Render cancelled."));
  child.once("close", () => {
    clearTimeout(timer);
    stops.delete(key);
    setTimeout(() => jobs.delete(key), 3600000).unref();
  });
}
const jobs = new Map<string, Job>();
function joinClips(
  key: string,
  ids: string[],
  trim?: [number, number],
  q: keyof typeof presets = "h",
  fps = 60,
  crf = 17,
) {
  if (!rates.includes(fps) || !Object.hasOwn(presets, q))
    throw Error("Invalid output settings");
  if (
    trim &&
    (ids.length !== 1 ||
      !Array.isArray(trim) ||
      trim.length !== 2 ||
      !trim.every(Number.isFinite) ||
      trim[0] < 0 ||
      trim[1] - trim[0] < 0.05)
  )
    throw Error("Invalid trim");
  if (!Array.isArray(ids) || !ids.length || ids.length > 60)
    throw Error("Select 1–60 clips");
  const files = ids.map((id) => {
    if (id === "demo") return resolve("public/example.mp4");
    if (!/^[a-f0-9-]{36}$/.test(id)) throw Error("Invalid clip");
    const file = join(root, id, "video.mp4");
    if (!existsSync(file)) throw Error("Missing clip. Render it again.");
    return file;
  });
  const dir = join(root, key);
  mkdirSync(dir, { recursive: true });
  const job: Job = { state: "running", log: "Combining clips…" };
  jobs.set(key, job);
  const proc = spawn(
    python,
    [
      "runner/join.py",
      dir,
      JSON.stringify(trim || null),
      presets[q].split("p")[0],
      String(fps),
      ...files,
    ],
    {
      env: { ...process.env, KINET_CRF: String(crf) },
      windowsHide: true,
    },
  );
  supervise(key, proc, job);
  proc.stderr.on("data", (data) => (job.log = (job.log + data).slice(-3000)));
  proc.on("error", (e) => {
    job.state = "failed";
    job.log = String(e);
  });
  proc.on("close", (code) => (job.state = code === 0 ? "ready" : "failed"));
  return key;
}
const presets = {
  l: "480p60",
  m: "720p60",
  h: "1080p60",
  p: "1440p60",
  k: "2160p60",
};
function run(
  key: string,
  w: Work,
  path: string,
  scene: string,
  q: keyof typeof presets,
  fps = 60,
  engine = "gx",
  temporary = false,
  encoder = "libx264",
  crf = 17,
) {
  const runtime = engine === "ce" ? python : gxPython;
  if (!existsSync(runtime))
    throw Error("Missing Python runtime. See README for renderer setup.");
  if (
    !rates.includes(fps) ||
    !Object.hasOwn(presets, q) ||
    !/^[a-zA-Z_]\w{0,90}$/.test(scene) ||
    !w.files.some((f) => f.path === path)
  )
    throw Error("Choose a Python file, scene and quality.");
  if ([...jobs.values()].some((j) => j.state === "running"))
    throw Error("A local render is already running.");
  const dir = join(root, key);
  mkdirSync(dir, { recursive: true });
  const job: Job = { state: "running", log: "" };
  jobs.set(key, job);
  const env: NodeJS.ProcessEnv = {
    PYTHONUTF8: "1",
    PYTHONUNBUFFERED: "1",
  };
  for (const k of [
    "PATH",
    "SystemRoot",
    "APPDATA",
    "LOCALAPPDATA",
    "PROGRAMDATA",
    "USERPROFILE",
    "HOME",
    "TEMP",
    "TMP",
    "COMSPEC",
    "WINDIR",
    "PATHEXT",
    "LANG",
    "FONTCONFIG_PATH",
  ])
    if (process.env[k]) env[k] = process.env[k];
  const proc = spawn(
    runtime,
    ["-I", "-B", "-u", "-X", "utf8", resolve("runner/render.py")],
    { cwd: dir, windowsHide: true, env },
  );
  proc.stdin.on("error", (e) => {
    job.log += String(e);
  });
  proc.stdin.end(
    JSON.stringify({
      work: w,
      path,
      scene,
      q,
      fps,
      engine,
      temporary,
      encoder,
      crf,
    }),
  );
  const log = (s: Buffer) => (job.log = (job.log + s.toString()).slice(-12000));
  supervise(key, proc, job);
  proc.stdout.on("data", log);
  proc.stderr.on("data", log);
  proc.on("error", (e) => {
    job.log = String(e);
    job.state = "failed";
  });
  proc.on("close", (code) => {
    if (job.state === "failed") return;
    job.state =
      code === 0 && existsSync(join(dir, "video.mp4")) ? "ready" : "failed";
  });
  return key;
}
import {
  createServer as http,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import sirv from "sirv";
async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  try {
    if (
      !["localhost:" + port, host + ":" + port].includes(
        req.headers.host || "",
      ) ||
      req.headers["sec-fetch-site"] === "cross-site" ||
      (req.headers.origin &&
        req.headers.origin !== "http://" + req.headers.host)
    )
      throw Error("Local access only");
    if (req.method === "POST") {
      if (
        req.headers.origin !== "http://" + req.headers.host ||
        req.headers["x-kinet"] !== "reviewed" ||
        req.headers["content-type"] !== "application/json"
      )
        throw Error("Review Python locally first");
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 500000) throw Error("Too large");
      }
      const {
        work,
        path,
        scene,
        q,
        fps,
        clips,
        cancel,
        trim,
        requestId,
        crf = 17,
        engine,
        encoder,
        temporary,
      } = JSON.parse(body);
      if (req.url === "/inventory" || req.url === "/catalogue") {
        const child = spawn(
          python,
          ["-I", resolve("runner/plugins.py"), req.url.slice(1)],
          { windowsHide: true },
        );
        let result = "",
          message = "";
        child.stdout.on("data", (chunk) => (result += chunk));
        child.stderr.on("data", (chunk) => (message += chunk));
        child.on("error", (e) => (message = String(e)));
        child.on("close", (code) =>
          res.end(
            code === 0
              ? result
              : JSON.stringify({ error: message || "Python unavailable" }),
          ),
        );
        return;
      }
      if (req.url === "/inspect") {
        const child = spawn(
          python,
          ["-B", "-X", "utf8", "runner/inspect_scene.py"],
          { windowsHide: true },
        );
        let output = "";
        child.stdout.on("data", (chunk) => (output += chunk));
        child.on("error", () =>
          res.end(JSON.stringify({ error: "Python unavailable" })),
        );
        child.on("close", () => {
          if (!res.writableEnded)
            res.end(
              output || JSON.stringify({ error: "Could not read scene" }),
            );
        });
        child.stdin.end(body);
        return;
      }
      if (cancel) {
        stops.get(cancel)?.();
        res.end("{}");
        return;
      }
      const key = requestId ?? randomUUID();
      if (
        typeof key !== "string" ||
        !/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(
          key,
        ) ||
        existsSync(join(root, key))
      )
        throw Error("Invalid or duplicate render ID");
      if (stops.size)
        throw Error(
          "Another render is running. Wait for it to finish or cancel it in its project.",
        );
      if (![14, 17, 23].includes(crf)) throw Error("Invalid quality");
      if (clips) {
        res.end(
          JSON.stringify({ key: joinClips(key, clips, trim, q, fps, crf) }),
        );
        return;
      }
      res.end(
        JSON.stringify({
          key: run(
            key,
            check(work),
            path,
            scene,
            q,
            fps,
            engine,
            temporary,
            encoder,
            crf,
          ),
        }),
      );
      return;
    }
    const [key, part] = req.url!.slice(1).split("/");
    if (!/^[a-f0-9-]{36}$/.test(key)) throw Error("Invalid render");
    const file = join(root, key, "video.mp4");
    if (part === "video" && existsSync(file)) {
      const size = statSync(file).size;
      const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
      const start = Number(range?.[1] || 0),
        end = Math.min(size - 1, Number(range?.[2] || size - 1));
      if (start > end) {
        res.writeHead(416);
        res.end();
        return;
      }
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Content-Type", "video/mp4");
      res.setHeader("Content-Length", end - start + 1);
      if (range) {
        res.statusCode = 206;
        res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
      }
      if (req.method === "HEAD") res.end();
      else createReadStream(file, { start, end }).pipe(res);
      return;
    }
    const job = jobs.get(key);
    if (!job && existsSync(file)) {
      res.end(JSON.stringify({ state: "ready", log: "" }));
      return;
    }
    if (!job) throw Error("Render interrupted. Please retry.");
    res.end(JSON.stringify(job));
  } catch (e) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: String(e) }));
  }
}
if (process.argv.includes("--release")) {
  if (!existsSync("dist/index.html")) throw Error("Run npm run build first");
  const serve = sirv("dist", { etag: true });
  http((req, res) => {
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; object-src 'none'; font-src 'self' data:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'",
    );
    if (req.url?.startsWith("/api/render")) {
      req.url = req.url.slice(11) || "/";
      void handler(req, res);
      return;
    }
    serve(req, res);
  }).listen(port, host, () => console.log(origin));
} else {
  const vite = await createServer({
    server: {
      host,
      port,
      strictPort: true,
      cors: false,
      fs: {
        deny: [
          ".env",
          ".env.*",
          "**/.git/**",
          "**/.renders/**",
          "**/.venv/**",
          "**/.gx/**",
          "**/.test/**",
          "**/src-tauri/**",
          "*.{crt,pem}",
        ],
      },
      watch: {
        ignored: [
          "**/src-tauri/**",
          "**/.renders/**",
          "**/.test/**",
          "**/.venv/**",
          "**/.gx/**",
        ],
      },
    },
    plugins: [
      {
        name: "manim-local",
        configureServer(s) {
          s.middlewares.use("/api/render", handler);
        },
      },
    ],
  });
  await vite.listen();
  vite.printUrls();
}
