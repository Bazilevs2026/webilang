"""Pure Qwen Omni WebSocket protocol and usage calculations (no SDK dependencies)."""
import re

MODELS = {'qwen-3.8': 'qwen3.8-omni-flash-realtime', 'qwen-3.5': 'qwen3.5-omni-flash-realtime'}
RATES = {'qwen-3.8': (0.23, 0.93, 0.70, 1.87), 'qwen-3.5': (0.55, 4.50, 0, 17.70)}

def endpoint(workspace, engine):
    if not re.fullmatch(r'ws-[A-Za-z0-9]+', workspace):
        raise ValueError('Set ALIBABA_QWEN_WORKSPACE_ID to the Singapore workspace ID.')
    return f'wss://{workspace}.ap-southeast-1.maas.aliyuncs.com/api-ws/v1/realtime?model={MODELS[engine]}'

def settings(engine, voice, instructions):
    return {'modalities': ['text', 'audio'], 'instructions': instructions,
            'audio': {'input': {'format': {'type': 'pcm', 'sample_rate': 16000}},
                      'output': {'format': {'type': 'pcm', 'sample_rate': 24000}, 'voice': voice}},
            'input_audio_transcription': {'model': 'qwen3-asr-flash-realtime'},
            'turn_detection': {'type': 'semantic_vad_ec' if engine == 'qwen-3.8' else 'semantic_vad',
                               'threshold': 0.5, 'silence_duration_ms': 800}}

def usage_cost(engine, usage):
    # Provider usage includes repeated context; do not estimate from wall time.
    a, b = usage.get('input_tokens_details') or {}, usage.get('output_tokens_details') or {}
    counts = tuple(max(0, int(x or 0)) for x in (a.get('text_tokens'), a.get('audio_tokens'), b.get('text_tokens'), b.get('audio_tokens')))
    if not b.get('audio_tokens') and engine == 'qwen-3.5':
        rates = (0.55, 4.50, 3.30, 17.70)
    else:
        rates = RATES[engine]
    return counts, sum(n*r for n,r in zip(counts,rates))/1_000_000
