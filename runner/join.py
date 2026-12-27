"""Normalize Manim clips and concatenate them, preserving optional audio."""
import subprocess
import os
import sys
import json
from pathlib import Path
import av
from imageio_ffmpeg import get_ffmpeg_exe

target = Path(sys.argv[1])
trim = json.loads(sys.argv[2])
ffmpeg = get_ffmpeg_exe()
sources = sys.argv[3:]
height, fps = 1080, 60
if sources[0].isdigit():
    height, fps = map(int, sources[:2])
    sources = sources[2:]
width = round(height * 8 / 9) * 2
with av.open(sources[0]) as first:
    stream = first.streams.video[0]
    if stream.width < stream.height:
        width, height = height, width
    elif stream.width == stream.height:
        width = height
manifest = target / "clips.txt"
with manifest.open("w", encoding="ascii") as out:
    for index, source in enumerate(sources):
        with av.open(source) as media:
            sound = bool(media.streams.audio)
            seconds = media.duration / av.time_base
        name = f"segment-{index}.mp4"
        args = [ffmpeg, "-loglevel", "error", "-i", source]
        if trim:
            start, end = trim
            args[3:3] = ["-ss", str(start)]
            seconds = min(end, seconds) - start
            if seconds <= 0:
                raise ValueError("Trim starts past the end of the clip")
        if not sound:
            args += ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]
        subprocess.run(args + ["-vf", f"scale={width}:{height}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={fps}",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", os.environ.get("KINET_CRF","17"), "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-ar", "48000", "-ac", "2", "-af", "apad",
            "-t", str(seconds), str(target / name)], check=True)
        out.write(f"file '{name}'\n")
subprocess.run([ffmpeg, "-loglevel", "error", "-f", "concat", "-i", str(manifest),
                "-c", "copy", "-movflags", "+faststart", str(target / "video.mp4")], check=True)






