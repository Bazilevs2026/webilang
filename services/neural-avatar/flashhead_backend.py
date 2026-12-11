"""FlashHead Pro batch adapter. No automatic downloads or GPU allocation."""
import os
from pathlib import Path
import shutil

def _resolve(value, base=None):
    if not value:
        raise ValueError("Missing FlashHead path")
    path = Path(value).expanduser()
    if base is not None and not path.is_absolute():
        path = base / path
    return path.resolve()

def flashhead_config(environ=None):
    env = os.environ if environ is None else environ
    root = _resolve(env.get("AVATAR_FLASHHEAD_DIR"))
    python_path = env.get("AVATAR_FLASHHEAD_PYTHON")
    if not python_path:
        raise ValueError("Missing FlashHead Python path")
    python = Path(os.path.abspath(os.path.expanduser(python_path)))
    weights = _resolve(env.get("AVATAR_FLASHHEAD_CKPT", "models/SoulX-FlashHead-1_3B"), root)
    wav2vec = _resolve(env.get("AVATAR_FLASHHEAD_WAV2VEC", "models/wav2vec2-base-960h"), root)
    portrait = _resolve(env.get("AVATAR_PORTRAIT"))
    accelerated = env.get("AVATAR_FLASHHEAD_ACCEL", "0")
    crop = env.get("AVATAR_FLASHHEAD_FACE_CROP", "1")
    if accelerated not in ("0", "1") or crop not in ("0", "1"):
        raise ValueError("Acceleration and crop must be 0 or 1")
    if env.get("AVATAR_FLASHHEAD_LICENSE_REVIEWED") != "1":
        raise ValueError("Review model and dependency licenses before enabling")
    for path in (root / "generate_video.py", python, portrait):
        if not path.is_file():
            raise ValueError("FlashHead script, Python or portrait missing")
    if not os.access(python, os.X_OK):
        raise ValueError("FlashHead Python is not executable")
    for path in (weights / "Model_Pro", weights / "VAE_Wan", wav2vec):
        if not path.is_dir() or not any(path.iterdir()):
            raise ValueError("Required Pro model assets missing")
    return {"root":root,"python":python,"weights":weights,"wav2vec":wav2vec,
            "portrait":portrait,"accelerated":accelerated,"crop":crop}

def flashhead_ready():
    try:
        flashhead_config()
        return bool(shutil.which("nvidia-smi"))
    except (ValueError, OSError):
        return False

def flashhead_command(config, audio, output):
    # Verified against upstream generate_video.py. Its bool parser treats any
    # nonempty string as True: omit --use_face_crop entirely when disabled.
    args = [str(config["python"]), "generate_video.py",
            "--ckpt_dir", str(config["weights"]),
            "--wav2vec_dir", str(config["wav2vec"]),
            "--model_type", "pro",
            "--cond_image", str(config["portrait"]),
            "--audio_path", str(Path(audio).resolve()),
            "--save_file", str(Path(output).resolve()),
            "--audio_encode_mode", "stream", "--base_seed", "9999"]
    if config["crop"] == "1":
        args += ["--use_face_crop", "True"]
    env = os.environ.copy()
    for key in ("WORLD_SIZE", "RANK", "LOCAL_RANK", "MASTER_ADDR", "MASTER_PORT",
                "AVATAR_BENCHMARK_TOKEN", "AVATAR_AURA_USE_APPROVED"):
        env.pop(key, None)
    env.update({"CUDA_VISIBLE_DEVICES": "0", "WORLD_SIZE": "1", "RANK": "0",
                "FLASHHEAD_LOSSY_ACCEL": config["accelerated"],
                "HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1"})
    return args, env
