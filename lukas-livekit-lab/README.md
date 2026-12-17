# Lukas LiveKit Lab
Isolated experiment. Existing classroom, scheduled invitations, database and avatar settings are unchanged. No agent runs on the learner's device.

## Configuration (owner)
1. Create a LiveKit project and obtain its websocket URL, API key and API secret.
2. On the Vercel Preview environment for the experimental branch, set LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_LAB_ENABLED=1. Never put secrets in frontend code or Git. Redeploy.
3. Deploy the independent worker from this directory using LiveKit Cloud Agents or a persistent Docker host. Set the same LiveKit project credentials on the worker, along with SIMLI_API_KEY, SIMLI_FACE_ID (existing Lukas face), OPENAI_API_KEY and optional model/voice. See .env.example. For local testing, export environment variables and run python worker.py dev; for a server run python worker.py start. Do not run it in Vercel Functions. Verify the provider's 60-minute session limits and usage pricing before a long test.
4. Sign in as a Webilang administrator and visit /webilang-global/webilang-lukas-livekit-lab.html.
5. Create one room, copy separate learner links, and join on two different devices. Optional supervisor link goes to the same room; no one on a student browser owns the agent.

## Pilot scope / acceptance test
- Start with 10 minutes and two learners, confirm avatar/video, sound, warm-up, then plan (two recognized learner turns and 30 seconds).
- Click Speak to Lukas to change the linked audio input. Group automatic speaker arbitration and overlapping speech are **not implemented**. This prototype deliberately uses one linked participant at a time.
- Leave the first learner and confirm the worker remains in the room and links to the remaining learner. Rejoin by original link.
- Leave all learners; server task closes the room at 300 seconds empty, or at the lesson's hard time deadline. Scheduled creation and email batching are not part of this lab.
- Supervisor alone does not count as a learner. The room is immediate only; no automatic recording, persistent feedback, screen share or student memory yet.
- Default is OpenAI Realtime; multi-engine support is opt-in. Existing Simli face ID remains configurable. No provider keys are included.
- This is unverified with live provider credentials until the worker is deployed. Check provider SDK compatibility, participant metadata and Simli track playback in the first test.

## Multi-engine test (new worker)

- Deploy this updated worker to the existing agent (do not create a second agent). Keep the generated `livekit.toml` from the first deployment.
- Set the agent secrets `ALIBABA_QWEN_API_KEY` and `ALIBABA_QWEN_WORKSPACE_ID` to the existing Webilang Singapore values. Set `SIMLI_API_KEY`, `SIMLI_FACE_ID`, and `OPENAI_API_KEY` as before. Optional `QWEN_38_VOICE` (default Theo Calm), `QWEN_35_VOICE` (Ethan), and `OPENAI_REALTIME_MINI_MODEL`.
- After the worker is deployed successfully, add `LIVEKIT_LAB_MULTI_ENGINE=1` to the lab Preview environment in Vercel and redeploy. Until then only the original OpenAI option is enabled. No automatic fallback across providers; learners consent to the selected provider. Qwen processes audio in Singapore even though LiveKit is in Europe.
- Disable LiveKit project session observability/recording before real learner testing; consult each provider's data policies.
- Compare four separate ten-minute rooms with the same material and participant turns. For Qwen, search the agent logs for `qwen usage`; per-response token counts include repeated context and the log's estimated USD uses Singapore tariffs, excludes other providers and transcription/tool charges, and is not an invoice. OpenAI usage is emitted by LiveKit metrics; compare actual provider dashboards.
- Protocol and lifecycle unit tests do not establish native provider connectivity, Simli playout, voice acceptance, or interruption quality. Verify these manually before enabling real classes.
