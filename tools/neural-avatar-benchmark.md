# Neural Avatar Lab — experimental benchmark

This experiment is intentionally independent of Webilang Classroom. No API credentials, database migrations, or paid GPU instances are created by the lab. Browser previews and imported results remain local. The Python runner executes the upstream models on a machine that has already been configured.

## First test without installing models

1. Use a portrait and a 5–10 second driving clip you have permission to animate. A frontal face with neutral expression works better than a cropped, smiling, or side-facing portrait.
2. Open the official LivePortrait demo: https://huggingface.co/spaces/KlingTeam/LivePortrait . Upload the portrait and driving clip only if the service's terms and privacy practices are acceptable.
3. Save the actual animation, not the side-by-side comparison montage.
4. Import it into /webilang-global/neural-avatar-lab.html to review motion and identity. Lip sync is not applicable to this first silent test.

## GPU test (Linux, NVIDIA)

Install LivePortrait and MuseTalk in separate Python environments following their current upstream instructions:

- https://github.com/KlingAIResearch/LivePortrait — install prerequisites, requirements and the pretrained weights from KlingTeam/LivePortrait; run its default inference example.
- https://github.com/TMElyralab/MuseTalk — use Python 3.10, the documented CUDA/PyTorch and MMLab versions, FFmpeg and model weights (including the v1.5 UNet and auxiliary models); run its v1.5 normal inference example.
- Check every model and dependency licence, including face detection weights, before deploying a commercial Webilang service. Open source code does not automatically grant commercial use of all model weights.

Verify the official examples work in both environments first. Record the repository revisions, GPU type and dependency versions for comparison. No GPU environment has been provisioned in this project.

From a shell, with FFmpeg and FFprobe on PATH:

```bash
python tools/neural-avatar-benchmark.py \
  --portrait /path/to/portrait.jpg \
  --driving /path/to/driving.mp4 \
  --speech /path/to/speech.wav \
  --live-root /opt/LivePortrait \
  --live-python /opt/live-env/bin/python \
  --muse-root /opt/MuseTalk \
  --muse-python /opt/muse-env/bin/python \
  --output /tmp/webilang-avatar-test \
  --seconds 8
```

Replace the example paths with actual paths. Output must be a new empty directory, with no spaces or shell characters. Use a neutral driving clip and a speech clip of similar length. For consistency the runner converts the driving video to 25 fps and the speech to mono 16 kHz WAV, and creates a stationary video from the portrait. The same speech is used for MuseTalk and the combined pipeline.

Expected files:
- liveportrait.mp4 — facial motion, silent.
- musetalk.mp4 — speech articulation from the stationary portrait.
- combined.mp4 — LivePortrait motion followed by MuseTalk speech articulation.
- benchmark.json — observed subprocess wall times (including model initialization), not estimates of GPU streaming latency or charges.

Import the clips into Neural Avatar Lab and enter actual measured cost if known. Do not equate frames per second with time to first frame. These tests are offline and the runner has not yet been executed against installed neural models. If an upstream revision changes its CLI, inspect the model's help and adjust the adapter.

## Next gate: live classroom

Only after a visually convincing offline comparison, evaluate warmed avatar preparation, TTS-to-first-frame delay, audio/video synchronization, frame drops, GPU utilization, billing and fallback behavior. Keep the disclosed AI simulation label and the original portrait fallback. Do not upload student video as a driving reference without appropriate permission.
