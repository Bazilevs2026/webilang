"""CPU-only service dispatch tests; no GPU or real model required."""
import asyncio
import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import AsyncMock, patch
import wave

from fastapi import HTTPException
import server


def wav_bytes(rate=44100, seconds=1, value=2000):
    data = io.BytesIO()
    with wave.open(data, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(int(value).to_bytes(2, "little", signed=True) * int(rate * seconds))
    return data.getvalue()


class BenchmarkServiceTests(unittest.IsolatedAsyncioTestCase):
    def test_accepts_qwen_native_rate(self):
        self.assertEqual(server.inspect_wav(wav_bytes()), (44100, 1.0))

    def test_rejects_silence(self):
        with self.assertRaises(HTTPException) as ctx:
            server.inspect_wav(wav_bytes(value=0))
        self.assertEqual(ctx.exception.status_code, 400)

    def test_rejects_long_audio(self):
        with self.assertRaises(HTTPException):
            server.inspect_wav(wav_bytes(seconds=16))

    async def test_flashhead_dispatch_and_original_audio(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            wav = folder / "normalized.wav"
            target = folder / "result.mp4"
            config = {"root": folder}
            command = ["python", "generate_video.py", "--model_type", "pro"]
            env = {"FLASHHEAD_LOSSY_ACCEL": "0"}
            with patch.object(server, "MODE", "flashhead-pro"), \
                 patch.object(server, "flashhead_config", return_value=config), \
                 patch.object(server, "flashhead_command", return_value=(command, env)) as build, \
                 patch.object(server, "run_process", new_callable=AsyncMock) as run:
                await server.render(wav, target, folder)
                build.assert_called_once_with(config, wav, folder / "flashhead-pro-output.mp4")
                self.assertEqual(run.await_count, 2)
                run.assert_any_await(command, 900, cwd=folder, env=env)
                remux = run.await_args_list[1].args[0]
                self.assertEqual(remux[0], "ffmpeg")
                self.assertIn(str(wav), remux)
                self.assertIn("0:v:0", remux)
                self.assertIn("1:a:0", remux)
                self.assertEqual(remux[-1], str(target))

    async def test_diagnostic_is_not_neural(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            with patch.object(server, "MODE", "diagnostic"), \
                 patch.object(server, "run_process", new_callable=AsyncMock) as run:
                await server.render(folder / "sample.wav", folder / "out.mp4", folder)
                self.assertEqual(run.await_count, 1)
                self.assertTrue(any("showwaves" in arg for arg in run.await_args.args[0]))

    async def test_unknown_backend_fails_closed(self):
        with patch.object(server, "MODE", "unknown"), \
             patch.object(server, "run_process", new_callable=AsyncMock) as run:
            with self.assertRaises(RuntimeError):
                await server.render(Path("audio.wav"), Path("result.mp4"), Path("."))
            run.assert_not_awaited()

    async def test_aura_dispatch_preserved(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            with patch.object(server, "MODE", "aura"), \
                 patch.dict(server.os.environ, {"AVATAR_AURA_DIR": tmp,
                                                "AVATAR_PORTRAIT": str(folder / "portrait.jpg")}), \
                 patch.object(server, "run_process", new_callable=AsyncMock) as run:
                await server.render(folder / "sample.wav", folder / "out.mp4", folder)
                self.assertEqual(run.await_count, 2)
                args = run.await_args_list[0].args[0]
                self.assertIn("aura-1.3b", args)
                self.assertIn("--offline", args)

    def test_flashhead_readiness_requires_ffmpeg(self):
        with patch.object(server, "MODE", "flashhead-pro"), \
             patch.object(server.shutil, "which", return_value=None), \
             patch.object(server, "flashhead_ready") as ready:
            self.assertFalse(server.backend_ready())
            ready.assert_not_called()


if __name__ == "__main__":
    unittest.main()
