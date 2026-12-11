# Webilang private animation benchmark
This is a short-clip worker, not a live neural streaming endpoint. No model weights are bundled. Do not send student microphone audio or transcripts. Use only a consented tutor portrait and explicitly exported tutor speech.
## Local diagnostic (no GPU needed)
Python 3.11+, ffmpeg with libx264, and Linux:
```sh
cd services/neural-avatar
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
export AVATAR_BENCHMARK_TOKEN="$(python -c 'import secrets; print(secrets.token_urlsafe(32))')"
uvicorn server:app --host 127.0.0.1 --port 8000 --workers 1
```
In another shell use the same token (keep it out of URLs, logs and Git):
```sh
curl -fsS -H "Authorization: Bearer $AVATAR_BENCHMARK_TOKEN" http://127.0.0.1:8000/health
curl -fsS -D benchmark-headers.txt -H "Authorization: Bearer $AVATAR_BENCHMARK_TOKEN" -H "Content-Type: audio/wav" --data-binary @kostya-qwen.wav http://127.0.0.1:8000/v1/benchmark -o benchmark.mp4
```
Accepted: 0.5–15 s mono PCM16 WAV, 16/24/32/44.1/48 kHz. Resampled to 24 kHz. Diagnostic mode returns a waveform video with the submitted voice, **not facial animation**. The worker accepts one render at a time, rejects oversized and silent inputs, and removes temporary media after delivery. Use one process, loopback binding and SSH tunnel on a remote host. Do not expose directly on the internet. Docker diagnostic mode: build here, publish only 127.0.0.1:8000:8000 and pass token via environment.
## GPU benchmark after permission
AURA 1.3B weights are CC BY-NC 4.0: https://github.com/kyutai-labs/aura . Set the approval flag only after confirming the particular model use is permitted. This flag is a gate, not a license. Do not use it to bypass the terms.
On a temporary CUDA host, e.g. H100, install uv and ffmpeg. In a separate directory clone the official AURA repository and run uv sync. Record the upstream revision; use the official instructions to obtain weights within permitted scope. No automatic download is performed by Webilang itself. Set:
```sh
export AVATAR_BACKEND=aura
export AVATAR_AURA_USE_APPROVED=1
export AVATAR_AURA_DIR=/absolute/path/to/aura
export AVATAR_PORTRAIT=/absolute/path/to/consented-portrait.jpg
```
Launch the same API on loopback. The operator must install dependencies and ensure weights are available; readiness checks configuration only, not loaded model or GPU functionality. AURA calls the upstream file generator with compilation, then remuxes the original normalized audio. The first call may involve warmup; measure render time and audio/video sync from the actual output. Never represent a waveform as animation.
## FlashHead Pro benchmark (alternative to AURA)
The official [model card](https://huggingface.co/Soul-AILab/SoulX-FlashHead-1_3B) identifies the Pro-only workflow (DiT, Wan VAE and wav2vec2) as Apache-2.0. Lite uses a differently licensed VAE; do not download or use it for this test. Review upstream and dependency terms. The worker does not download assets automatically.
On a private Linux CUDA host, clone https://github.com/Soul-AILab/SoulX-FlashHead and follow its current installation guide in a separate Python 3.10 environment. Record the code and weight revisions. Install CUDA-compatible torch/attention dependencies for the selected GPU. Download the Pro-only files (Model_Pro and VAE_Wan) and wav2vec2 per upstream instructions; use the official filenames and case. Retain the relevant licenses.
```sh
export AVATAR_BACKEND=flashhead-pro
export AVATAR_FLASHHEAD_LICENSE_REVIEWED=1
export AVATAR_FLASHHEAD_DIR=/absolute/path/to/SoulX-FlashHead
export AVATAR_FLASHHEAD_PYTHON=/absolute/path/to/flashhead-env/bin/python
export AVATAR_PORTRAIT=/absolute/path/to/consented-portrait.jpg
export AVATAR_FLASHHEAD_ACCEL=0
export AVATAR_FLASHHEAD_FACE_CROP=1
```
Default model directories, relative to AVATAR_FLASHHEAD_DIR: models/SoulX-FlashHead-1_3B and models/wav2vec2-base-960h. Override with AVATAR_FLASHHEAD_CKPT and AVATAR_FLASHHEAD_WAV2VEC if necessary. Use the same private worker launch and authenticated curl commands above. Audio is normalized to mono PCM16 at 16 kHz for FlashHead. Output is an MP4 with the submitted speech, not a live stream. The readiness check only verifies local files, executable and nvidia-smi availability; it does not initialize the model.
First render with acceleration disabled. Repeat with AVATAR_FLASHHEAD_ACCEL=1 only after installing the upstream-required vLLM acceleration dependencies and verifying GPU compatibility. Compare the same portrait, seed (9999), and WAV. Capture X-Render-Seconds and X-Quality-Mode. The total wall time includes cold model loading, preprocessing, generation and encoding; do not report it as steady-state inference FPS. Published RTX 5090 throughput is not yet a Webilang measurement. Face cropping is enabled by default to match the successful close-up Pro test; set AVATAR_FLASHHEAD_FACE_CROP=0 for wider studio composition. The worker uses one visible GPU, locally installed model assets and no automatic fallbacks to Lite.
## Next stage
Benchmark actual portrait fidelity, naturalness, lip sync, generation time and GPU cost. Only then build a persistent, warm model session, streaming audio resampler, timestamped video delivery and coordinated playback with the browser's AvatarEngine. No changes to the existing Qwen session are needed for this batch test. The browser bridge is local-only; upload the exported WAV manually through the private worker. Live service authentication and WebRTC/TURN are not implemented here.
