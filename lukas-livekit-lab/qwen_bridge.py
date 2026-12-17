"""Server-side native audio bridge; one selected learner, one Qwen connection."""
import asyncio
import base64
import json
import logging
import os
import time
import uuid
from websockets.asyncio.client import connect
from livekit import rtc
from qwen_protocol import endpoint, settings, usage_cost

log = logging.getLogger('lukas-qwen')

class QwenBridge:
    def __init__(self, room, session, engine, instructions):
        self.room, self.session, self.engine, self.instructions = room, session, engine, instructions
        self.ws = self.reader = self.input_task = self.handle = self.queue = None
        self.identity = self.track = None
        self.responding = self.speaking = self.closed = False
        self.turns, self.cost, self.responses = 0, 0., 0
        self.last_activity = time.monotonic()
        self.pending = None
        self.failure = None
        self.nudged = False
        self.send_lock = asyncio.Lock()

    async def send(self, kind, **payload):
        async with self.send_lock:
            if self.ws and not self.closed:
                await self.ws.send(json.dumps(dict(type=kind,event_id=uuid.uuid4().hex,**payload)))

    async def start(self):
        url = endpoint(os.environ['ALIBABA_QWEN_WORKSPACE_ID'], self.engine)
        voice = os.getenv('QWEN_38_VOICE','Theo Calm') if self.engine == 'qwen-3.8' else os.getenv('QWEN_35_VOICE','Ethan')
        self.ws = await connect(url, additional_headers={'Authorization': 'Bearer '+os.environ['ALIBABA_QWEN_API_KEY']}, open_timeout=20, max_size=2**22)
        async def expect(kind):
            while True:
                ev = json.loads(await self.ws.recv())
                if ev.get('type') == 'error':
                    raise RuntimeError('Qwen rejected setup: '+str(ev.get('error',{}).get('code','unknown')))
                if ev.get('type') == kind: return
        await asyncio.wait_for(expect('session.created'),20)
        await self.send('session.update', session=settings(self.engine,voice,self.instructions))
        await asyncio.wait_for(expect('session.updated'),20)
        self.reader = asyncio.create_task(self.receive())
        self.room.on('track_subscribed', self.track_changed)
        self.room.on('track_unsubscribed', self.track_changed)

    def track_changed(self, track, publication, participant):
        if participant.identity == self.identity and track.kind == rtc.TrackKind.KIND_AUDIO:
            asyncio.create_task(self.refresh())

    async def refresh(self):
        p = self.room.remote_participants.get(self.identity)
        track = next((pub.track for pub in p.track_publications.values() if pub.track and pub.track.kind == rtc.TrackKind.KIND_AUDIO), None) if p else None
        if track is self.track: return
        if self.input_task:
            self.input_task.cancel()
            await asyncio.gather(self.input_task,return_exceptions=True)
        self.track = track
        self.input_task = asyncio.create_task(self.capture(track)) if track else None

    async def set_participant(self, identity):
        if identity != self.identity:
            self.identity = identity
            await self.refresh()
            self.speaking = False
            await self.send('input_audio_buffer.clear')
            self.last_activity = time.monotonic()
            self.nudged = False

    async def capture(self, track):
        stream = rtc.AudioStream(track,sample_rate=16000,num_channels=1)
        try:
            async for event in stream:
                await self.send('input_audio_buffer.append', audio=base64.b64encode(bytes(event.frame.data)).decode('ascii'))
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            self.failure = type(exc).__name__
        finally:
            await stream.aclose()

    async def prompt(self, instruction, wait=False):
        # Qwen documents session.update and response.create, not OpenAI's per-response instructions.
        if self.responding or self.speaking:
            self.pending = instruction
            return
        self.responding = True
        self.last_activity = time.monotonic()
        await self.send('session.update',session={'instructions':self.instructions+'\nCurrent teacher action: '+instruction})
        await self.send('response.create')
        if wait:
            deadline = time.monotonic()+12
            while time.monotonic()<deadline and (self.responding or (self.handle and not self.handle.done())):
                await asyncio.sleep(.2)

    def stop_playout(self):
        if self.handle and not self.handle.done():
            self.handle.interrupt()
        if self.queue:
            self.queue.put_nowait(None)
        self.queue = None

    async def receive(self):
        try:
            async for raw in self.ws:
                ev = json.loads(raw); kind = ev.get('type')
                if kind == 'input_audio_buffer.speech_started':
                    self.speaking = True; self.nudged = False; self.stop_playout()
                elif kind == 'input_audio_buffer.speech_stopped':
                    self.speaking = False; self.last_activity = time.monotonic()
                elif kind == 'conversation.item.input_audio_transcription.completed':
                    if str(ev.get('transcript','')).strip(): self.turns += 1
                elif kind == 'response.created':
                    self.responding = True
                    self.stop_playout()
                elif kind == 'response.audio.delta' and not self.speaking:
                    pcm = base64.b64decode(ev['delta'])
                    if len(pcm)%2 or not pcm: continue
                    if self.queue is None:
                        q = self.queue = asyncio.Queue()
                        async def audio(queue=q):
                            while True:
                                data = await queue.get()
                                if data is None: return
                                yield rtc.AudioFrame(data=data,sample_rate=24000,num_channels=1,samples_per_channel=len(data)//2)
                        self.handle = self.session.say('',audio=audio(),allow_interruptions=True,add_to_chat_ctx=False)
                    self.queue.put_nowait(pcm)
                elif kind == 'response.done':
                    self.responding = False; self.last_activity = time.monotonic()
                    if self.queue: self.queue.put_nowait(None); self.queue=None
                    usage = ev.get('response',{}).get('usage')
                    if isinstance(usage,dict):
                        counts, cost = usage_cost(self.engine,usage); self.cost += cost; self.responses += 1
                        log.info('qwen usage engine=%s counts=%s estimated_usd=%.6f cumulative_usd=%.6f',self.engine,counts,cost,self.cost)
                    # Remove one-off directions; keep base teacher instructions for automatic turns.
                    await self.send('session.update',session={'instructions':self.instructions})
                elif kind == 'error':
                    self.failure = 'Qwen error: '+str(ev.get('error',{}).get('code','unknown'))
                    return
            if not self.closed: self.failure = 'Qwen connection closed'
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            self.failure = type(exc).__name__

    async def tick(self):
        if self.failure: raise RuntimeError(self.failure)
        busy = self.responding or self.speaking or (self.handle and not self.handle.done())
        if busy:
            self.last_activity = time.monotonic()
        elif self.pending and self.identity:
            instruction,self.pending=self.pending,None
            await self.prompt(instruction)
        elif self.identity and self.track and not self.nudged and time.monotonic()-self.last_activity>=7:
            self.nudged = True
            await self.prompt('Ask whether the selected learner needs more thinking time. Give one short model if useful; do not lecture.')

    async def aclose(self):
        self.closed=True
        self.stop_playout()
        tasks=[t for t in (self.reader,self.input_task) if t]
        for task in tasks: task.cancel()
        if tasks: await asyncio.gather(*tasks,return_exceptions=True)
        if self.ws: await self.ws.close()
