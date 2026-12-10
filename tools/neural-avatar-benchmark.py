#!/usr/bin/env python3
"""Offline benchmark for prepared LivePortrait and MuseTalk 1.5 installations.

Use separate Python environments. This does not install models, rent a GPU,
upload media, or start a web server. Requires ffmpeg/ffprobe on PATH.
See tools/neural-avatar-benchmark.md for setup and usage.
"""
import argparse
import json
import re
import shutil
import subprocess
import time
from pathlib import Path


def run(cmd, cwd=None):
    print("+", *map(str, cmd), flush=True)
    t = time.monotonic()
    subprocess.run([str(x) for x in cmd], cwd=cwd, check=True)
    return round(time.monotonic() - t, 3)


def existing(value):
    p = Path(value).expanduser().resolve(strict=True)
    if not p.is_file():
        raise argparse.ArgumentTypeError(f"Not a file: {p}")
    return p


def interpreter(value):
    # Preserve the virtual environment path; resolving its symlink can bypass it.
    p = Path(value).expanduser().absolute()
    if not p.is_file():
        raise argparse.ArgumentTypeError(f"Interpreter missing: {p}")
    return p


def check_model(root, files):
    for f in files:
        if not (root / f).is_file():
            raise SystemExit(f"Missing model dependency: {root / f}")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--portrait", required=True, type=existing)
    p.add_argument("--driving", required=True, type=existing)
    p.add_argument("--speech", required=True, type=existing)
    p.add_argument("--live-root", required=True, type=Path)
    p.add_argument("--live-python", required=True, type=interpreter)
    p.add_argument("--muse-root", required=True, type=Path)
    p.add_argument("--muse-python", required=True, type=interpreter)
    p.add_argument("--output", required=True, type=Path, help="New empty output directory")
    p.add_argument("--seconds", type=float, default=8)
    a = p.parse_args()
    if not 2 <= a.seconds <= 15:
        p.error("--seconds must be between 2 and 15")
    for exe in ("ffmpeg", "ffprobe"):
        if not shutil.which(exe):
            p.error(f"{exe} not found on PATH")
    live, muse = a.live_root.resolve(strict=True), a.muse_root.resolve(strict=True)
    check_model(live, ["inference.py"])
    check_model(muse, ["scripts/inference.py", "models/musetalkV15/unet.pth",
                       "models/musetalkV15/musetalk.json"])
    out = a.output.resolve()
    # Upstream MuseTalk uses unquoted shell commands for some paths. Restrict
    # our generated input/output paths to safe ASCII characters.
    if not re.fullmatch(r"/[A-Za-z0-9_./-]+", str(out)):
        p.error("Use a Linux output path without spaces or shell characters, e.g. /tmp/avatar-test")
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()):
        p.error("--output must be empty; prior results will not be overwritten")
    photo, drive, wav = out/"portrait.png", out/"driving.mp4", out/"speech.wav"
    run(["ffmpeg", "-nostdin", "-v", "error", "-i", a.portrait, "-frames:v", "1",
         "-vf", "scale=640:640:force_original_aspect_ratio=decrease", photo])
    run(["ffmpeg", "-nostdin", "-v", "error", "-i", a.driving, "-t", a.seconds,
         "-an", "-vf", "fps=25,scale=640:640:force_original_aspect_ratio=decrease:force_divisible_by=2",
         "-c:v", "libx264", "-pix_fmt", "yuv420p", drive])
    run(["ffmpeg", "-nostdin", "-v", "error", "-i", a.speech, "-t", a.seconds,
         "-vn", "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", wav])
    def duration(f):
        return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries",
          "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(f)], text=True).strip())
    if duration(wav) < 2 or duration(drive) < 2:
        p.error("Speech and driving clip must each be at least two seconds")
    report = {"scope": "Offline subprocess wall time, includes model loading; not live latency",
              "results": [], "speech_seconds": duration(wav), "driving_seconds": duration(drive)}
    report_file = out/"benchmark.json"
    def save():
        report_file.write_text(json.dumps(report, indent=2), encoding="utf-8")
    save()
    # LivePortrait writes both animation and a comparison montage. Use only
    # the animation, never the montage, as the MuseTalk input.
    live_out = out/"live"
    live_out.mkdir()
    t = run([a.live_python, "inference.py", "-s", photo, "-d", drive,
             "--flag_crop_driving_video", "--output-dir", live_out], cwd=live)
    candidates = [x for x in live_out.glob("*.mp4") if not x.stem.endswith("_concat")]
    if len(candidates) != 1 or candidates[0].stat().st_size == 0:
        raise SystemExit(f"Expected one LivePortrait animation, found {candidates}")
    live_video = out/"liveportrait.mp4"
    shutil.copyfile(candidates[0], live_video)
    report["results"].append({"model": "LivePortrait", "video": live_video.name,
                              "render_seconds": t, "cost_usd": None})
    save()
    # Use a stationary video for the MuseTalk baseline. This also avoids the
    # upstream still-image cleanup bug and holds FPS constant across tests.
    still_video = out/"still.mp4"
    run(["ffmpeg", "-nostdin", "-v", "error", "-loop", "1", "-i", photo,
         "-t", str(duration(wav)), "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2,fps=25",
         "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", still_video])
    # JSON is a valid YAML subset; avoids injecting unescaped user paths into YAML.
    for model, visual in [("MuseTalk 1.5", still_video), ("Combined", live_video)]:
        slug = "musetalk" if model.startswith("Muse") else "combined"
        config = out/f"{slug}.yaml"
        config.write_text(json.dumps({"task_0": {"video_path": str(visual),
                                                "audio_path": str(wav)}}), encoding="utf-8")
        result_dir = out/slug
        result_dir.mkdir()
        t = run([a.muse_python, "-m", "scripts.inference", "--inference_config", config,
                 "--result_dir", result_dir, "--unet_model_path", "models/musetalkV15/unet.pth",
                 "--unet_config", "models/musetalkV15/musetalk.json", "--version", "v15",
                 "--fps", "25", "--ffmpeg_path", Path(shutil.which("ffmpeg")).parent], cwd=muse)
        candidates = [x for x in result_dir.rglob("*.mp4") if not x.name.startswith("temp_") and not x.stem.endswith("_concat") and x.stat().st_size>0]
        if len(candidates) != 1:
            raise SystemExit(f"Expected one {model} output, found {candidates}; inspect {result_dir}")
        final = out/f"{slug}.mp4"
        shutil.copyfile(candidates[0], final)
        if abs(duration(final)-duration(wav)) > .5:
            raise SystemExit(f"{model} output duration differs from speech; inspect {final}")
        report["results"].append({"model": model, "video": final.name,
                                  "render_seconds": t, "cost_usd": None})
        save()
    print("Import the three MP4s into Neural Avatar Lab. Report:", report_file)


if __name__ == "__main__":
    main()
