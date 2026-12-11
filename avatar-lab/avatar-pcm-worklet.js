// AudioWorklet: captures only the remote audio graph supplied by the caller.
// Outputs silence, never microphone audio; PCM is transferred, not retained.
class WebilangAvatarPCM extends AudioWorkletProcessor {
 constructor(){super();this.epoch=0;this.first=0;this.used=0;this.length=Math.max(1,Math.round(sampleRate*.02));this.buffer=new Int16Array(this.length);this.peak=0;this.port.onmessage=e=>{if(e.data?.type==='reset'){this.epoch=e.data.epoch;this.first=0;this.used=0;this.peak=0;}};}
 process(inputs,outputs){
  for(const bus of outputs)for(const channel of bus)channel.fill(0);
  const input=inputs[0];if(!input?.length||!input[0]?.length)return true;
  for(let i=0;i<input[0].length;i++){let v=0;for(const c of input)v+=c[i]||0;v=Math.max(-1,Math.min(1,v/input.length));this.peak=Math.max(this.peak,Math.abs(v));this.buffer[this.used++]=Math.round(v<0?v*32768:v*32767);
   if(this.used===this.length){const pcm=this.buffer;this.port.postMessage({epoch:this.epoch,firstSample:this.first,sampleRate,peak:this.peak,pcm},[pcm.buffer]);this.first+=this.length;this.used=0;this.peak=0;this.buffer=new Int16Array(this.length);}
  }return true;
 }
}
registerProcessor('webilang-avatar-pcm',WebilangAvatarPCM);
