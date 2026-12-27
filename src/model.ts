export const rates = [15, 24, 25, 30, 48, 50, 60];
export type Source = { id: string; path: string; source: string };
export type Work = { name: string; files: Source[] };
export function check(w: Work) {
  if (
    !w.name.trim() ||
    w.name.length > 90 ||
    !w.files.length ||
    w.files.length > 80
  )
    throw Error("Use a project name and 1–80 Python files.");
  const ids = new Set(),
    names = new Set();
  for (const f of w.files) {
    if (
      !/^[\w-]{1,64}$/.test(f.id) ||
      !/^([a-zA-Z_]\w{0,45}\/){0,5}[a-zA-Z_]\w{0,45}\.py$/.test(f.path) ||
      /(^|\/)(con|prn|aux|nul|com[0-9]|lpt[0-9])($|\.|\/)/i.test(f.path)
    )
      throw Error("Use Python paths such as scenes/plot.py, without spaces.");
    if (ids.has(f.id) || names.has(f.path.toLowerCase()))
      throw Error("Duplicate file");
    ids.add(f.id);
    names.add(f.path.toLowerCase());
  }
  if (new TextEncoder().encode(JSON.stringify(w)).length > 450000)
    throw Error("Project exceeds 450 KB.");
  return w;
}
