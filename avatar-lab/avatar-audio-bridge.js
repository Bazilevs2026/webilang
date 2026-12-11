// Qwen remote-output bridge: local-only until a caller explicitly supplies a sink.
// Native-rate, mono, signed PCM16; sample clock is relative to each epoch.
export class AvatarAudioBridge {
 constructor({onStatus=()=>{},onFrame=()=>{},maxPending=8}={}){
  this.onStatus=onStatus;this.onFrame=onFrame;this.maxPending=Math.max(1,Math.min(32,maxPending));this.generation=0;this.epoch=0;this.sequence=0;this.frames=0;this.samples=0;this.dropped=0;this.peak=0;this.sessionPeak=0;this.signalFrames=0;this.signalSeconds=0;this.rate=0;this.state='idle';this.sink=null;this.pending=new Set();this.nodes=null;this.lastReport=0;
 }
 report(force=false){const now=Date.now();if(!force&&now-this.lastReport<250)return;this.lastReport=now;try{this.onStatus(this.snapshot());}catch(_){}}
 snapshot(){return {state:this.state,epoch:this.epoch,frames:this.frames,samples:this.samples,dropped:this.dropped,sampleRate:this.rate,peak:this.peak,sessionPeak:this.sessionPeak,signalFrames:this.signalFrames,signalSeconds:this.signalSeconds,sinkConnected:!!this.sink};}
 // Sink is explicitly installed by a future authorized transport. It must handle
 // epoch/sequence discontinuities and cancellation; no URLs or credentials here.
 setSink(sink){if(sink!==null&&typeof sink?.sendAudio!=='function')throw Error('Invalid audio sink');if(this.sink!==sink){this.interrupt('sink-change');this.sink=sink;this.report(true);}}
 interrupt(reason='interrupted'){this.epoch++;this.sequence=0;try{Promise.resolve(this.sink?.interrupt?.({epoch:this.epoch,reason})).catch(()=>{});}catch(_){}this.nodes?.tap.port.postMessage({type:'reset',epoch:this.epoch});this.report(true);}
 consume(message,ticket){
  if(ticket!==this.generation||message?.epoch!==this.epoch||!(message.pcm instanceof Int16Array)||!Number.isInteger(message.sampleRate)||message.sampleRate<8000||message.sampleRate>192000||!Number.isSafeInteger(message.firstSample)||message.firstSample<0)return;
  const pcm=message.pcm;if(!pcm.length||pcm.length>4096)return;
  this.frames++;this.samples+=pcm.length;this.rate=message.sampleRate;this.peak=Math.max(0,Math.min(1,Number(message.peak)||0));this.state='capturing';
  // Count appreciable signal, not speech recognition. Keep evidence across quiet turns.
  let energy=0,peak=0;for(const value of pcm){const amplitude=Math.abs(value)/32768;energy+=amplitude*amplitude;peak=Math.max(peak,amplitude);}this.sessionPeak=Math.max(this.sessionPeak,peak);if(Math.sqrt(energy/pcm.length)>=0.003){this.signalFrames++;this.signalSeconds+=pcm.length/message.sampleRate;}
  const frame={epoch:this.epoch,sequence:this.sequence++,timestampUs:Math.round(message.firstSample*1e6/message.sampleRate),sampleRate:message.sampleRate,channels:1,format:'pcm_s16le',sampleCount:pcm.length,pcm};
  try{this.onFrame(frame);}catch(_){}
  if(this.sink){if(this.pending.size>=this.maxPending){this.dropped++;}else{const token={};this.pending.add(token);const sink=this.sink;try{Promise.resolve(sink.sendAudio(frame)).catch(()=>{if(ticket===this.generation&&frame.epoch===this.epoch)this.dropped++;}).finally(()=>this.pending.delete(token));}catch(_){this.pending.delete(token);this.dropped++;}}}
  this.report();
 }
 async attachRemote({context,stream,source}){
  this.detach();const ticket=this.generation;
  if(!context?.audioWorklet||typeof AudioWorkletNode==='undefined'||!stream?.getAudioTracks?.().some(t=>t.readyState==='live')){this.state='unsupported';this.report(true);return false;}
  this.state='starting';this.report(true);
  try{
   await context.audioWorklet.addModule(new URL('./avatar-pcm-worklet.js',import.meta.url));
   if(ticket!==this.generation)return false;
   const input=source||context.createMediaStreamSource(stream),tap=new AudioWorkletNode(context,'webilang-avatar-pcm',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]}),silent=context.createGain();
   silent.gain.value=0;this.nodes={input,tap,silent};tap.port.onmessage=e=>this.consume(e.data,ticket);tap.port.postMessage({type:'reset',epoch:this.epoch});
   input.connect(tap);tap.connect(silent);silent.connect(context.destination);
   if(context.state==='suspended')await context.resume();
   if(ticket!==this.generation)return false;
   this.state=context.state==='running'?'ready':'suspended';this.report(true);return true;
  }catch(_){if(ticket===this.generation){this.detach();this.state='unavailable';this.report(true);}return false;}
 }
 detach(){this.generation++;this.interrupt('detach');const n=this.nodes;this.nodes=null;if(n){n.tap.port.onmessage=null;try{n.input.disconnect(n.tap)}catch(_){}try{n.tap.disconnect()}catch(_){}try{n.silent.disconnect()}catch(_){}try{n.tap.port.close()}catch(_){}}
 this.frames=0;this.samples=0;this.dropped=0;this.rate=0;this.peak=0;this.sessionPeak=0;this.signalFrames=0;this.signalSeconds=0;this.state='idle';this.report(true);
 }
}
