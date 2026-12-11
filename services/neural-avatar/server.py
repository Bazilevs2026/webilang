"""Private short-clip animation benchmark. Not a real-time streaming service.
Diagnostic mode uses a waveform video only. Neural backends require separate installations.
"""
import asyncio
import hmac
import io
import os
from pathlib import Path
import shutil
import signal
import tempfile
import time
import wave

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask
from flashhead_backend import flashhead_config, flashhead_ready, flashhead_command

MODE = os.environ.get("AVATAR_BACKEND", "diagnostic")
TOKEN = os.environ.get("AVATAR_BENCHMARK_TOKEN", "")
MAX_SECONDS = 15
MAX_BYTES = 6 * 1024 * 1024
TARGET_RATE = 16000 if MODE == "flashhead-pro" else 24000
app = FastAPI(title="Private Webilang animation benchmark", docs_url=None,
              redoc_url=None, openapi_url=None)
lock = asyncio.Lock()


def require_token(request):
    if len(TOKEN) < 32:
        raise HTTPException(503, "Configure a strong benchmark token")
    supplied = request.headers.get("authorization", "")
    if not hmac.compare_digest(supplied.encode(), ("Bearer " + TOKEN).encode()):
        raise HTTPException(401, "Unauthorized")


def inspect_wav(data):
    try:
        with wave.open(io.BytesIO(data), "rb") as wav:
            rate, count = wav.getframerate(), wav.getnframes()
            if (wav.getnchannels() != 1 or wav.getsampwidth() != 2 or
                    wav.getcomptype() != "NONE" or rate not in (16000, 24000, 32000, 44100, 48000)):
                raise ValueError("Expected mono PCM16 WAV at a supported sample rate")
            if count < rate // 2 or count > MAX_SECONDS * rate:
                raise ValueError("Audio must be 0.5–15 seconds")
            pcm = wav.readframes(count)
            if len(pcm) != count * 2:
                raise ValueError("Truncated WAV")
            if not any(abs(int.from_bytes(pcm[i:i+2], "little", signed=True)) >= 100
                       for i in range(0, len(pcm), 2)):
                raise ValueError("No appreciable audio signal")
            return rate, count / rate
    except (wave.Error, EOFError, ValueError, OverflowError) as exc:
        raise HTTPException(400, str(exc)) from exc


def backend_ready():
    if not shutil.which("ffmpeg"):
        return False
    if MODE == "diagnostic":
        return True
    if MODE == "flashhead-pro":
        return flashhead_ready()
    if MODE != "aura":
        return False
    # Operator must confirm the specific use is permitted, not merely unpaid.
    return (os.environ.get("AVATAR_AURA_USE_APPROVED") == "1"
            and Path(os.environ.get("AVATAR_AURA_DIR", "/nonexistent"), "generate.py").is_file()
            and Path(os.environ.get("AVATAR_PORTRAIT", "/nonexistent")).is_file()
            and bool(shutil.which("uv")) and bool(shutil.which("nvidia-smi")))


async def run_process(args, timeout, cwd=None, env=None):
    process = await asyncio.create_subprocess_exec(
        *args, cwd=cwd, env=env, stdout=asyncio.subprocess.DEVNULL,
        stderr=asyncio.subprocess.DEVNULL, start_new_session=True)
    try:
        await asyncio.wait_for(process.wait(), timeout)
    except (asyncio.TimeoutError, asyncio.CancelledError):
        # Linux GPU worker: kill the entire process group, including model subprocesses.
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        await process.wait()
        raise
    if process.returncode:
        raise RuntimeError("Renderer command failed")


async def render(wav, target, folder):
    if MODE == "diagnostic":
        # No face animation. Moving waveform verifies audio/video packaging.
        await run_process([
            "ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(wav),
            "-filter_complex", "[0:a]showwaves=s=768x432:mode=line:rate=16:colors=white[v]",
            "-map", "[v]", "-map", "0:a", "-c:v", "libx264",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
            "-movflags", "+faststart", str(target)], 90)
    elif MODE in ("aura", "flashhead-pro"):
        raw = folder / (MODE + "-output.mp4")
        if MODE == "flashhead-pro":
            config = flashhead_config()
            args, env = flashhead_command(config, wav, raw)
            await run_process(args, 900, cwd=config["root"], env=env)
        else:
            await run_process([
                "uv", "run", "--offline", "generate.py", "--model", "aura-1.3b",
                "--image", str(Path(os.environ["AVATAR_PORTRAIT"]).resolve()),
                "--audio", str(wav), "--output", str(raw), "--compile"],
                900, cwd=os.environ["AVATAR_AURA_DIR"])
        # Preserve the input speech; do not rely on the renderer's audio mux.
        await run_process([
            "ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(raw), "-i", str(wav),
            "-map", "0:v:0", "-map", "1:a:0", "-c:v", "libx264",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
            "-movflags", "+faststart", str(target)], 90)

    else:
        raise RuntimeError("Unknown animation backend")


@app.get("/health")
async def health(request: Request):
    require_token(request)
    return {"backend": MODE, "ready": backend_ready(), "busy": lock.locked(),
            "streaming": False, "facial_animation": MODE in ("aura", "flashhead-pro"),
            "quality_mode": ("accelerated" if os.environ.get("AVATAR_FLASHHEAD_ACCEL") == "1" else "full") if MODE == "flashhead-pro" else None,
            "model_loaded": False, "sample_rate": TARGET_RATE,
            "max_seconds": MAX_SECONDS}


@app.post("/v1/benchmark")
async def benchmark(request: Request):
    require_token(request)
    if not backend_ready():
        raise HTTPException(503, "Benchmark backend is not configured")
    if request.headers.get("content-type", "").split(";")[0] not in ("audio/wav", "audio/x-wav"):
        raise HTTPException(415, "Send raw PCM WAV")
    if lock.locked():
        raise HTTPException(429, "One benchmark at a time")
    async with lock:
        chunks = bytearray()
        try:
            async with asyncio.timeout(30):
                async for part in request.stream():
                    if len(chunks) + len(part) > MAX_BYTES:
                        raise HTTPException(413, "Audio too large")
                    chunks.extend(part)
        except TimeoutError:
            raise HTTPException(408, "Audio upload timed out")
        rate, seconds = inspect_wav(bytes(chunks))
        folder = Path(tempfile.mkdtemp(prefix="wl-avatar-")).resolve()
        handed_off = False
        try:
            source, wav, output = (folder / name for name in ("input.wav", "normalized.wav", "result.mp4"))
            source.write_bytes(chunks)
            started = time.monotonic()
            await run_process(["ffmpeg", "-nostdin", "-v", "error", "-y",
                               "-i", str(source), "-ac", "1", "-ar", str(TARGET_RATE),
                               "-c:a", "pcm_s16le", str(wav)], 30)
            await render(wav, output, folder)
            if not output.is_file() or output.stat().st_size == 0:
                raise RuntimeError("Renderer produced no video")
            response = FileResponse(output, media_type="video/mp4",
                filename="kostya-benchmark.mp4",
                headers={"Cache-Control": "no-store", "X-Avatar-Backend": MODE,
                         "X-Render-Seconds": f"{time.monotonic()-started:.3f}",
                         "X-Quality-Mode": ("accelerated" if os.environ.get("AVATAR_FLASHHEAD_ACCEL") == "1" else "full") if MODE == "flashhead-pro" else MODE,
                         "X-Input-Rate": str(rate), "X-Input-Seconds": f"{seconds:.3f}"},
                background=BackgroundTask(shutil.rmtree, folder, ignore_errors=True))
            handed_off = True
            return response
        except asyncio.TimeoutError:
            raise HTTPException(504, "Benchmark timed out")
        except (RuntimeError, OSError, ValueError):
            raise HTTPException(502, "Benchmark failed; check the worker configuration")
        finally:
            if not handed_off:
                shutil.rmtree(folder, ignore_errors=True)
