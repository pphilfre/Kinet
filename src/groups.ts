import { sample, insert, clamp, limits, type Layer, type Key } from "./motion";
export function transformGroup(
  layer: Layer,
  before: Layer,
  after: Layer,
  frame: number,
  animate: boolean,
): Layer {
  const a = sample(before.keys, frame),
    b = sample(after.keys, frame);
  if (before.hidden !== after.hidden) return { ...layer, hidden: after.hidden };
  if (
    a.x === b.x &&
    a.y === b.y &&
    a.angle === b.angle &&
    a.size === b.size &&
    a.opacity === b.opacity
  )
    return layer;
  const ratio = b.size / a.size,
    r = ((b.angle - a.angle) * Math.PI) / 180;
  function transform(k: Key) {
    const x = (k.x - a.x) * ratio,
      y = (k.y - a.y) * ratio;
    return {
      ...k,
      x: clamp(
        b.x + x * Math.cos(r) - y * Math.sin(r),
        limits.x[0],
        limits.x[1],
      ),
      y: clamp(
        b.y + x * Math.sin(r) + y * Math.cos(r),
        limits.y[0],
        limits.y[1],
      ),
      size: clamp(k.size * ratio, limits.size[0], limits.size[1]),
      angle: clamp(
        k.angle + b.angle - a.angle,
        limits.angle[0],
        limits.angle[1],
      ),
      opacity: clamp(
        k.opacity + b.opacity - a.opacity,
        limits.opacity[0],
        limits.opacity[1],
      ),
    };
  }
  return {
    ...layer,
    keys:
      animate && layer.keys[0].frame <= frame
        ? insert(layer.keys, transform(sample(layer.keys, frame)))
        : layer.keys.map(transform),
  };
}
