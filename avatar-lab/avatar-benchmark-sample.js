// Explicit local-only benchmark recorder. Never receives microphone input.
export class BenchmarkSample {
 constructor({maxSeconds=15,onChange=()=>{}}={}){this.maxSeconds=Math.max(1,Math.min(15,maxSeconds));this.onChange=onChange;this.clear();}
 report(){try{this.onChange(this.snapshot());}catch(_){}}
 snapshot(){return {recording:this.recording,seconds:this.rate?this.count/this.rate:0,sampleRate:this.rate,signal:this.signal,ready:!this.recording&&this.rate>0&&this.count>=this.rate/2&&this.signal};}
 clear(){this.recording=false;this.rate=0;this.count=0;this.parts=[];this.signal=false;this.report();}
 start(){this.clear();this.recording=true;this.report();}
 stop(){this.recording=false;this.report();}
 push(frame){
  if(!this.recording||!(frame?.pcm instanceof Int16Array))return;
  const rate=frame.sampleRate;
  if(![16000,24000,32000,44100,48000].includes(rate)){this.stop();return;}
  if(this.rate&&this.rate!==rate){this.stop();return;}this.rate=rate;
  const room=Math.floor(this.maxSeconds*rate)-this.count;
  if(room<=0){this.stop();return;}
  const part=frame.pcm.slice(0,room);
  if(!this.signal)this.signal=part.some(x=>Math.abs(x)>=100);
  this.parts.push(part);this.count+=part.length;
  if(this.count>=this.maxSeconds*this.rate)this.stop();else this.report();
 }
 wav(){
  if(!this.snapshot().ready)throw Error('Record a non-silent sample of at least half a second');
  const bytes=new ArrayBuffer(44+2*this.count),v=new DataView(bytes);
  const str=(at,s)=>{for(let i=0;i<s.length;i++)v.setUint8(at+i,s.charCodeAt(i));};
  str(0,'RIFF');v.setUint32(4,bytes.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,this.rate,true);v.setUint32(28,this.rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,this.count*2,true);
  let at=44;for(const part of this.parts)for(const sample of part){v.setInt16(at,sample,true);at+=2;}return bytes;
 }
}
export function installBenchmarkSample(container){
 const section=document.createElement('div');section.style.cssText='border-top:1px solid #d5ddcf;margin-top:12px;padding-top:12px';
 section.innerHTML='<strong>Neural video benchmark · local voice sample</strong><p>Record up to 15 seconds of Kostya’s generated speech for a private benchmark. Your microphone is not recorded here. Nothing is uploaded.</p><div style="display:flex;flex-wrap:wrap;gap:8px"><button type="button" class="secondary" data-record>Record test sample</button><button type="button" class="secondary" data-stop disabled>Stop sample</button><button type="button" class="secondary" data-save disabled>Download Qwen WAV</button><button type="button" class="secondary" data-clear>Clear sample</button></div><p role="status" data-sample-status></p>';container.append(section);
 const $=s=>section.querySelector(s),record=$('[data-record]'),stop=$('[data-stop]'),save=$('[data-save]'),clear=$('[data-clear]'),status=$('[data-sample-status]');let active=false;
 const sample=new BenchmarkSample({onChange:s=>{record.disabled=!active||s.recording;stop.disabled=!s.recording;save.disabled=!s.ready;status.textContent=s.recording?'Recording Kostya only · '+s.seconds.toFixed(1)+' / 15 s':s.ready?'Sample ready · '+s.seconds.toFixed(1)+' s · '+s.sampleRate+' Hz':s.seconds?'Sample needs non-silent audio. Try again.':'Start a conversation, then record a sample while Kostya speaks.';}});
 record.onclick=()=>sample.start();stop.onclick=()=>sample.stop();clear.onclick=()=>sample.clear();
 save.onclick=()=>{const blob=new Blob([sample.wav()],{type:'audio/wav'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='kostya-qwen.wav';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 return {push:frame=>sample.push(frame),setActive(value){active=!!value;if(!active&&sample.recording)sample.stop();sample.report();},end(){active=false;sample.stop();},clear(){sample.clear();}};
}
