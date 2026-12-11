"""CPU-only contract tests: no models, portrait data or GPU required."""
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from flashhead_backend import flashhead_config, flashhead_command, flashhead_ready

class FlashHeadContractTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        for name in ("generate_video.py", "env/bin/python", "portrait.jpg",
                     "models/SoulX-FlashHead-1_3B/Model_Pro/weights",
                     "models/SoulX-FlashHead-1_3B/VAE_Wan/weights",
                     "models/wav2vec2-base-960h/weights"):
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.touch()
        (self.root / "env/bin/python").chmod(0o700)
        self.env = {
            "AVATAR_FLASHHEAD_DIR": str(self.root),
            "AVATAR_FLASHHEAD_PYTHON": str(self.root / "env/bin/python"),
            "AVATAR_PORTRAIT": str(self.root / "portrait.jpg"),
            "AVATAR_FLASHHEAD_LICENSE_REVIEWED": "1",
        }

    def command(self):
        return flashhead_command(flashhead_config(self.env),
                                 self.root / "sample.wav", self.root / "output.mp4")

    def test_quality_default_and_pro_only(self):
        args, env = self.command()
        self.assertEqual(args[args.index("--model_type") + 1], "pro")
        self.assertEqual(env["FLASHHEAD_LOSSY_ACCEL"], "0")
        self.assertEqual(args[args.index("--save_file") + 1], str(self.root / "output.mp4"))
        self.assertEqual(args[args.index("--audio_encode_mode") + 1], "stream")

    def test_explicit_acceleration_and_no_crop(self):
        self.env.update(AVATAR_FLASHHEAD_ACCEL="1", AVATAR_FLASHHEAD_FACE_CROP="0")
        args, env = self.command()
        self.assertEqual(env["FLASHHEAD_LOSSY_ACCEL"], "1")
        self.assertNotIn("--use_face_crop", args)

    def test_license_gate(self):
        del self.env["AVATAR_FLASHHEAD_LICENSE_REVIEWED"]
        with self.assertRaises(ValueError):
            self.command()

    def test_missing_pro_assets(self):
        (self.root / "models/SoulX-FlashHead-1_3B/VAE_Wan/weights").unlink()
        with self.assertRaises(ValueError):
            self.command()

    def test_invalid_acceleration(self):
        self.env["AVATAR_FLASHHEAD_ACCEL"] = "maybe"
        with self.assertRaises(ValueError):
            self.command()

    def test_single_gpu_offline_and_no_benchmark_token(self):
        with patch.dict(os.environ, {"WORLD_SIZE":"8", "RANK":"2",
                                     "AVATAR_BENCHMARK_TOKEN":"secret"}):
            _, env = self.command()
        self.assertEqual(env["WORLD_SIZE"], "1")
        self.assertEqual(env["RANK"], "0")
        self.assertEqual(env["CUDA_VISIBLE_DEVICES"], "0")
        self.assertEqual(env["HF_HUB_OFFLINE"], "1")
        self.assertNotIn("AVATAR_BENCHMARK_TOKEN", env)

    def test_readiness_without_nvidia(self):
        with patch.dict(os.environ, self.env, clear=True), patch("flashhead_backend.shutil.which", return_value=None):
            self.assertFalse(flashhead_ready())

if __name__ == "__main__":
    unittest.main()
