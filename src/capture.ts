import { positions, type PluginLayout, type Shape } from "./pluginLayout";
export type Sprite = {
  href: string;
  x: number;
  y: number;
  w: number;
  h: number;
};
export function captureSource(
  src: string,
  layout: PluginLayout,
  ids: string[],
) {
  if (ids.length > 36)
    throw Error("Select a scene with at most 36 visible objects.");
  const ordered = [...layout.objects].sort((a, b) => b.at - a.at);
  const last = ordered[0];
  const body = [
    "import manim as _kinet",
    "for _item in [" + ids.join(", ") + "]:",
    "    for _bg in ['#000000','#ffffff']:",
    "        self.clear()",
    "        self.add(_kinet.Rectangle(width=100,height=100,fill_color=_bg,fill_opacity=1,stroke_width=0), _item)",
    "        self.wait(0.4)",
    "return",
  ];
  for (const obj of ordered) {
    const { end, start } = positions(src, obj);
    src =
      src.slice(0, obj.at) +
      (obj === last ? body.map((line) => start + line).join("") : "") +
      src.slice(end);
  }
  return src;
}
// Two backgrounds recover opacity, including black outlines and translucent fills.
export async function extract(url: string, ids: string[]) {
  const local = URL.createObjectURL(await (await fetch(url)).blob());
  const video = document.createElement("video");
  video.muted = true;
  video.crossOrigin = "anonymous";
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const result = new Map<string, Sprite>();
  function wait(event: string) {
    return new Promise<void>((resolve, reject) => {
      const fail = () => {
        clearTimeout(timer);
        reject(Error("Could not decode object images"));
      };
      const timer = setTimeout(fail, 12000);
      video.onerror = fail;
      video.addEventListener(
        event,
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
    });
  }
  try {
    video.preload = "auto";
    const ready = wait("loadeddata");
    video.src = local;
    await ready;
    const w = (canvas.width = video.videoWidth),
      h = (canvas.height = video.videoHeight);
    const crop = document.createElement("canvas");
    async function frame(i: number) {
      const done = wait("seeked");
      video.currentTime = Math.max(
        0.01,
        video.duration - (ids.length * 2 - i) * 0.4 + 0.14,
      );
      await done;
      // Wait for a decoded frame. A seek can finish before the first
      // video texture becomes available to a canvas in WebView2.
      const image = await createImageBitmap(video);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(image, 0, 0);
      image.close();
      const frame = ctx.getImageData(0, 0, w, h);
      if (!frame.data[3])
        throw Error("Object image unavailable. Render objects again.");
      return frame;
    }
    for (const [i, id] of ids.entries()) {
      const black = await frame(i * 2),
        white = await frame(i * 2 + 1);
      let l = w,
        r = 0,
        t = h,
        b = 0;
      const a = black.data,
        d = white.data;
      for (let k = 0; k < a.length; k += 4) {
        const opacity =
          255 -
          (d[k] - a[k] + (d[k + 1] - a[k + 1]) + (d[k + 2] - a[k + 2])) / 3;
        if (opacity < 16) {
          a[k + 3] = 0;
          continue;
        }
        const x = (k / 4) % w,
          y = Math.floor(k / 4 / w);
        l = Math.min(l, x);
        r = Math.max(r, x);
        b = Math.max(b, y);
        t = Math.min(t, y);
        a[k + 3] = opacity;
        for (let j = 0; j < 3; j++) a[k + j] *= 255 / opacity;
      }
      if (l > r) continue;
      crop.width = r - l + 1;
      crop.height = b - t + 1;
      crop.getContext("2d")!.putImageData(black, -l, -t);
      result.set(id, {
        href: crop.toDataURL(),
        x: ((r + l + 1) / 2 - w / 2) / h,
        y: (h / 2 - (b + t + 1) / 2) / h,
        w: crop.width / h,
        h: crop.height / h,
      });
    }
    if (!result.size) throw Error("Scene returned no visible objects");
    return result;
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(local);
  }
}
export function position(s: Shape, img: Sprite, height: number) {
  return {
    ...s,
    x: img.x * height + s.pose.x,
    y: img.y * height + s.pose.y,
    w: img.w * height * s.pose.scale,
    h: img.h * height * s.pose.scale,
  };
}
