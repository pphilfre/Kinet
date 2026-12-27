import { context } from "./context";
import { useEffect, useState } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import raw from "rehype-raw";
import sanitize from "rehype-sanitize";

type Info = {
  description: string;
  description_content_type?: string;
  summary: string;
  requires_python?: string;
  requires_dist?: string[];
};
const cache = new Map<string, Info>();
function https(value?: string) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.href;
  } catch {
    return;
  }
}
function Illustration({ src, alt }: { src?: string; alt?: string }) {
  const [failed, fail] = useState(false);
  const url = https(src);
  if (!url || failed)
    return alt ? <span className="missingImage">{alt}</span> : null;
  return (
    <img
      onContextMenu={(e) => context(e, {})}
      src={url}
      alt={alt || ""}
      referrerPolicy="no-referrer"
      decoding="async"
      loading="lazy"
      onError={() => fail(true)}
    />
  );
}
export default function Readme({
  name,
  version,
}: {
  name: string;
  version: string;
}) {
  const key = encodeURIComponent(name) + "/" + encodeURIComponent(version);
  const [info, set] = useState<Info | undefined>(() => cache.get(key));
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (cache.has(key)) return;
    const request = new AbortController();
    const timeout = setTimeout(() => request.abort(), 12000);
    let mounted = true;
    fetch("https://pypi.org/pypi/" + key + "/json", {
      signal: request.signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data: Info = (await response.json()).info;
        if (!data || typeof data.description !== "string") throw Error();
        if (!mounted) return;
        if (cache.size >= 24) cache.delete(cache.keys().next().value!);
        cache.set(key, data);
        set(data);
      })
      .catch(() => {
        if (mounted) fail(true);
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      mounted = false;
      request.abort();
      clearTimeout(timeout);
    };
  }, [key, attempt]);
  if (failed)
    return (
      <p>
        Couldn’t load the PyPI description.{" "}
        <button
          onClick={() => {
            fail(false);
            retry(attempt + 1);
          }}
        >
          Retry
        </button>
      </p>
    );
  if (!info) return <p role="status">Loading PyPI description…</p>;
  const text = info.description.trim();
  const manim = info.requires_dist?.find(
    (d) => /^manim\b(?!-)/i.test(d) && !d.includes("extra =="),
  );
  return (
    <>
      <small className="packageMeta">
        {[
          info.requires_python && "Python " + info.requires_python,
          manim,
          "PyPI · " + version,
        ]
          .filter(Boolean)
          .join("   /   ")}
      </small>
      {!text ? (
        <p>{info.summary || "This release has no description."}</p>
      ) : text.length > 160000 ||
        /plain|rst/i.test(info.description_content_type || "") ? (
        <pre>
          {text.slice(0, 160000)}
          {text.length > 160000 ? "…" : ""}
        </pre>
      ) : (
        <Markdown
          remarkPlugins={[gfm]}
          rehypePlugins={[raw, sanitize]}
          allowedElements={[
            "p",
            "strong",
            "em",
            "del",
            "b",
            "i",
            "blockquote",
            "code",
            "pre",
            "h1",
            "h2",
            "h3",
            "h4",
            "h5",
            "h6",
            "ol",
            "ul",
            "li",
            "table",
            "thead",
            "tbody",
            "th",
            "tr",
            "td",
            "img",
            "a",
            "br",
            "hr",
            "sub",
            "sup",
            "kbd",
            "details",
            "summary",
            "div",
            "span",
          ]}
          unwrapDisallowed
          components={{
            img: ({ src, alt }) => (
              <Illustration
                src={typeof src === "string" ? src : undefined}
                alt={alt}
              />
            ),
            a: ({ href, children }) =>
              https(href) ? (
                <a href={https(href)} target="_blank" rel="noreferrer noopener">
                  {children}
                </a>
              ) : (
                <>{children}</>
              ),
            table: ({ children }) => (
              <div className="readmeTable">
                <table>{children}</table>
              </div>
            ),
          }}
        >
          {text}
        </Markdown>
      )}
    </>
  );
}
