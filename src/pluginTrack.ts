export type TrackPoint = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];
// Time in 60 fps frames, relative x/y and scale, angle, opacity and easing index.
// Match the entire generated block before replacing any source.
export function trackLines(id: string, keys: TrackPoint[], pad: string) {
  const body = [
    "_kinet_keys = " + JSON.stringify(keys),
    "def _kinet_update(mob, dt, keys=_kinet_keys, state=[0, 0, 0, 1, 0, 100]):",
    "    state[0] += dt * 60",
    "    frame = min(state[0], keys[-1][0])",
    "    i = next((n for n, key in enumerate(keys) if key[0] > frame), len(keys))",
    "    a, b = keys[max(0, i-1)], keys[min(i, len(keys)-1)]",
    "    t = max(0, (frame-a[0]) / max(1, b[0]-a[0]))",
    "    u = [t*t*(3-2*t), t, t*t, t*(2-t), 0][a[6]]",
    "    x, y, size, angle, alpha = [a[j]+u*(b[j]-a[j]) for j in range(1, 6)]",
    "    if abs(size-state[3]) > 1e-9: mob.scale(size/state[3])",
    "    if angle != state[4]: mob.rotate((state[4]-angle)*0.017453292519943295, about_point=mob.get_center())",
    "    if alpha != state[5]: mob.set_opacity(alpha/100)",
    "    if x != state[1] or y != state[2]: mob.shift([x-state[1], y-state[2], 0])",
    "    state[1:] = [x, y, size, angle, alpha]",
    id + ".add_updater(_kinet_update)",
  ];
  return body.map(
    (line) =>
      line.replace(/^( +)/, (s) =>
        pad.includes("\t") ? "\t".repeat(s.length / 4) : s,
      ) + "  # Kinet motion",
  );
}
export function matchTrack(
  source: string,
  at: number,
  start: string,
  allowed: Set<string>,
) {
  const token = "_kinet_keys = ";
  if (!source.startsWith(token, at)) return;
  const stop = source.indexOf("  # Kinet motion", at);
  if (stop < 0) return;
  try {
    const keys = JSON.parse(source.slice(at + token.length, stop));
    if (
      !Array.isArray(keys) ||
      !keys.length ||
      !keys.every(
        (k) =>
          Array.isArray(k) &&
          k.length === 7 &&
          k.every(Number.isFinite) &&
          k[3] > 0 &&
          Number.isInteger(k[6]) &&
          k[6] >= 0 &&
          k[6] < 5,
      )
    )
      return;
    for (const id of allowed) {
      const block = trackLines(id, keys, start).join(start);
      if (source.startsWith(block, at))
        return { id, keys: keys as TrackPoint[], end: at + block.length };
    }
  } catch {
    return;
  }
}
